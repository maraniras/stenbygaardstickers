import { marketHours } from '../../../shared/utils/market-hours'
import { marketRanges } from '../../../shared/utils/market'
import type { MarketSeries } from '../../../shared/types/market'
import { ensureMarketEngine, marketHasOpened } from '../../domains/market/market-engine'
const cache = new Map<string, { until: number; series: MarketSeries[] }>()
const pending = new Map<string, Promise<MarketSeries[]>>()
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const config = await readMarketConfig(),
    now = Date.now()
  const id = getQuery(event).range ?? '7d'
  const range = marketRanges(config.opensAt, now).find((r) => r.id === id)
  if (!range)
    throw createError({ statusCode: 400, statusMessage: 'Grafperioden er ikke tilgængelig' })
  if (!marketHasOpened(config, now)) return []
  await ensureMarketEngine(config, now)
  const key = `${config.revision}:${range.id}`
  const existing = cache.get(key)
  if (existing && existing.until > now) return existing.series
  if (pending.has(key)) return pending.get(key)!
  const request = (async () => {
    const end = Math.max(Date.parse(config.opensAt!), marketHours(now).lastQuoteAt)
    const saved = await readMarketPriceHistory(
      Math.max(Date.parse(config.opensAt!), end - range.days * 86400000),
      Math.max(end, Date.parse(config.opensAt!) + 1),
    )
    const names = new Map(config.companies.map((c) => [c.id, c.ticker]))
    const series = saved
      .filter((s) => names.has(s.id))
      .map((s) => ({ ...s, name: names.get(s.id)! }))
    for (const [k, value] of cache)
      if (value.until <= now || !k.startsWith(`${config.revision}:`)) cache.delete(k)
    cache.set(key, { until: now + 15000, series })
    return series
  })()
  pending.set(key, request)
  try {
    return await request
  } finally {
    pending.delete(key)
  }
})
