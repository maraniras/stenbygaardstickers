export const TRANSACTION_CATEGORIES = [
  { id: 'all', label: 'Alle' },
  { id: 'stickers', label: 'Stickers' },
  { id: 'rewards', label: 'Belønninger' },
  { id: 'casino', label: 'Casino' },
  { id: 'stocks', label: 'Aktier' },
  { id: 'shop', label: 'Shop' },
] as const
export function transactionCategory(id: string) {
  if (id.startsWith('shop:')) return 'shop'
  if (/^(sticker:|sticker-country:|pioneer:)/.test(id)) return 'stickers'
  if (/^(bananjack:|jack:|slots?:|roulette:)/.test(id)) return 'casino'
  if (/^(market:|market-trade:|stock:)/.test(id)) return 'stocks'
  return 'rewards'
}
