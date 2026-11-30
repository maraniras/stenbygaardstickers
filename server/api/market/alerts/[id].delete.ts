import { mutateMarketNotifications } from '../../../domains/market/market-notification-state'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const { user } = await economyUser(event)
  const id = getRouterParam(event, 'id') ?? ''
  return mutateMarketNotifications((state) => {
    const alarm = state.alarms[id]
    if (!alarm || nameKey(alarm.name) !== nameKey(user.name)) throw createError({ statusCode: 404 })
    delete state.alarms[id]
    return { deleted: true }
  })
})
