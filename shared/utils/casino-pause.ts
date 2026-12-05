import type { CasinoDailyLimit } from '../types/casino'

export interface CasinoPauseState {
  owner: string | null | undefined
  round: string | null | undefined
  resultReady: boolean
  net: number
  limit: CasinoDailyLimit | null | undefined
}
/** Reserved stakes alone must never trigger the end-of-day message. */
export function casinoPauseEligible(state: CasinoPauseState) {
  return (
    !!state.owner &&
    !!state.round &&
    state.resultReady &&
    state.net < 0 &&
    !!state.limit &&
    state.limit.remaining <= 0 &&
    state.limit.netLoss >= state.limit.amount &&
    Number.isFinite(Date.parse(state.limit.nextResetAt))
  )
}
