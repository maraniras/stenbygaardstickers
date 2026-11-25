export interface MarketCompany {
  id: string
  name: string
  ticker: string
  logo: string | null
  initialPrice: number
  risk: 'low' | 'medium' | 'high'
}
export interface MarketConfig {
  revision: number
  opensAt: string | null
  companies: MarketCompany[]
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
  at: string
}
export interface MarketAccount {
  favorites: string[]
  holdings: MarketHolding[]
  history: MarketTrade[]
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
