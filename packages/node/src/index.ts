/**
 * @mrdoge/node — official Node / TypeScript SDK for Mr. Doge realtime sports data.
 *
 * ```ts
 * import { MrDoge } from "@mrdoge/node"
 * const mrdoge = new MrDoge({ apiKey: process.env.MRDOGE_API_KEY! })
 * const matches = await mrdoge.matches.list({ date: "2026-05-12" })
 * ```
 */

export { MrDoge, type MrDogeOptions, DEFAULT_BASE_URL } from "./client"
export { Subscription } from "./subscription"
export type { CallOptions, ListAllOptions } from "./connection"
export {
  MrDogeError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  RateLimitError,
  SubscriptionLimitError,
  ConnectionLimitError,
  UnavailableError,
  InternalError,
  ProtocolError,
  ConnectionError,
  DisconnectedError,
  TimeoutError,
  AbortError,
} from "./errors"

// Re-export the most useful protocol types so consumers don't have to import
// from `@mrdoge/protocol` directly for typical usage.
export type {
  Region,
  Competition,
  Team,
  TeamDetail,
  TeamForm,
  TeamFormMatch,
  TeamFormResult,
  Sport,
  SportName,
  Match,
  MatchDetail,
  MatchStats,
  // Per-sport stats variants (for narrowing)
  SoccerStats,
  TennisStats,
  BasketballStats,
  AmericanFootballStats,
  BaseballStats,
  IceHockeyStats,
  VolleyballStats,
  HandballStats,
  MatchStatus,
  MatchState,
  MatchSelect,
  MatchDetailSelect,
  Selector,
  Clock,
  Period,
  StatPlayer,
  // Timeline shape + per-sport event-type unions
  TimelineEvent,
  SoccerTimelineEventType,
  TennisTimelineEventType,
  BasketballTimelineEventType,
  AmericanFootballTimelineEventType,
  BaseballTimelineEventType,
  IceHockeyTimelineEventType,
  VolleyballTimelineEventType,
  HandballTimelineEventType,
  Market,
  MarketSelect,
  Line,
  BetItem,
  Pagination,
  PickConfidence,
  PickResult,
  Recommendation,
  // Typed soccer markets + live bet tracking
  SoccerMarketKey,
  MarketSide,
  SideOf,
  MarketKind,
  MarketScope,
  MarketMetric,
  TypedMarket,
  TypedLine,
  MarketsByName,
  DecodedLine,
  Selection,
  Evaluation,
  EvaluationInput,
  WelcomeParams,
  SubscriptionClosedReason,
  ErrorCode,
} from "@mrdoge/protocol"

// Market semantics (pure, no network): the catalog, line decoding, typed
// markets, selections and the same evaluator the server pushes from.
export {
  SOCCER_MARKETS,
  SOCCER_MARKET_KEYS,
  marketKeyOf,
  isSideOf,
  decodeLine,
  selectionOf,
  marketsByName,
  evaluate,
  progressAt,
} from "@mrdoge/protocol"
