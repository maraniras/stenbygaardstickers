import { readMarketNotifications } from '../../domains/market/market-notification-state'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const { user } = await economyUser(event)
  return Object.values((await readMarketNotifications()).alarms)
    .filter((a) => nameKey(a.name) === nameKey(user.name))
    .map(({ name: _name, lease: _lease, checkedAt: _checked, ...alarm }) => alarm)
})
