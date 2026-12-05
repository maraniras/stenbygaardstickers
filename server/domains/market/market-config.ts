import type { MarketConfig } from '../../../shared/types/market'
import { cleanMarketConfig } from '../../../shared/utils/market'
import { initialMarketConfig } from '../../data/market-companies'
import { marketHours } from '../../../shared/utils/market-hours'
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
  return raw ? JSON.parse(raw) : initialMarketConfig()
}
export async function saveMarketConfig(input: unknown, action?: 'pause' | 'resume') {
  const previous = queue
  let release = () => {}
  queue = new Promise<void>((resolve) => {
    release = resolve
  })
  await previous
  try {
    const raw = await marketRaw()
    const current: MarketConfig = raw ? JSON.parse(raw) : initialMarketConfig()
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
    // Pause history is server-owned; ordinary company edits must preserve it.
    if (current.pausedAt !== undefined) next.pausedAt = current.pausedAt
    if (current.pauses !== undefined) next.pauses = current.pauses
    if (action) {
      if (!current.opensAt || Date.parse(current.opensAt) > Date.now())
        throw createError({ statusCode: 409, statusMessage: 'Bananbørsen er ikke åbnet endnu.' })
      if (action === 'pause' && !current.pausedAt) next.pausedAt = new Date().toISOString()
      if (action === 'resume' && current.pausedAt) {
        next.pauses = [
          ...(current.pauses ?? []),
          { from: current.pausedAt, to: new Date().toISOString() },
        ]
        next.pausedAt = null
      }
    }
    if (next.companies.some((c) => c.logo && !isAvatarFile(c.logo)))
      throw createError({
        statusCode: 400,
        statusMessage: 'Logoet skal være uploadet gennem appen',
      })
    // Financial parameters are immutable after opening; names/tickers/logos remain editable.
    if (current.opensAt && Date.parse(current.opensAt) <= Date.now()) {
      if (
        next.opensAt !== current.opensAt ||
        current.companies.some(
          (c) =>
            !next.companies.some(
              (n) =>
                n.id === c.id &&
                n.initialPrice === c.initialPrice &&
                n.risk === c.risk &&
                n.opensAt === c.opensAt,
            ),
        )
      )
        throw createError({
          statusCode: 409,
          statusMessage: 'Efter åbningen kan kun navn, ticker og logo ændres.',
        })
    } else if (
      next.opensAt &&
      (Date.parse(next.opensAt) <= Date.now() ||
        Date.parse(next.opensAt) !== marketHours(Date.parse(next.opensAt)).opensAt ||
        !next.companies.length)
    ) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Opret mindst ét firma og vælg en fremtidig startdato kl. 08.00.',
      })
    }
    for (const company of next.companies) {
      const existing = current.companies.find((c) => c.id === company.id)
      if (!existing || company.opensAt !== existing.opensAt) {
        if (
          !company.opensAt ||
          Date.parse(company.opensAt) <= Date.now() ||
          Date.parse(company.opensAt) !== marketHours(Date.parse(company.opensAt)).opensAt ||
          (next.opensAt && Date.parse(company.opensAt) < Date.parse(next.opensAt))
        )
          throw createError({
            statusCode: 400,
            statusMessage:
              'Vælg en fremtidig åbningsdag kl. 08.00, tidligst Bananbørsens startdato.',
          })
      }
    }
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
