import { SOCCER_MARKETS, marketKeyOf, type MarketSide, type SoccerMarketKey } from "./catalog"

/** What a line bets on: its side and, for totals, its point. */
export interface DecodedLine {
  market: SoccerMarketKey
  side: MarketSide
  /** The total's line (2.5); null for results, double chance and BTTS. */
  point: number | null
}

const MONEYLINE: Record<string, MarketSide> = { "1": "home", X: "draw", "2": "away" }
const DOUBLE_CHANCE: Record<string, MarketSide> = { "1X": "homeOrDraw", "12": "homeOrAway", X2: "drawOrAway" }
const BTTS: Record<string, MarketSide> = { Y: "yes", YES: "yes", GG: "yes", N: "no", NO: "no", NG: "no" }

/** "2,5" / "+2.5" / "O2.5" -> 2.5 */
function pointIn(text: string | null | undefined): number | null {
  const digits = text?.match(/(\d+(?:[.,]\d+)?)/)?.[1]
  if (!digits) return null
  const n = parseFloat(digits.replace(",", "."))
  return Number.isFinite(n) ? n : null
}

/**
 * Decode a line from its market sysname and code (`"O"`, `"1X"`, `"Y"`).
 * Totals take the point from the code (`"O2.5"`) or, as the bookmaker sends
 * it, from the line's caption (`"2,5"`). Null for markets outside the
 * catalog or codes that don't belong to the market.
 */
export function decodeLine(
  sysname: string | null | undefined,
  code: string | null | undefined,
  caption?: string | null,
): DecodedLine | null {
  const market = marketKeyOf(sysname)
  if (!market || !code) return null
  const upper = code.trim().toUpperCase()
  const kind = SOCCER_MARKETS[market].kind

  if (kind === "moneyline") return MONEYLINE[upper] ? { market, side: MONEYLINE[upper], point: null } : null
  if (kind === "doubleChance") return DOUBLE_CHANCE[upper] ? { market, side: DOUBLE_CHANCE[upper], point: null } : null
  if (kind === "btts") return BTTS[upper] ? { market, side: BTTS[upper], point: null } : null

  const side: MarketSide | null = upper.startsWith("O") ? "over" : upper.startsWith("U") ? "under" : null
  if (!side) return null
  return { market, side, point: pointIn(upper.slice(1)) ?? pointIn(caption) }
}
