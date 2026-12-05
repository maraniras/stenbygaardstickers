import { readShopConfig } from '../../domains/platform/shop-config'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  return readShopConfig()
})
