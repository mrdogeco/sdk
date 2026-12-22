/**
 * Mr. Doge SDK — Quickstart
 *
 * Walks through the core SDK surface in ~100 lines:
 *   • Connect (lazy — opens on first await)
 *   • Discovery: regions/competitions with per-day event counts
 *   • List today's matches with a field selector (only what you render)
 *   • Fetch one match's full detail (stats with unified clock, timeline)
 *   • Typed markets: `odds.list` + `marketsByName` (Business tier)
 *   • AI recommendations tracked live with `selections.subscribe` (Business tier)
 *   • Subscribe to live updates filtered to a single sport
 *
 * Setup:
 *   1. Sign up at https://mrdoge.ai and create an API key.
 *   2. export MRDOGE_API_KEY=sk_live_your_key_here
 *   3. From this directory: `npm install && npx tsx index.ts`
 *      (or use pnpm/yarn — works the same)
 */

import {
  ForbiddenError,
  MrDoge,
  RateLimitError,
  UnauthorizedError,
  marketsByName,
  progressAt,
  type Evaluation,
  type MatchSelect,
  type Selection,
} from "@mrdoge/node"

const apiKey = process.env.MRDOGE_API_KEY
if (!apiKey) {
  console.error("Set MRDOGE_API_KEY in your environment. Get a key at https://mrdoge.ai")
  process.exit(1)
}

// The constructor doesn't open a connection — the first `await` below does.
// `locale` and `timezone` are global defaults; you can override either per-call.
const mrdoge = new MrDoge({
  apiKey,
  locale: "en",
})

// Lifecycle events are optional. Wire them up if you want to surface
// connection state to users or your observability stack.
mrdoge.on("connected", ({ welcome }) => {
  console.log(`connected — tier ${welcome.tier}, ${welcome.rateLimit.requestsPerMinute} req/min`)
})
mrdoge.on("disconnected", ({ code, reason }) => {
  console.log(`disconnected (${code}): ${reason}`)
})
mrdoge.on("reconnecting", ({ attempt, delayMs }) => {
  console.log(`reconnecting attempt ${attempt} in ${delayMs}ms`)
})

