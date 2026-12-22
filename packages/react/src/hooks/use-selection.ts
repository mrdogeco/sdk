"use client"

import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import { progressAt, type Evaluation, type Selection } from "@mrdoge/protocol"
import { getMrDogeClient } from "../client"
import { createResourceStore } from "../store"

const store = createResourceStore<Evaluation | null | undefined>()

const keyOf = (s: Selection) => `selections.subscribe:${s.matchId}|${s.market}|${s.side}|${s.point ?? ""}`

function start(selection: Selection) {
  return (set: (value: Evaluation | null | undefined) => void) => {
    let cancelled = false
    let subscription: { cancel: () => Promise<void> } | null = null

    getMrDogeClient()
      .selections.subscribe({ selections: [selection] })
      .then((sub) => {
        if (cancelled) {
          sub.cancel()
          return
        }
        subscription = sub
        set(sub.snapshot[0] ?? null)
        sub.on("selection.upd", ({ evaluation }) => set(evaluation))
        sub.on("snapshot", (snapshot) => set(snapshot[0] ?? null))
      })
      .catch(() => {
        if (!cancelled) set(null)
      })

    return () => {
      cancelled = true
      subscription?.cancel()
    }
  }
}

/**
 * Live won/lost for a bet: the server's evaluation of `selection`, pushed as
 * the match moves (`selections.subscribe`, Business tier). undefined =
 * loading (or no selection), null = nothing to show yet (not kicked off,
 * no stats) or the subscribe failed. Every component showing the same
 * selection shares one subscription.
 *
 * ```tsx
 * const evaluation = useSelection(recommendation.selection)
 * const progress = useProgress(evaluation) // fill, moving with the clock
 * ```
 */
export function useSelection(selection: Selection | null | undefined): Evaluation | null | undefined {
  const key = selection ? keyOf(selection) : undefined

  // Stable per key: a new identity would tear the shared subscription down (see useLiveMatch).
  const subscribe = useCallback(
    (listener: () => void) => (key ? store.subscribe(key, undefined, start(selection!), listener) : () => {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  )
  const getSnapshot = useCallback(() => (key ? store.getSnapshot(key, undefined) : undefined), [key])

  return useSyncExternalStore(subscribe, getSnapshot, () => undefined)
}

/**
 * `evaluation.progress`, kept moving between pushes: results and double
 * chance fill with the match clock, so this re-renders every `intervalMs`
 * while one is open and running. Others return their progress as is.
 */
export function useProgress(evaluation: Evaluation | null | undefined, intervalMs = 1_000): number {
  const ticking = !!evaluation && evaluation.state === null && !!evaluation.clock?.referenceTime
  const [, tick] = useState(0)
  useEffect(() => {
    if (!ticking) return
    const timer = setInterval(() => tick((n) => n + 1), intervalMs)
    return () => clearInterval(timer)
  }, [ticking, intervalMs])
  return evaluation ? progressAt(evaluation) : 0
}
