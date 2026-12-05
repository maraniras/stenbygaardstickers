import { syncShopPurchases } from '../../domains/economy/shop'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const found = await userForToken(readToken(event))
  if (!found) throw createError({ statusCode: 401, statusMessage: 'Ikke logget ind' })
  const synced = await syncShopPurchases(found.user.name)
  return bannerInventory(synced ?? found.user)
})
