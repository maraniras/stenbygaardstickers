import type { MarketPriceAlert } from '../../../shared/types/market'
export interface MarketNotificationState {
  alarms: Record<string, MarketPriceAlert>
  sent: Record<string, string>
  leases: Record<string, { token: string; until: number }>
  plan?: { opensAt: string; tokenKey: string }
}
export const MARKET_NOTIFICATIONS_KEY = 'market:notifications:v1'
const CAS = `-- market-notification-cas
if (redis.call('GET',KEYS[1]) or '') ~= ARGV[1] then return 0 end
redis.call('SET',KEYS[1],ARGV[2]); return 1`
let tail = Promise.resolve()
async function rawState() {
  if (redisEnabled) return String((await redis([['GET', MARKET_NOTIFICATIONS_KEY]]))[0] ?? '')
  const value = await useStorage('data').getItem<MarketNotificationState | string>(
    MARKET_NOTIFICATIONS_KEY,
  )
  return value ? (typeof value === 'string' ? value : JSON.stringify(value)) : ''
}
export async function readMarketNotifications(): Promise<MarketNotificationState> {
  const raw = await rawState()
  return raw ? JSON.parse(raw) : { alarms: {}, sent: {}, leases: {} }
}
export async function mutateMarketNotifications<T>(
  update: (state: MarketNotificationState) => T,
): Promise<T> {
  const previous = tail
  let release = () => {}
  tail = new Promise<void>((resolve) => {
    release = resolve
  })
  await previous
  try {
    for (let attempt = 0; attempt < 15; attempt++) {
      const raw = await rawState()
      const state: MarketNotificationState = raw
        ? JSON.parse(raw)
        : { alarms: {}, sent: {}, leases: {} }
      const result = update(state)
      const next = JSON.stringify(state)
      if (next === raw) return result
      if (redisEnabled) {
        if ((await redisEval(CAS, [MARKET_NOTIFICATIONS_KEY], [raw, next])) !== 1) continue
      } else await useStorage('data').setItem(MARKET_NOTIFICATIONS_KEY, next)
      return result
    }
    throw createError({ statusCode: 409, statusMessage: 'Prøv igen om lidt' })
  } finally {
    release()
  }
}
