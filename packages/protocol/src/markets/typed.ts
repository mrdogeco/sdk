import type { Line, Market } from "../resources"
import type { SideOf, SoccerMarketKey } from "./catalog"

/** A catalog market's line: `side` narrowed to the market's sides. */
export type TypedLine<K extends SoccerMarketKey> = Omit<Line, "side" | "point"> & {
  side: SideOf<K>
  /** The total's line (2.5); null for results, double chance and BTTS. */
  point: number | null
}

/** A catalog market, keyed and typed: `name` is its catalog key, every line has a typed `side`. */
export type TypedMarket<K extends SoccerMarketKey> = Omit<Market, "name" | "lines"> & {
  name: K
  lines: TypedLine<K>[]
}

export type MarketsByName = { [K in SoccerMarketKey]?: TypedMarket<K> }

/**
 * Index `odds.list` / `odds.subscribe` markets by catalog key, fully typed:
 *
 * ```ts
 * const markets = marketsByName(await mrdoge.odds.list({ matchId }))
 * markets.totalGoals?.lines.filter((l) => l.side === "under" && l.point === 2.5)
 * markets.btts?.lines // side: "yes" | "no"
 * ```
 *
 * Markets outside the catalog (`name: null`) are left out; lines that
 * couldn't be decoded are dropped from their market.
 */
export function marketsByName(markets: readonly Market[]): MarketsByName {
  const out: Record<string, unknown> = {}
  for (const market of markets) {
    if (!market.name || out[market.name]) continue
    out[market.name] = { ...market, lines: market.lines.filter((line) => line.side != null) }
  }
  return out as MarketsByName
}
