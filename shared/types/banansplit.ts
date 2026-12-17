import type { CasinoDailyLimit } from './casino'

export interface SplitStats {
  financialRounds?: number
  profitableRounds?: number
  totalStaked?: number
  totalPaid?: number
  net?: number
  rounds: number
  maximumBowls: number
  perfectRounds: number
  sourRounds: number
  carefulRounds: number
  biggestNet: number
}
export interface SplitBowl {
  level: number
  value: number
  payout: number
  status: 'active' | 'cashed' | 'lost'
}
export interface SplitResult {
  revision: number
  bowl: number
  kind: 'good' | 'rotten' | 'cashout' | 'maximum'
  value: number
  bowls?: number[]
  goodChoice?: number
}
export interface SplitGame {
  id: string
  sequence: number
  revision: number
  bet: number
  unit: number
  status: 'playing' | 'finished'
  bowls: SplitBowl[]
  payout: number
  lastAction?: SplitResult
  /** Private, independently drawn future choices. Never returned to the browser. */
  toppings: number[][]
  statsRecorded?: boolean
  statsFinancialRecorded?: boolean
  statsMaximums?: number
}
export type SplitPublic = Omit<
  SplitGame,
  'toppings' | 'statsRecorded' | 'statsMaximums' | 'statsFinancialRecorded'
>
export type SplitRequest =
  | { action: 'start'; id: string; previous: string | null; bet: number }
  | { action: 'choose'; id: string; revision: number; bowl: number; choice: number }
  | { action: 'cashout-all'; id: string; revision: number }
  | { action: 'cashout'; id: string; revision: number; bowl: number }
export interface SplitResponse {
  game: SplitPublic | null
  balance: number
  dailyLimit: CasinoDailyLimit
}
