import { checkMarketSchedule } from '../domains/market/market-schedule'
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('request', async () => {
    await checkMarketSchedule()
  })
})
