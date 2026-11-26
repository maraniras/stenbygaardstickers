import { scheduleMarketEngine } from '../../domains/market/market-schedule'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const config = await saveMarketConfig(await readBody(event))
  const backgroundStatus = await scheduleMarketEngine().catch(() => 'failed')
  return { ...config, backgroundStatus }
})
