import { scheduleMarketEngine } from '../../domains/market/market-schedule'
import { scheduleMarketPushes } from '../../domains/market/market-push'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const config = await saveMarketConfig(await readBody(event))
  const backgroundStatus = await scheduleMarketEngine().catch(() => 'failed')
  const pushStatus = await scheduleMarketPushes(config).catch(() => 'failed')
  return { ...config, backgroundStatus, pushStatus }
})
