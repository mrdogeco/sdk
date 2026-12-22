import { z } from "zod"
import { SOCCER_MARKETS, SOCCER_MARKET_KEYS, isSideOf, type SideOf, type SoccerMarketKey } from "./catalog"
import { decodeLine } from "./lines"

/**
 * What a bet is on, independent of language and bookmaker codes: the match,
 * the market's catalog key, the side and, for totals, the point.
 *
 * ```ts
 * { matchId: "49480641", market: "totalGoals", side: "under", point: 2.5 }
 * ```
 */
export type Selection = {
  [K in SoccerMarketKey]: {
    matchId: string
    market: K
    side: SideOf<K>
    /** Required for totals (`2.5`); omitted or null otherwise. */
    point?: number | null
  }
}[SoccerMarketKey]

export const Selection = z
  .object({
    matchId: z.string().min(1),
    market: z.enum(SOCCER_MARKET_KEYS as [SoccerMarketKey, ...SoccerMarketKey[]]),
    side: z.string(),
    point: z.number().nullable().optional(),
  })
  .superRefine((value, ctx) => {
    if (!isSideOf(value.market, value.side)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["side"],
        message: `"${value.side}" is not a side of ${value.market} (${SOCCER_MARKETS[value.market].sides.join(", ")})`,
      })
    }
    if (SOCCER_MARKETS[value.market].kind === "total" && value.point == null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["point"], message: `${value.market} needs a point` })
    }
  }) as unknown as z.ZodType<Selection>

/**
 * A selection from a market sysname and line code, e.g. a recommendation's
 * `marketSysname` + `outcomeCode`: `("SOCCER_UNDER_OVER", "U", 2.5)` ->
 * `{ market: "totalGoals", side: "under", point: 2.5 }`. Null for markets
 * outside the catalog.
 */
export function selectionOf(
  matchId: string,
  sysname: string | null | undefined,
  code: string | null | undefined,
  point?: number | null,
): Selection | null {
  const line = decodeLine(sysname, code)
  if (!line) return null
  const total = SOCCER_MARKETS[line.market].kind === "total"
  const linePoint = point ?? line.point
  if (total && linePoint == null) return null
  return { matchId, market: line.market, side: line.side, ...(total ? { point: linePoint } : {}) } as Selection
}
