import { randomBytes } from 'node:crypto'
import { marketHours } from '../../../shared/utils/market-hours'
import {
  createMarketEngine,
  advanceMarketEngine,
  marketEnginePrices,
  syncMarketCompanies,
  type MarketEngine,
} from './market-model'
import { readMarketConfig } from './market-config'
import { appendMarketPrices, marketHistoryBackup } from './market-history'
import type { MarketConfig, MarketSnapshot } from '../../../shared/types/market'

const KEY = 'market:engine:v1'
const CAS = `-- market-engine-cas
if (redis.call('GET',KEYS[1]) or '') ~= ARGV[1] then return 0 end
if (redis.call('GET',KEYS[2]) or '') ~= ARGV[3] then return 0 end
redis.call('SET',KEYS[1],ARGV[2]); return 1`
let tail = Promise.resolve()
let cached: { config: string; until: number; state: MarketEngine } | undefined
export async function readMarketEngine(): Promise<MarketEngine | null> {
  const raw = redisEnabled
    ? (await redis([['GET', KEY]]))[0]
    : await useStorage('data').getItem(KEY)
  return raw ? (typeof raw === 'string' ? JSON.parse(raw) : (raw as MarketEngine)) : null
}
export async function marketEngineBackup() {
  return readMarketEngine()
}
export async function marketBackupSnapshot() {
  for (let attempt = 0; attempt < 5; attempt++) {
    const config = await readMarketConfig(),
      before = await readMarketEngine()
    const history = await marketHistoryBackup()
    const after = await readMarketEngine(),
      latest = await readMarketConfig()
    if (
      JSON.stringify(before) === JSON.stringify(after) &&
      JSON.stringify(config) === JSON.stringify(latest)
    )
      return { config, history, engine: before }
  }
  throw Error('Bananbørsen ændrede sig under backup. Prøv igen.')
}
async function save(before: MarketEngine | null, next: MarketEngine, config: MarketConfig) {
  if (redisEnabled)
    return (
      (await redisEval(
        CAS,
        [KEY, 'market:config'],
        [before ? JSON.stringify(before) : '', JSON.stringify(next), JSON.stringify(config)],
      )) === 1
    )
  const current = await readMarketEngine()
  if (JSON.stringify(current) !== JSON.stringify(before)) return false
  if (JSON.stringify(await readMarketConfig()) !== JSON.stringify(config)) return false
  await useStorage('data').setItem(KEY, next)
  return true
}
export function marketHasOpened(config: MarketConfig, now = Date.now()) {
  return !!config.opensAt && Date.parse(config.opensAt) <= now && config.companies.length > 0
}
export function marketIsOpen(config: MarketConfig, now = Date.now()) {
  return marketHasOpened(config, now) && !config.pausedAt && marketHours(now).open
}
export async function ensureMarketEngine(
  config: MarketConfig,
  now = Date.now(),
): Promise<MarketEngine | null> {
  if (!marketHasOpened(config, now)) return null
  const quoteNow = config.pausedAt ? Math.min(now, Date.parse(config.pausedAt)) : now
  const key = JSON.stringify(config)
  if (cached && cached.config === key && cached.until > now) return structuredClone(cached.state)
  const previous = tail
  let release = () => {}
  tail = new Promise<void>((resolve) => {
    release = resolve
  })
  await previous
  try {
    if (cached && cached.config === key && cached.until > now) return structuredClone(cached.state)
    for (let attempt = 0; attempt < 12; attempt++) {
      let before = await readMarketEngine()
      if (!before) {
        const initial = createMarketEngine(
          config.companies,
          config.opensAt!,
          randomBytes(32).toString('hex'),
        )
        if (!(await save(null, initial, config))) continue
        before = initial
      }
      if (before.opensAt !== config.opensAt)
        throw Error('Bananbørsens åbning matcher ikke kursmotoren')
      const target = Math.max(
        0,
        Math.floor((marketHours(quoteNow).lastQuoteAt - Date.parse(config.opensAt!)) / 60000),
      )
      if (target - before.minute > 1440) {
        // Bounded recovery: commit one day and continue through subsequent scheduled requests.
        const next = structuredClone(before)
        syncMarketCompanies(next, config.companies)
        const ticks = advanceMarketEngine(next, before.minute + 1440, config.pauses)
        if (before.minute === 0)
          ticks.unshift({ at: Date.parse(before.opensAt), prices: marketEnginePrices(before) })
        const published = ticks.filter((t) => Object.keys(t.prices).length)
        for (let i = 0; i < published.length; i += 1440)
          await appendMarketPrices(published.slice(i, i + 1440), now)
        if (!(await save(before, next, config))) continue
        throw createError({
          statusCode: 503,
          statusMessage: 'Kurserne genoprettes. Prøv igen om lidt.',
        })
      }
      const next = structuredClone(before)
      const enrolled = syncMarketCompanies(next, config.companies)
      const ticks = advanceMarketEngine(next, Math.max(before.minute, target), config.pauses)
      if (before.minute === 0)
        ticks.unshift({ at: Date.parse(config.opensAt!), prices: marketEnginePrices(before) })
      // History writes are deterministic and retryable. Publish the quote only after history succeeds.
      const published = ticks.filter((t) => Object.keys(t.prices).length)
      for (let i = 0; i < published.length; i += 1440)
        await appendMarketPrices(published.slice(i, i + 1440), now)
      if ((enrolled || next.minute !== before.minute) && !(await save(before, next, config)))
        continue
      cached = {
        config: key,
        until: marketHours(now).open
          ? Math.floor(now / 60000) * 60000 + 60000
          : marketHours(now).nextOpensAt,
        state: next,
      }
      return structuredClone(next)
    }
    throw createError({
      statusCode: 409,
      statusMessage: 'Bananbørsen blev ændret samtidig. Prøv igen.',
    })
  } finally {
    release()
  }
}
export async function marketSnapshot(
  config = undefined as MarketConfig | undefined,
  now = Date.now(),
): Promise<MarketSnapshot> {
  const current = config ?? (await readMarketConfig())
  const state = await ensureMarketEngine(current, now)
  return {
    ...current,
    tradingEnabled: !!state && marketIsOpen(current, now),
    serverNow: new Date(now).toISOString(),
    quoteAt: state
      ? new Date(Date.parse(state.opensAt) + state.minute * 60000).toISOString()
      : null,
    prices: state ? marketEnginePrices(state) : {},
  }
}