async function main() {
  const today = new Date().toISOString().slice(0, 10)

  // ─── Discovery ─────────────────────────────────────────────────────────
  // With filters (date / sports / status), regions and competitions come
  // back with `eventCount` so you can size empty states or sort by activity
  // without a separate `matches.list` round-trip.
  console.log(`→ regions.list (date=${today}, sport=soccer)`)
  const regions = await mrdoge.regions.list({ date: today, sports: ["soccer"] })
  console.log(`   ${regions.length} regions with soccer today`)
  for (const r of regions.slice(0, 3)) {
    console.log(`     ${r.name} — ${r.eventCount ?? 0} events, ${r.competitionCount ?? 0} competitions`)
  }

  console.log(`→ competitions.list (date=${today}, sport=soccer, limit=5)`)
  const competitions = await mrdoge.competitions.list({
    date: today,
    sports: ["soccer"],
    limit: 5,
  })
  for (const c of competitions) {
    console.log(`     ${c.name} (region ${c.regionId}) — ${c.eventCount ?? 0} events`)
  }

  // ─── Matches with a field selector ─────────────────────────────────────
  // Selectors (GraphQL-style) project the response shape server-side.
  // For a match-list view that only renders teams and clock, drop markets
  // and player arrays to shrink the payload by 10-20×.
  const listSelect: MatchSelect = {
    id: true,
    startTime: true,
    status: true,
    homeTeam: true,
    awayTeam: true,
    sport: true,
    competition: { name: true },
    region: { name: true },
    stats: { clock: { display: true }, homeScore: true, awayScore: true },
  }

  console.log(`→ matches.list (date=${today}, sport=soccer) with select`)
  const page = await mrdoge.matches.list({
    date: today,
    sports: ["soccer"],
    limit: 5,
    select: listSelect,
  })
  console.log(`   ${page.data.length} matches (hasMore=${page.pagination.hasMore})`)
  for (const m of page.data) {
    const score =
      m.stats != null ? `${m.stats.homeScore}-${m.stats.awayScore}` : "—"
    const clock = m.stats?.clock?.display ?? m.status
    console.log(
      `     ${m.homeTeam.name} vs ${m.awayTeam.name}  ${score}  [${clock}]`,
    )
  }

  if (page.data[0]) {
    console.log(`→ matches.get (${page.data[0].id})`)
    const detail = await mrdoge.matches.get({ id: page.data[0].id })
    console.log(`   ${detail.stats ? "with stats" : "no stats"} · ${detail.timeline?.length ?? 0} timeline events`)
  }

  // ─── Typed markets (Business tier) ─────────────────────────────────────
  // `odds.list` returns every market on a match. Catalog markets carry a
  // friendly `name`, and each line a decoded `side` + `point`. `marketsByName`
  // indexes them, fully typed: `markets.btts.lines[i].side` is "yes" | "no".
  const oddsMatch = page.data.find((m) => m.status !== "completed")
  if (oddsMatch) {
    await businessOnly("odds.list", async () => {
      console.log(`→ odds.list (${oddsMatch.homeTeam.name} vs ${oddsMatch.awayTeam.name})`)
      const markets = marketsByName(await mrdoge.odds.list({ matchId: oddsMatch.id }))
      console.log(`   catalog markets: ${Object.keys(markets).join(", ") || "none listed yet"}`)
      for (const line of markets.totalGoals?.lines.slice(0, 4) ?? []) {
        console.log(`     totalGoals  ${line.side} ${line.point} @ ${line.price}`)
      }
      for (const line of markets.btts?.lines ?? []) {
        console.log(`     btts        ${line.side} @ ${line.price}`)
      }
    })
  }

  // ─── AI recommendations, tracked live (Business tier) ──────────────────
  // Every recommendation carries a `selection` (what it bets on). Hand any
  // selections to `selections.subscribe`: one evaluation per selection now,
  // then a `selection.upd` push whenever one changes, up to won / lost.
  // Results and double chance fill with the clock between pushes: render
  // `progressAt(evaluation)` rather than `evaluation.progress`.
  const tracking = await businessOnly("selections.subscribe", async () => {
    const liveIds = new Set(
      (await mrdoge.matches.getLive({ sports: ["soccer"], select: { id: true } })).map((m) => m.id),
    )
    // Live matches first, so pushes show up during the demo below.
    const recs = (await mrdoge.ai.recommendations.list({ limit: 100 })).data
      .filter((r) => r.selection)
      .sort((a, b) => Number(liveIds.has(b.matchId)) - Number(liveIds.has(a.matchId)))
      .slice(0, 5)
    const selections = recs.map((r) => r.selection!) as Selection[]
    if (selections.length === 0) {
      console.log("→ selections.subscribe: no recommendations to track right now")
      return null
    }
    console.log(`→ selections.subscribe (${selections.length} recommendations)`)
    const sub = await mrdoge.selections.subscribe({ selections })
    const describe = (s: Selection) => `${s.market} ${s.side}${s.point != null ? ` ${s.point}` : ""}`
    const show = (e: Evaluation | null) =>
      e == null
        ? "not started"
        : `${e.state ?? "open"} · ${e.trend} · ${Math.round(progressAt(e) * 100)}%${e.count ? ` · ${e.count.current}/${e.count.line}` : ""}`
    sub.snapshot.forEach((e, i) => console.log(`     ${describe(selections[i]!)}  ${show(e)}`))
    sub.on("selection.upd", ({ index, evaluation }) => {
      console.log(`     [selection] ${describe(selections[index]!)}  ${show(evaluation)}`)
    })
    return sub
  })

  // ─── Auto-paginate: walk every page in one call ────────────────────────
  // `listAll` drives the cursor for you and returns the combined array.
  // Pass an `onPage` callback if you want to render progressively while
  // the walk continues. Server-side keyset pagination keeps it drift-safe.
  console.log(`→ matches.listAll (date=${today}, sport=soccer)`)
  const allToday = await mrdoge.matches.listAll(
    {
      date: today,
      sports: ["soccer"],
      limit: 100,
      status: ["upcoming", "live", "completed"],
      select: listSelect,
    },
    {
      onPage: (_page, accumulated) =>
        console.log(`   …${accumulated.length} matches so far`),
    },
  )
  console.log(`   total: ${allToday.length} matches across all pages`)

  // ─── Per-call AbortController ──────────────────────────────────────────
  // Every method accepts `options.signal`. If it fires, the in-flight
  // request is dropped and the promise rejects with AbortError. Composes
  // cleanly with React's `useEffect` cleanup and Node's AbortSignal.timeout.
  const ac = new AbortController()
  setTimeout(() => ac.abort(), 50) // bail out fast just to demonstrate
  try {
    await mrdoge.matches.list(
      { date: today, sports: ["soccer"], limit: 5 },
      { signal: ac.signal },
    )
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      console.log("→ matches.list aborted via signal (expected)")
    } else {
      throw err
    }
  }

  // Note: the first `matches.list` / `regions.list` call above ran over
  // HTTP transparently — `@mrdoge/client` and `@mrdoge/node` race HTTP
  // against the WS handshake on cold start, so reads land in ~200ms
  // instead of waiting for the socket to open. Once WS is open,
  // subsequent reads use it. No customer code change required.

  // ─── Live subscription (server-side filter + projected pushes) ─────────
  // Subscribing returns a handle with the initial snapshot plus typed `.on(...)`
  // listeners for incoming pushes. Each push carries the FULL latest state
  // (projected by the selector) — replace your local copy, don't merge.
  console.log("→ matches.subscribeLive (sport=soccer)")
  const live = await mrdoge.matches.subscribeLive({
    sports: ["soccer"],
    select: listSelect,
  })
  console.log(`   snapshot: ${live.snapshot.length} live soccer matches`)

  live.on("match.upd", (m) => {
    const display = m.stats?.clock?.display ?? m.status
    const score =
      m.stats != null ? `${m.stats.homeScore}-${m.stats.awayScore}` : "—"
    console.log(`     [updated] ${m.homeTeam.name} vs ${m.awayTeam.name}  ${score}  [${display}]`)
  })
  live.on("match.del", ({ id }) => {
    console.log(`     [removed] ${id} (match ended)`)
  })
  // Fired on reconnect — server sends a fresh snapshot so you can replace state.
  live.on("snapshot", (snap) => {
    console.log(`     [resnapshot] ${snap.length} matches after reconnect`)
  })

  console.log("listening for live updates for 30s ...")
  await new Promise((r) => setTimeout(r, 30_000))

  // Cancel subscriptions you don't need, then close the client on exit.
  await live.cancel()
  await tracking?.cancel()
  await mrdoge.close()
  console.log("done")
}

/** Business-tier sections: lower tiers get a ForbiddenError, so they're skipped with a note. */
async function businessOnly<T>(method: string, run: () => Promise<T>): Promise<T | null> {
  try {
    return await run()
  } catch (err) {
    if (!(err instanceof ForbiddenError)) throw err
    console.log(`→ ${method}: skipped (Business tier)`)
    return null
  }
}

// Errors are typed classes. Discriminate by `instanceof` or by `.code`.
main().catch((err) => {
  if (err instanceof UnauthorizedError) {
    console.error("Invalid API key. Check your MRDOGE_API_KEY.")
  } else if (err instanceof RateLimitError) {
    console.error(`Rate limited — retry after ${err.retryAfterMs}ms`)
  } else {
    console.error("Unexpected error:", err)
  }
  process.exit(1)
})
