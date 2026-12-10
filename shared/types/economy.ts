export interface DailyStats {
  cityWins: number
  cityFirstWins: number
  cityLastWins: number
  cityStreak: number
  bestCityStreak: number
  lastCityWinDay?: string
  wheelSpins: number
  wheelStreak: number
  bestWheelStreak: number
  lastWheelDay?: string
  wheelJackpots: number
  nitStreak: number
  bestNitStreak: number
}
export interface BananaTransaction {
  id: string
  amount: number
  label: string
  at: string
}
export interface EconomyPublic {
  bananasplit?: import('./banansplit').SplitStats
  shopPurchased?: boolean
  profileDressed?: boolean
  crosswordUnaided?: boolean
  marketHoldings?: import('./market').MarketHolding[]
  adminGiftReceived?: boolean
  crosswordCompletedCount?: number
  marketAchievements?: import('./market-achievements').MarketAchievements
  /** Fixed once at the balance upgrade. New accounts start with a zero bonus. */
  badgeBalance?: { version: 2; bonus: number; at?: string }
  /** Aggregate only; purchased coordinates and letters remain private. */
  crosswordHelpPurchases?: number
  wordle?: import('./wordle').WordleStats
  roulette?: import('./roulette').RouletteStats
  crosswordWins?: Record<string, string>
  parcelAchievements?: import('../utils/parcel-badges').ParcelAchievements
  boxesAchievements?: import('./boxes').BoxesAchievements
  adventStats?: import('./advent').AdventStats
  slots?: import('./slots').SlotStats
  jack?: import('./jackStats').JackStatsPublic
  balance: number
  peakBalance: number
  stats: DailyStats
  milestones: Record<string, string>
}
export interface CityRun {
  guesses: string[]
  finished: boolean
  won: boolean
  reward: number
}
export interface WheelRun {
  prize: number
  jackpot?: boolean
  jackpotAmount?: number
}
export interface EconomyRecord extends EconomyPublic {
  bananasplitStats?: import('./banansplit').SplitStats
  profileDressedAt?: string
  crosswordUnaidedAt?: string
  shopPurchases?: Record<string, import('./shop').ShopPurchase>
  adminGiftReceivedAt?: string
  crosswordCompletions?: Record<string, string>
  marketProgress?: import('./market-achievements').MarketProgress
  market?: import('./market').MarketAccount
  /** Private, durable paid cells. Stored with the debit in the same atomic wallet update. */
  crosswordLetterPurchases?: Record<string, string[]>
  crosswordLifelines?: Record<string, import('../utils/crossword-lifelines').CrosswordLifelineView>
  /** Private durable snapshots prevent country rewards resetting after deletion or edits. */
  stickerRewards?: {
    version: 2
    receipts: Record<
      string,
      { countryCode: string; distanceKm: number; amount: number; date: string }
    >
    migration?: { at: string; difference: number; applied: number; forgiven: number }
  }
  wordleStats?: import('./wordle').WordleStatsRecord
  rouletteGame?: import('./roulette').RouletteRecord
  parcelRewards?: Record<
    string,
    {
      year: number
      parcelId: string
      reward: import('./parcel-game').ParcelReward
      openedAt: string
      deliveredAt?: string
    }
  >
  adventPlans?: Record<
    string,
    {
      day: number
      published: boolean
      prize: import('./advent').AdventPrize | null
      extras?: import('./advent').AdventPrize[]
    }[]
  >
  adventGifts?: Record<string, import('./advent').AdventGiftReceipt>
  advent?: Record<string, Record<string, import('./advent').AdventOpening>>
  slotGame?: import('./slots').SlotRecord
  jackDailyWagers?: { day: string; amount: number }
  casinoDaily?: { day: string; netLoss: number }
  jackStats?: import('./jackStats').JackStats
  banansplit?: import('./banansplit').SplitGame
  bananjack?: import('./bananjack').JackGame
  version: 1
  claims: Record<string, true>
  history: BananaTransaction[]
  days: Record<
    string,
    {
      city?: CityRun
      wheel?: WheelRun
      wheelRuns?: WheelRun[]
      boxes?: import('./boxes').BoxesRun
      wordle?: import('./wordle').WordleRun
    }
  >
}
export interface DailyCityState extends CityRun {
  options: { id: string; name: string }[]
  answer?: { id: string; name: string; country: string; countryCode: string }
}
export interface DailyResponse {
  wordle?: import('./wordle').WordleView
  boxesActive: boolean
  casinoLimit?: import('./casino').CasinoDailyLimit
  day: string
  nextResetAt: string
  wallet: EconomyPublic
  history: BananaTransaction[]
  city: DailyCityState
  wheel: WheelRun | null
  wheelSpinsUsed: number
  wheelSpinLimit: number
  boxes: import('./boxes').BoxesRun | null
  wheelJackpot: number
}
