import { checkShopLaunchPush } from '../domains/platform/shop-push'
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('request', async () => {
    await checkShopLaunchPush()
  })
})
