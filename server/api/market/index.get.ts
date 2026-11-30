import { marketSnapshot } from '../../domains/market/market-engine'
import { processMarketAlerts } from '../../domains/market/market-alerts'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const config = await readMarketConfig()
  const snapshot = await marketSnapshot(config)
  const work = processMarketAlerts(snapshot).catch(() =>
    recordOperation('Kursalarmer', 'error', 'Kurskontrol afventer genforsøg'),
  )
  if (typeof event.waitUntil === 'function') event.waitUntil(work)
  else await work
  return snapshot
})
