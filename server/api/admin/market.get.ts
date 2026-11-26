import { marketScheduleStatus } from '../../domains/market/market-schedule'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  return { ...(await readMarketConfig()), backgroundStatus: await marketScheduleStatus() }
})
