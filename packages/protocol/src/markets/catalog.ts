/**
 * Soccer markets with a known meaning: a friendly key per market, the
 * sysnames it's sold under, and what it bets on (kind, period, counter,
 * sides). Mirrors the server's settlement registry, so what the SDK
 * describes is what bets settle on. Markets outside the catalog still come
 * through `odds.*` with `name: null`.
 */

export type MarketKind = "moneyline" | "doubleChance" | "total" | "btts"
/** The period a market settles on. */
export type MarketScope = "match" | "firstHalf"
/** The counter a total market counts. */
export type MarketMetric = "goals" | "corners" | "yellowCards" | "cardPoints"

export const SOCCER_MARKETS = {
  matchResult: {
    sysnames: ["SOCCER_MATCH_RESULT", "SOCCER_MATCH_RESULT_PRELIVE"],
    kind: "moneyline",
    scope: "match",
    metric: "goals",
    sides: ["home", "draw", "away"],
  },
  doubleChance: {
    sysnames: ["SOCCER_DOUBLE_CHANCE"],
    kind: "doubleChance",
    scope: "match",
    metric: "goals",
    sides: ["homeOrDraw", "homeOrAway", "drawOrAway"],
  },
  totalGoals: {
    sysnames: ["SOCCER_UNDER_OVER", "SOCCER_UNDER_OVER_PRELIVE"],
    kind: "total",
    scope: "match",
    metric: "goals",
    sides: ["over", "under"],
  },
  btts: {
    sysnames: ["SOCCER_BOTH_TEAMS_TO_SCORE"],
    kind: "btts",
    scope: "match",
    metric: "goals",
    sides: ["yes", "no"],
  },
  firstHalfResult: {
    sysnames: ["SOCCER_FIRST_HALF_RESULT"],
    kind: "moneyline",
    scope: "firstHalf",
    metric: "goals",
    sides: ["home", "draw", "away"],
  },
  firstHalfTotalGoals: {
    sysnames: ["SOCCER_FIRST_HALF_UNDER_OVER"],
    kind: "total",
    scope: "firstHalf",
    metric: "goals",
    sides: ["over", "under"],
  },
  totalCorners: {
    sysnames: ["SOCCER_CORNERS_UNDER_OVER"],
    kind: "total",
    scope: "match",
    metric: "corners",
    sides: ["over", "under"],
  },
  firstHalfTotalCorners: {
    sysnames: ["SOCCER_CORNERS_FIRST_HALF_UNDER_OVER"],
    kind: "total",
    scope: "firstHalf",
    metric: "corners",
    sides: ["over", "under"],
  },
  totalYellowCards: {
    sysnames: ["SOCCER_YELLOW_CARDS_UNDER_OVER"],
    kind: "total",
    scope: "match",
    metric: "yellowCards",
    sides: ["over", "under"],
  },
  /** Booking points: yellow 1, red 2, a sent-off player 2 in total; 90 minutes. */
  totalCardPoints: {
    sysnames: ["SOCCER_POINT_CARDS_UNDER_OVER"],
    kind: "total",
    scope: "match",
    metric: "cardPoints",
    sides: ["over", "under"],
  },
} as const satisfies Record<
  string,
  {
    sysnames: readonly string[]
    kind: MarketKind
    scope: MarketScope
    metric: MarketMetric
    sides: readonly string[]
  }
>

export type SoccerMarketKey = keyof typeof SOCCER_MARKETS
/** The sides a market's lines can take, e.g. `"over" | "under"` for `totalGoals`. */
export type SideOf<K extends SoccerMarketKey> = (typeof SOCCER_MARKETS)[K]["sides"][number]
export type MarketSide = SideOf<SoccerMarketKey>

export const SOCCER_MARKET_KEYS = Object.keys(SOCCER_MARKETS) as SoccerMarketKey[]

const KEY_BY_SYSNAME: Record<string, SoccerMarketKey> = {}
for (const key of SOCCER_MARKET_KEYS) {
  for (const sysname of SOCCER_MARKETS[key].sysnames) KEY_BY_SYSNAME[sysname] = key
}

/** The catalog key for a market sysname (`"SOCCER_UNDER_OVER"` -> `"totalGoals"`), or null. */
export function marketKeyOf(sysname: string | null | undefined): SoccerMarketKey | null {
  return (sysname && KEY_BY_SYSNAME[sysname]) || null
}

/** Whether `side` is valid for `market`. */
export function isSideOf<K extends SoccerMarketKey>(market: K, side: string): side is SideOf<K> {
  return (SOCCER_MARKETS[market].sides as readonly string[]).includes(side)
}
