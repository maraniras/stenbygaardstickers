import { marketScheduleStatus } from '../../domains/market/market-schedule'
import { marketPushStatus } from '../../domains/market/market-push'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const config = await readMarketConfig()
  return {
    ...config,
    backgroundStatus: await marketScheduleStatus(),
    pushStatus: await marketPushStatus(config),
  }
})
