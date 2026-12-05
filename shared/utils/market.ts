import type { MarketCompany, MarketConfig, MarketPoint } from '../types/market'
export const MARKET_MAX_COMPANIES = 100
export const MARKET_PREVIEW_WINDOW = 48 * 3600000
export function marketPreopeningPreview(opensAt?: string | null, now = Date.now()) {
  if (!opensAt) return false
  const remaining = Date.parse(opensAt) - now
  return remaining > 0 && remaining <= MARKET_PREVIEW_WINDOW
}
export function marketCompanyOpened(company: MarketCompany, now = Date.now()) {
  return !company.opensAt || Date.parse(company.opensAt) <= now
}
export function marketCompanyNew(company: MarketCompany, now = Date.now()) {
  return (
    !!company.opensAt &&
    marketCompanyOpened(company, now) &&
    now - Date.parse(company.opensAt) < 7 * 86400000
  )
}
export const MARKET_RANGES = [
  { id: '1h', label: '1 time', days: 1 / 24 },
  { id: '6h', label: '6 timer', days: 1 / 4 },
  { id: '24h', label: '24 timer', days: 1 },
  { id: '3d', label: '3 dage', days: 3 },
  { id: '7d', label: '7 dage', days: 7 },
  { id: '1m', label: '1 måned', days: 30 },
  { id: '3m', label: '3 måneder', days: 90 },
  { id: '6m', label: '6 måneder', days: 180 },
  { id: '1y', label: '1 år', days: 365 },
] as const
export function marketRanges(opensAt: string | null, now = Date.now()) {
  return MARKET_RANGES.filter(
    (r) => r.days <= 7 || (opensAt && now - Date.parse(opensAt) >= r.days * 86400000),
  )
}
export function wholeShares(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 1000000
}
/** Preserve the fractional price of the complete order. */
export function marketBuyTotal(quantity: number, price: number) {
  if (!wholeShares(quantity) || !Number.isFinite(price) || price <= 0)
    throw Error('Ugyldigt antal eller kurs')
  const total = quantity * price
  if (!Number.isFinite(total) || total > Number.MAX_SAFE_INTEGER) throw Error('Ugyldigt beløb')
  const nearest = Math.round(total)
  return nearest > 0 && Math.abs(total - nearest) <= Number.EPSILON * total * 4 ? nearest : total
}
/** Discard fractional bananas from the wallet after paying for a buy order. */
export function marketBalanceAfterBuy(balance: number, total: number) {
  if (!Number.isFinite(balance) || !Number.isFinite(total) || total < 0 || balance < total)
    throw Error('Ikke nok bananer')
  const remaining = balance - total
  // Avoid dropping a whole banana due to binary noise at an integer boundary.
  const nearest = Math.round(remaining)
  return Math.abs(remaining - nearest) <= Number.EPSILON * Math.max(balance, total, 1) * 4
    ? nearest
    : Math.floor(remaining)
}
export function marketPeriodPoints(points: MarketPoint[], range: string) {
  const days = MARKET_RANGES.find((r) => r.id === range)?.days ?? 7
  const end = points.at(-1)?.at
  return end === undefined ? [] : points.filter((p) => p.at >= end - days * 86400000)
}
export function marketPeriodChange(points: MarketPoint[], range: string) {
  const selected = marketPeriodPoints(points, range)
  const first = selected[0],
    last = selected.at(-1)
  if (!first || !last || first.value <= 0) return null
  return { amount: last.value - first.value, percent: (last.value / first.value - 1) * 100 }
}
export function cleanMarketConfig(input: unknown, revision: number): MarketConfig {
  const body = input as Partial<MarketConfig> | null
  if (!body || !Array.isArray(body.companies) || body.companies.length > MARKET_MAX_COMPANIES)
    throw Error(`Der kan højst være ${MARKET_MAX_COMPANIES} firmaer`)
  if (
    body.opensAt !== null &&
    (typeof body.opensAt !== 'string' || !Number.isFinite(Date.parse(body.opensAt)))
  )
    throw Error('Vælg en gyldig dato og tid')
  const ids = new Set<string>(),
    tickers = new Set<string>()
  const companies = body.companies.map((c): MarketCompany => {
    if (!c || typeof c.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(c.id) || ids.has(c.id))
      throw Error('Ugyldigt firma-id')
    const name = typeof c.name === 'string' ? c.name.trim() : ''
    const ticker = typeof c.ticker === 'string' ? c.ticker.trim().toUpperCase() : ''
    if (!name || name.length > 80 || !/^[A-Z0-9]{1,10}$/.test(ticker) || tickers.has(ticker))
      throw Error('Angiv firmanavn og en unik ticker på 1–10 bogstaver eller tal')
    if (
      !['low', 'medium', 'high'].includes(c.risk) ||
      !Number.isFinite(c.initialPrice) ||
      c.initialPrice < 1 ||
      c.initialPrice > 2500 ||
      Math.abs(c.initialPrice * 100 - Math.round(c.initialPrice * 100)) > 1e-7
    )
      throw Error('Kontrollér risiko og startkurs (mindst 1 banan og højst to decimaler)')
    if (c.logo !== null && (typeof c.logo !== 'string' || c.logo.length > 2048))
      throw Error('Ugyldigt logo')
    ids.add(c.id)
    tickers.add(ticker)
    if (
      c.opensAt != null &&
      (typeof c.opensAt !== 'string' || !Number.isFinite(Date.parse(c.opensAt)))
    )
      throw Error('Vælg en gyldig åbningsdato for firmaet')
    return {
      id: c.id,
      name,
      ticker,
      logo: c.logo,
      initialPrice: c.initialPrice,
      risk: c.risk,
      ...(c.opensAt ? { opensAt: new Date(c.opensAt).toISOString() } : {}),
    }
  })
  return {
    revision,
    opensAt: body.opensAt ? new Date(body.opensAt).toISOString() : null,
    companies,
  }
}
