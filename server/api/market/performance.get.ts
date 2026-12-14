import { marketSnapshot } from '../../domains/market/market-engine'
import { marketRanges } from '../../../shared/utils/market'
import {
  marketPerformanceSeries,
  marketEquity,
  marketReturnAmounts,
} from '../../../shared/utils/market-performance'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const query = getQuery(event)
  let owner: string
  if (query.name !== undefined) {
    if (typeof query.name !== 'string' || !query.name.trim() || query.name.length > 100)
      throw createError({ statusCode: 400, statusMessage: 'Ugyldigt navn' })
    const target = (await listUsers()).find(
      (u) => !u.deactivatedAt && nameKey(u.name) === nameKey(query.name as string),
    )
    if (!target) throw createError({ statusCode: 404, statusMessage: 'Brugeren findes ikke' })
    owner = target.name
  } else {
    owner = (await economyUser(event)).user.name
  }
  const snapshot = await marketSnapshot()
  if (!snapshot.quoteAt) return { series: [], totalReturn: 0, totalAmount: 0, periodAmount: 0 }
  const range = marketRanges(snapshot.opensAt, Date.parse(snapshot.serverNow)).find(
    (r) => r.id === (query.range ?? '7d'),
  )
  if (!range)
    throw createError({ statusCode: 400, statusMessage: 'Grafperioden er ikke tilgængelig' })
  const account = (await readEconomySlice(owner, ['market']))?.market
  if (!account?.ledger?.length)
    return { series: [], totalReturn: 0, totalAmount: 0, periodAmount: 0 }
  // Holdings include every committed trade. Quotes are minute-granular, while trades
  // have exact timestamps: valuing at quoteAt would omit newer cash flows and make
  // a purchase appear as profit (or a sale as a loss) until the next quote.
  const now = account.ledger.reduce(
    (latest, trade) => Math.max(latest, Date.parse(trade.at)),
    Date.parse(snapshot.quoteAt),
  )
  const from = Math.max(Date.parse(snapshot.opensAt!), now - range.days * 86400000)
  const history = await readMarketPriceHistory(from - 60000, now)
  for (const [id, value] of Object.entries(snapshot.prices)) {
    let series = history.find((s) => s.id === id)
    if (!series) {
      series = { id, name: id, points: [] }
      history.push(series)
    }
    series.points.push({ at: now, value })
  }
  const nav = account.performance?.units
    ? marketEquity(account, snapshot.prices) / account.performance.units
    : (account.performance?.nav ?? 100)
  const series = marketPerformanceSeries(account, history, from, now)
  const first = series.points[0]
  if (first && first.at > from) series.points.unshift({ at: from, value: first.value })
  return {
    series: [series],
    totalReturn: nav - 100,
    ...marketReturnAmounts(account, history, snapshot.prices, from, now),
  }
})
