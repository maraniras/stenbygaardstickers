import type { MarketConfig } from '../../../shared/types/market'
import { cleanMarketConfig } from '../../../shared/utils/market'
const KEY = 'market:config'
const CAS =
  "if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end redis.call('SET', KEYS[1], ARGV[2]); return 1"
let queue = Promise.resolve()
async function marketRaw() {
  if (redisEnabled) return ((await redis([['GET', KEY]])) as [string | null])[0] ?? ''
  const value = await useStorage('data').getItem<MarketConfig | string>(KEY)
  return value ? (typeof value === 'string' ? value : JSON.stringify(value)) : ''
}
export async function readMarketConfig(): Promise<MarketConfig> {
  const raw = await marketRaw()
  return raw ? JSON.parse(raw) : { revision: 0, opensAt: null, companies: [] }
}
export async function saveMarketConfig(input: unknown) {
  const previous = queue
  let release = () => {}
  queue = new Promise<void>((resolve) => {
    release = resolve
  })
  await previous
  try {
    const raw = await marketRaw()
    const current: MarketConfig = raw
      ? JSON.parse(raw)
      : { revision: 0, opensAt: null, companies: [] }
    if ((input as MarketConfig)?.revision !== current.revision)
      throw createError({
        statusCode: 409,
        statusMessage: 'Indstillingerne er ændret. Genindlæs siden før du gemmer.',
      })
    let next: MarketConfig
    try {
      next = cleanMarketConfig(input, current.revision + 1)
    } catch (err) {
      throw createError({ statusCode: 400, statusMessage: (err as Error).message })
    }
    if (next.companies.some((c) => c.logo && !isAvatarFile(c.logo)))
      throw createError({
        statusCode: 400,
        statusMessage: 'Logoet skal være uploadet gennem appen',
      })
    if (redisEnabled) {
      if ((await redisEval(CAS, [KEY], [raw, JSON.stringify(next)])) !== 1)
        throw createError({
          statusCode: 409,
          statusMessage: 'En anden admin har gemt ændringer. Genindlæs siden.',
        })
    } else await useStorage('data').setItem(KEY, next)
    return next
  } finally {
    release()
  }
}
