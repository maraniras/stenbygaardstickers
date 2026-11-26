import type { DailyResponse } from './economy'
export interface WalletResponse extends Pick<
  DailyResponse,
  'wallet' | 'history' | 'day' | 'nextResetAt' | 'casinoLimit'
> {
  availability: { city: boolean; wheel: boolean; boxes: boolean; wordle: boolean }
}
