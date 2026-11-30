import { createMarketAlert } from '../../domains/market/market-alerts'
import { marketSnapshot } from '../../domains/market/market-engine'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const { user } = await economyUser(event)
  const body = await readBody(event)
  const alarm = await createMarketAlert(user.name, body, await marketSnapshot())
  return {
    id: alarm.id,
    companyId: alarm.companyId,
    target: alarm.target,
    direction: alarm.direction,
    createdAt: alarm.createdAt,
  }
})
