export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const config = await readMarketConfig()
  // Scheduling a preview cannot enable trading before the real engine is connected.
  return { ...config, tradingEnabled: false, serverNow: new Date().toISOString() }
})
