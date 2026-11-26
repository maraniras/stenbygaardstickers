import { marketSnapshot } from '../../domains/market/market-engine'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const config = await readMarketConfig()
  return marketSnapshot(config)
})
