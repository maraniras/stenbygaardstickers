export type ShopCategory = 'frames' | 'banners'
export type ShopTarget =
  | { kind: 'category'; category: ShopCategory }
  | { kind: 'tier'; category: ShopCategory; prices: number[] }
  | { kind: 'item'; key: string }
export interface ShopSale {
  id: string
  name: string
  startsAt: string
  endsAt: string
  banner: 'christmas' | 'classic'
}
export interface ShopOffer {
  id: string
  name: string
  percent: number
  saleId: string | null
  startsAt: string
  endsAt: string
  targets: ShopTarget[]
}
export interface ShopConfig {
  revision: number
  opensAt: string
  sales: ShopSale[]
  offers: ShopOffer[]
}
export interface ShopPurchase {
  requestId: string
  key: string
  category: ShopCategory
  itemId: string
  price: number
  at: string
  granted?: boolean
}
export interface ShopItem {
  key: string
  category: ShopCategory
  id: string
  name: string
  image: string
  description?: string
  basePrice: number
  portrait?: import('../utils/profile-frames').ProfileFrame['portrait']
}
export interface ShopListing extends ShopItem {
  price: number
  discount: number
  offerEndsAt: string | null
  saleIds: string[]
  featuredOffer?: 'daily' | 'weekly'
  owned: boolean
}
export interface ShopView {
  opensAt: string
  open: boolean
  serverNow: string
  nextChangeAt: string | null
  items: ShopListing[]
  sales: ShopSale[]
}
