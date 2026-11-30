import { marketJobAuthorized } from '../../domains/market/market-schedule'
import { marketSnapshot } from '../../domains/market/market-engine'
import { trackJob, expectJob } from '../../domains/platform/jobs'
import { processMarketAlerts } from '../../domains/market/market-alerts'
export default defineEventHandler(async (event) => {
  if (!marketJobAuthorized(getHeader(event, 'authorization')))
    throw createError({ statusCode: 401 })
  setHeader(event, 'Cache-Control', 'no-store')
  return trackJob('market', 'Aktiemarked · 15-minuttersberegning', async () => {
    const snapshot = await marketSnapshot()
    await processMarketAlerts(snapshot)
    await expectJob(
      'market',
      'Aktiemarked · 15-minuttersberegning',
      new Date(Date.now() + 15 * 60000).toISOString(),
    )
    return { quoteAt: snapshot.quoteAt, open: snapshot.tradingEnabled }
  })
})
