export interface MarketCompany {
  opensAt?: string | null
  id: string
  name: string
  ticker: string
  logo: string | null
  initialPrice: number
  risk: 'low' | 'medium' | 'high'
}
export interface MarketPriceAlert {
  id: string
  name: string
  companyId: string
  target: number
  direction: 'above' | 'below'
  createdAt: string
  checkedAt: number
  triggeredAt?: string
  triggeredPrice?: number
  lease?: { token: string; until: number }
}
export interface MarketConfig {
  pausedAt?: string | null
  pauses?: { from: string; to: string }[]
  revision: number
  opensAt: string | null
  companies: MarketCompany[]
}
export interface MarketSnapshot extends MarketConfig {
  tradingEnabled: boolean
  serverNow: string
  quoteAt: string | null
  prices: Record<string, number>
}
export interface MarketTradeReceipt extends MarketTrade {
  basis: number
  units?: number
  nav?: number
}
export interface MarketHolding {
  companyId: string
  quantity: number
  cost: number
}
export interface MarketTrade {
  id: string
  companyId: string
  side: 'buy' | 'sell'
  quantity: number
  price: number
  fee: number
  total: number
  /** Fractional wallet remainder discarded after a buy; absent on older trades. */
  rounding?: number
  at: string
}
export type MarketChartTrade = Pick<
  MarketTrade,
  'id' | 'companyId' | 'side' | 'price' | 'quantity' | 'at'
>
export interface MarketAccount {
  /** Private read-only projection of all trade markers; never saved by trading. */
  chartTrades?: MarketChartTrade[]
  favorites: string[]
  holdings: MarketHolding[]
  history: MarketTrade[]
  /** Durable complete trade receipts for cash-flow-corrected performance. */
  ledger?: MarketTradeReceipt[]
  performance?: { units: number; nav: number }
}
export interface MarketPoint {
  at: number
  value: number
}
export interface MarketSeries {
  id: string
  name: string
  points: MarketPoint[]
}
