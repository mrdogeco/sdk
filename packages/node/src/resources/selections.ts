import type {
  MethodParams,
  SubscriptionEventParams,
  SubscriptionClosedParams,
} from "@mrdoge/protocol"
import type { CallOptions, Connection } from "../connection"
import { Subscription } from "../subscription"

interface Defaults {
  locale?: string
}

/**
 * Live bet tracking. Business tier.
 *
 *   - `selections.subscribe({ selections })` — WS subscription: one
 *     `Evaluation` per selection in the snapshot (in order), then a
 *     `selection.upd` push `{ index, evaluation }` whenever one changes,
 *     up to its final state.
 *
 * ```ts
 * const sub = await mrdoge.selections.subscribe({
 *   selections: [{ matchId, market: "totalGoals", side: "under", point: 2.5 }],
 * })
 * sub.on("selection.upd", ({ index, evaluation }) => render(index, evaluation))
 * ```
 *
 * Recommendations carry theirs as `recommendation.selection`. Time-filled
 * selections (results, double chance) move between pushes: render
 * `progressAt(evaluation)` instead of `evaluation.progress`.
 */
export class Selections {
  constructor(
    private readonly conn: Connection,
    private readonly defaults: Defaults,
  ) {}

  async subscribe(
    params: MethodParams<"selections.subscribe">,
    options?: CallOptions,
  ): Promise<Subscription<"selections.subscribe">> {
    const merged = { locale: this.defaults.locale, ...params }
    let handle: Subscription<"selections.subscribe">
    const { subId, snapshot } = await this.conn.registerSubscription(
      "selections.subscribe",
      merged,
      {
        onEvent: (event: SubscriptionEventParams) => handle?._deliverEvent(event),
        onClosed: (p: SubscriptionClosedParams) => handle?._deliverClosed(p.reason, p.message),
        onSnapshot: (newSubId: string, newSnap: unknown) =>
          handle?._deliverSnapshot(newSubId, newSnap as never),
      },
      options,
    )
    handle = new Subscription<"selections.subscribe">(this.conn, subId, snapshot as never)
    return handle
  }
}
