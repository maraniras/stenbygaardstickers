import { checkMarketPushSchedule } from '../domains/market/market-push'
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('request', async () => {
    await checkMarketPushSchedule()
  })
})
