export interface MarketLot {
  id: string
  companyId: string
  quantity: number
  cost: number
  boughtAt: string | null
}
export interface MarketAchievements {
  buys: number
  sells: number
  companyCount: number
  bestSaleReturn: number
  worstSaleReturn: number
  realizedProfit: number
  peakRealizedProfit: number
  holdingLevel: number
  paperHands: boolean
  concentrated: boolean
}
export interface MarketProgress {
  version: 1
  companies: string[]
  lots: MarketLot[]
  stats: MarketAchievements
}
