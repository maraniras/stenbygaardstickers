import { gzipSync, gunzipSync } from 'node:zlib'
import { MARKET_MAX_COMPANIES } from '../../../shared/utils/market'
import type { MarketSeries } from '../../../shared/types/market'
import {
  MARKET_DAY,
  MARKET_MINUTE,
  MARKET_HISTORY_LEVELS,
  marketHistoryRef,
  marketHistoryRefs,
  marketHistoryLevel,
  compactMarketChart,
  type MarketPriceTick,
  type MarketHistoryBlock,
  type MarketHistoryRef,
} from '../../../shared/utils/market-history'

// All resolutions in one batch commit together. A retry cannot erase another worker's points.
const CAS = `for i=1,#KEYS do
  if (redis.call('GET', KEYS[i]) or '') ~= ARGV[(i-1)*3+1] then return 0 end
end
for i=1,#KEYS do
  redis.call('SET', KEYS[i], ARGV[(i-1)*3+2])
  redis.call('EXPIREAT', KEYS[i], ARGV[(i-1)*3+3])
end
return 1`
let localQueue = Promise.resolve()
let lastPrunedDay = -1

function unpack(raw: string, ref: MarketHistoryRef): MarketHistoryBlock {
  if (!raw) return { version: 1, day: ref.day, step: ref.level.step, companies: {} }
  const block = JSON.parse(
    gunzipSync(Buffer.from(raw, 'base64'), { maxOutputLength: 8 * 1024 * 1024 }).toString('utf8'),
  ) as MarketHistoryBlock
  if (
    block.version !== 1 ||
    block.day !== ref.day ||
    block.step !== ref.level.step ||
    !block.companies
  )
    throw Error('Ukendt format i kurshistorikken')
  return block
}
function pack(block: MarketHistoryBlock) {
  return gzipSync(JSON.stringify(block)).toString('base64')
}
/** Preserve the actual compressed blocks, never the downsampled chart response. */
export async function marketHistoryBackup(now = Date.now()): Promise<Record<string, string>> {
  await pruneLocal(now)
  // Preserve overlapping coarse blocks too: they become the source after minute blocks expire.
  const refs: MarketHistoryRef[] = []
  for (const level of MARKET_HISTORY_LEVELS)
    for (
      let day = Math.floor((now - level.days * MARKET_DAY) / MARKET_DAY);
      day <= Math.floor(now / MARKET_DAY);
      day++
    )
      refs.push(marketHistoryRef(level, day * MARKET_DAY))
  const values = await readRaw(refs)
  return Object.fromEntries(refs.flatMap((ref, i) => (values[i] ? [[ref.key, values[i]!]] : [])))
}
async function pruneLocal(now: number) {
  if (redisEnabled || lastPrunedDay === Math.floor(now / MARKET_DAY)) return
  const storage = useStorage('data')
  const keys = await storage.getKeys('market:history:')
  for (const key of keys) {
    const match = /^market:history:(minute|quarter|hour):(\d+)$/.exec(key)
    if (!match) continue
    const level = MARKET_HISTORY_LEVELS.find((l) => l.id === match[1])!
    if ((Number(match[2]) + 1 + level.days) * MARKET_DAY <= now) await storage.removeItem(key)
  }
  lastPrunedDay = Math.floor(now / MARKET_DAY)
}
async function readRaw(refs: MarketHistoryRef[]) {
  if (!refs.length) return []
  if (redisEnabled) {
    // MGET all block keys together; redisEval also prefixes every key in Preview.
    const values = (await redisEval(
      "return redis.call('MGET', unpack(KEYS))",
      refs.map((ref) => ref.key),
      [],
    )) as unknown[]
    return values.map((value) => (typeof value === 'string' ? value : null))
  }
  return Promise.all(refs.map((ref) => useStorage('data').getItem<string>(ref.key)))
}
function validate(ticks: MarketPriceTick[], now: number) {
  if (!Array.isArray(ticks) || ticks.length > 1440 || !Number.isFinite(now))
    throw Error('Ugyldig historikbatch')
  const ids = new Set<string>()
  let first = Infinity,
    last = -Infinity
  for (const tick of ticks) {
    if (
      !tick ||
      !Number.isSafeInteger(tick.at) ||
      tick.at <= 0 ||
      tick.at % MARKET_MINUTE !== 0 ||
      tick.at > now ||
      !tick.prices ||
      typeof tick.prices !== 'object' ||
      Array.isArray(tick.prices)
    )
      throw Error('Ugyldigt kursminut')
    const prices = Object.entries(tick.prices)
    if (!prices.length) throw Error('Kursminuttet mangler firmaer')
    for (const [id, price] of prices) {
      if (!/^[a-z0-9-]{1,64}$/.test(id) || !Number.isFinite(price) || price <= 0)
        throw Error('Ugyldig firmakurs')
      ids.add(id)
    }
    first = Math.min(first, tick.at)
    last = Math.max(last, tick.at)
  }
  if (last - first > MARKET_DAY || ids.size > MARKET_MAX_COMPANIES)
    throw Error('Del kurshistorikken i mindre batches')
}
function merge(block: MarketHistoryBlock, ticks: MarketPriceTick[]) {
  const indexes = new Map(
    Object.entries(block.companies).map(([id, points]) => [
      id,
      new Map(points.map((point) => [Math.floor(point[0] / block.step), point])),
    ]),
  )
  for (const tick of ticks) {
    const offset = (tick.at - block.day * MARKET_DAY) / MARKET_MINUTE
    for (const [id, price] of Object.entries(tick.prices)) {
      let points = indexes.get(id)
      if (!points) {
        points = new Map()
        indexes.set(id, points)
      }
      const bucket = Math.floor(offset / block.step)
      const previous = points.get(bucket)
      if (previous && previous[0] === offset && previous[1] !== price)
        throw Error('Modstridende kurs for samme minut')
      if (!previous || previous[0] < offset) points.set(bucket, [offset, price])
    }
  }
  for (const [id, points] of indexes)
    block.companies[id] = [...points.values()].sort((a, b) => a[0] - b[0])
  return block
}
/** Internal writer for the future market engine; no public mutation endpoint. */
export async function appendMarketPrices(ticks: MarketPriceTick[], now = Date.now()) {
  validate(ticks, now)
  if (!ticks.length) return
  const pending = new Map<string, { ref: MarketHistoryRef; ticks: MarketPriceTick[] }>()
  for (const tick of ticks)
    for (const level of MARKET_HISTORY_LEVELS) {
      if (tick.at < now - level.days * MARKET_DAY) continue
      const ref = marketHistoryRef(level, tick.at)
      let group = pending.get(ref.key)
      if (!group) pending.set(ref.key, (group = { ref, ticks: [] }))
      group.ticks.push(tick)
    }
  const groups = [...pending.values()],
    refs = groups.map((g) => g.ref)
  const previous = localQueue
  let release = () => {}
  if (!redisEnabled) {
    localQueue = new Promise<void>((resolve) => {
      release = resolve
    })
    await previous
  }
  try {
    await pruneLocal(now)
    if (!refs.length) return
    for (let attempt = 0; attempt < 8; attempt++) {
      const raw = await readRaw(refs)
      const packed = groups.map((group, i) =>
        pack(merge(unpack(raw[i] ?? '', group.ref), group.ticks)),
      )
      if (packed.every((value, i) => value === raw[i])) return
      if (redisEnabled) {
        const args = refs.flatMap((ref, i) => [
          raw[i] ?? '',
          packed[i]!,
          String(ref.expiresAt / 1000),
        ])
        if (
          (await redisEval(
            CAS,
            refs.map((ref) => ref.key),
            args,
          )) === 1
        )
          return
      } else {
        for (let i = 0; i < refs.length; i++)
          await useStorage('data').setItem(refs[i]!.key, packed[i]!)
        return
      }
    }
    throw Error('Kurshistorikken blev ændret samtidig. Prøv batchen igen.')
  } finally {
    release()
  }
}
/** Read only the necessary daily blocks, with rolling retention boundaries. */
export async function readMarketPriceHistory(
  from: number,
  now = Date.now(),
  limit = 720,
): Promise<MarketSeries[]> {
  if (
    !Number.isFinite(from) ||
    !Number.isFinite(now) ||
    from >= now ||
    !Number.isInteger(limit) ||
    limit < 4 ||
    limit > 20000
  )
    throw Error('Ugyldigt historikinterval')
  from = Math.max(from, now - 365 * MARKET_DAY)
  await pruneLocal(now)
  const refs = marketHistoryRefs(from, now),
    raw = await readRaw(refs)
  const companies = new Map<string, Map<number, number>>()
  refs.forEach((ref, i) => {
    const block = unpack(raw[i] ?? '', ref)
    for (const [id, points] of Object.entries(block.companies))
      for (const [offset, value] of points) {
        const at = ref.day * MARKET_DAY + offset * MARKET_MINUTE
        if (at < from || at > now || marketHistoryLevel(at, now)?.id !== ref.level.id) continue
        if (!companies.has(id)) companies.set(id, new Map())
        companies.get(id)!.set(at, value)
      }
  })
  return [...companies]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, prices]) => ({
      id,
      name: id,
      points: compactMarketChart(
        [...prices].sort(([a], [b]) => a - b).map(([at, value]) => ({ at, value })),
        limit,
      ),
    }))
}
