import { saveShopConfig } from '../../domains/platform/shop-config'
import { ensureShopLaunchPush } from '../../domains/platform/shop-push'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const config = await saveShopConfig(await readBody(event))
  const pushStatus = await ensureShopLaunchPush().catch(() => 'failed')
  return { ...config, pushStatus }
})
