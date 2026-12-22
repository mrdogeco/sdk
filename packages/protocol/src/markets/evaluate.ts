import { z } from "zod"
import { SOCCER_MARKETS, type MarketScope } from "./catalog"
import type { Selection } from "./selection"

/**
 * Where a selection stands, live: the provisional result, how far it is
 * toward being decided, and its count for line bets.
 *
 * - `state`: `"won"` / `"lost"` / `"push"` once decided (an over past its
 *   line, a BTTS "yes" once both scored, anything at full time); null while
 *   still open. Matches what settlement will grade, but settlement stays
 *   the official result.
 * - `progress`: 0..1. Totals: the count toward the line. BTTS: half per side
 *   that scored. Results and double chance: the share of the period played
 *   (advance it between pushes with `progressAt`). 1 once decided.
 * - `trend`: how it stands right now, decided or not.
 * - `count`: line bets only, the count so far and the line.
 * - `clock`: time-filled selections only, to advance `progress` between pushes.
 */
export const Evaluation = z.object({
  state: z.enum(["won", "lost", "push"]).nullable(),
  progress: z.number().min(0).max(1),
  trend: z.enum(["winning", "losing", "push"]),
  count: z.object({ current: z.number(), line: z.number() }).optional(),
  clock: z
    .object({
      /** Seconds played in the selection's period when this was computed. */
      elapsedSeconds: z.number(),
      /** When `elapsedSeconds` was read; null when the clock isn't running. */
      referenceTime: z.string().nullable(),
      /** The period's length: 5400 (90') or 2700 (first half). */
      scopeSeconds: z.number(),
    })
    .optional(),
})
export type Evaluation = z.infer<typeof Evaluation>

/** What `evaluate` reads: a match's status, soccer stats and (optionally) timeline. Any `Match` fits. */
export interface EvaluationInput {
  status: string
  stats?: Record<string, unknown> | { sport: string } | null
  timeline?: ReadonlyArray<{ type?: string }> | null
}

type Pair = { home: number; away: number }

/** The numbers a market settles on, and whether that window is over. */
interface Window {
  goals: Pair
  corners: Pair | null
  yellowCards: Pair | null
  cardPoints: Pair | null
  final: boolean
  /** Card totals settle on the whole match, extra time included: final only at full time. */
  cardsFinal: boolean
}

const asPair = (value: unknown): Pair | null => {
  const v = value as Partial<Pair> | null | undefined
  return typeof v?.home === "number" && typeof v?.away === "number" ? { home: v.home, away: v.away } : null
}

function pairOf(stats: Record<string, unknown>, home: string, away: string): Pair | null {
  const h = stats[home]
  const a = stats[away]
  return typeof h === "number" && typeof a === "number" ? { home: h, away: a } : null
}

type Clock = { phase?: string | null; state?: string; elapsedSeconds?: number | null; minute?: number | null; referenceTime?: string | null }

const clockOf = (stats: Record<string, unknown>): Clock | undefined => (stats.clock ?? undefined) as Clock | undefined

/** Max clock still counted as first half (45' + generous stoppage). */
const FIRST_HALF_MAX_ELAPSED_SECONDS = 55 * 60

/**
 * The phase alone can go stale (stuck on the first half into the second),
 * so the live score only counts as the first-half score when nothing says
 * the half is over. Unsure = undecided, never a wrong result.
 */
function inFirstHalf(stats: Record<string, unknown>, timeline: EvaluationInput["timeline"]): boolean {
  const clock = clockOf(stats)
  if (clock?.phase !== "SOCCER_MATCH_FIRST_HALF" || clock.state === "intermission") return false
  if (clock.elapsedSeconds != null && clock.elapsedSeconds > FIRST_HALF_MAX_ELAPSED_SECONDS) return false
  return !timeline?.some((e) => e.type === "EndOfFirstHalf" || e.type === "StartOfSecondHalf")
}

function windowFor(scope: MarketScope, input: EvaluationInput, stats: Record<string, unknown>): Window | null {
  const goals = pairOf(stats, "homeScore", "awayScore")
  if (!goals) return null
  const completed = input.status === "completed"
  const corners = pairOf(stats, "homeCorners", "awayCorners")
  const yellowCards = pairOf(stats, "homeYellowCards", "awayYellowCards")
  const reds = pairOf(stats, "homeRedCards", "awayRedCards") ?? { home: 0, away: 0 }
  // The server's booking points (timeline-aware, 90'); else yellows + 2 x reds.
  const cardPoints =
    asPair(stats.cardPoints) ??
    (yellowCards ? { home: yellowCards.home + 2 * reds.home, away: yellowCards.away + 2 * reds.away } : null)

  if (scope === "match") {
    // Extra time: full-match markets are already decided on the 90' numbers.
    const regulation = asPair(stats.regulationScore)
    if (regulation) {
      return {
        goals: regulation,
        corners: asPair(stats.regulationCorners) ?? corners,
        yellowCards,
        cardPoints,
        final: true,
        cardsFinal: completed,
      }
    }
    return { goals, corners, yellowCards, cardPoints, final: completed, cardsFinal: completed }
  }

  const halfTime = asPair(stats.halfTimeScore)
  if (halfTime) {
    return { goals: halfTime, corners: asPair(stats.firstHalfCorners), yellowCards: null, cardPoints: null, final: true, cardsFinal: true }
  }
  // Still in the first half: the live numbers are the first-half numbers.
  if (input.status === "live" && inFirstHalf(stats, input.timeline)) {
    return {
      goals,
      corners: asPair(stats.firstHalfCorners) ?? corners,
      yellowCards: null,
      cardPoints: null,
      final: false,
      cardsFinal: false,
    }
  }
  return null
}

