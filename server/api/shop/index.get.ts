import { shopView, syncShopPurchases } from '../../domains/economy/shop'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const found = await userForToken(readToken(event))
  const synced = found ? await syncShopPurchases(found.user.name) : undefined
  return shopView(synced ?? found?.user)
})
