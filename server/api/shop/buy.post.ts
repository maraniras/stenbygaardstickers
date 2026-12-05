import { buyShopItem } from '../../domains/economy/shop'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const { user } = await economyUser(event)
  const result = await buyShopItem(user, await readBody(event))
  await syncBadgesLater(event, [user.name])
  return result
})