const TREND = { won: "winning", lost: "losing", push: "push" } as const
const decided = (state: "won" | "lost" | "push"): Evaluation => ({ state, progress: 1, trend: TREND[state] })

const winnerOf = ({ home, away }: Pair) => (home > away ? "home" : home < away ? "away" : "draw")

/** Time fill: the share of the period played, plus the clock to advance it between pushes. */
function timeFill(stats: Record<string, unknown>, scope: MarketScope): Pick<Evaluation, "progress" | "clock"> {
  const clock = clockOf(stats)
  const scopeSeconds = scope === "firstHalf" ? 2700 : 5400
  const seconds = clock?.elapsedSeconds ?? (clock?.minute != null ? clock.minute * 60 : null)
  if (seconds == null) return { progress: clock?.state === "intermission" && scope === "match" ? 0.5 : 0 }
  return {
    progress: Math.min(1, Math.max(0, seconds / scopeSeconds)),
    clock: {
      elapsedSeconds: seconds,
      referenceTime: clock?.state === "live" ? clock.referenceTime ?? null : null,
      scopeSeconds,
    },
  }
}

/**
 * Evaluate a selection against a match, the same rules settlement grades
 * with: full-match markets settle on the 90' numbers when a match goes to
 * extra time, first-half markets on the half-time numbers, shootout goals
 * never count, booking points are yellow 1 / red 2 / sent-off player 2.
 *
 * Null when there's nothing to say yet: the match hasn't kicked off, the
 * stats aren't in, or a first-half market's half can't be told apart.
 */
export function evaluate(selection: Selection, input: EvaluationInput): Evaluation | null {
  const stats = (input.stats ?? null) as Record<string, unknown> | null
  if (!stats || (input.status !== "live" && input.status !== "completed")) return null
  // Listed live before kickoff: nothing to track yet.
  if (input.status === "live" && clockOf(stats)?.state === "scheduled") return null

  const spec = SOCCER_MARKETS[selection.market]
  const win = windowFor(spec.scope, input, stats)
  if (!win) return null

  /** Results / double chance: decided at the window's end, else time-filled and colored as things stand. */
  const atEnd = (winningNow: boolean): Evaluation =>
    win.final ? decided(winningNow ? "won" : "lost") : { state: null, trend: winningNow ? "winning" : "losing", ...timeFill(stats, spec.scope) }

  switch (spec.kind) {
    case "moneyline":
      return atEnd(selection.side === winnerOf(win.goals))
    case "doubleChance": {
      const winner = winnerOf(win.goals)
      const covered = { homeOrDraw: ["home", "draw"], homeOrAway: ["home", "away"], drawOrAway: ["draw", "away"] }[
        selection.side as "homeOrDraw" | "homeOrAway" | "drawOrAway"
      ]
      return atEnd(covered.includes(winner))
    }
    case "btts": {
      const yes = selection.side === "yes"
      const both = win.goals.home > 0 && win.goals.away > 0
      // "Yes" is decided the moment both have scored; "no" breaks then.
      if (both) return decided(yes ? "won" : "lost")
      if (win.final) return decided(yes ? "lost" : "won")
      // Half the fill per side that has scored: yes losing until both have, no winning until then.
      const scored = ((win.goals.home > 0 ? 1 : 0) + (win.goals.away > 0 ? 1 : 0)) / 2
      return { state: null, progress: scored, trend: yes ? "losing" : "winning" }
    }
    case "total": {
      const line = selection.point
      if (line == null) return null
      const pair =
        spec.metric === "goals" ? win.goals : spec.metric === "corners" ? win.corners : spec.metric === "yellowCards" ? win.yellowCards : win.cardPoints
      if (!pair) return null
      const current = pair.home + pair.away
      const final = spec.metric === "yellowCards" ? win.cardsFinal : win.final
      const over = selection.side === "over"
      const count = { current, line }
      // Counts only go up: over is decided once past the line, under once broken.
      if (current > line) return { ...decided(over ? "won" : "lost"), count }
      if (final) return { ...decided(current === line ? "push" : over ? "lost" : "won"), count }
      // A step per goal / corner / card toward the line (3.5 -> quarters): over losing until past it, under winning until broken.
      return { state: null, progress: current / (Math.floor(line) + 1), trend: over ? "losing" : "winning", count }
    }
  }
}

/**
 * `progress` advanced to `now` for time-filled selections (results, double
 * chance), whose fill moves with the clock between pushes. Others unchanged.
 */
export function progressAt(evaluation: Evaluation, now: Date | number = Date.now()): number {
  const clock = evaluation.clock
  if (evaluation.state !== null || !clock?.referenceTime) return evaluation.progress
  const nowMs = typeof now === "number" ? now : now.getTime()
  const since = (nowMs - new Date(clock.referenceTime).getTime()) / 1000
  // A stale anchor (over an hour) means the clock stopped being pushed: don't extrapolate.
  if (!(since > 0 && since < 3600)) return evaluation.progress
  return Math.min(1, (clock.elapsedSeconds + since) / clock.scopeSeconds)
}
