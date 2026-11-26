// Archived from d64b809 for release/rollback compatibility tests. Only relative imports were relocated.
import type { EconomyRecord, EconomyPublic } from '../../shared/types/economy'
import { emptyDailyStats } from '../../shared/utils/economy'
import { publicJackStats } from '../../server/utils/jack-stats'
import { publicWordleStats } from '../../server/utils/wordle-stats'
import { adventStats } from '../../shared/utils/advent-badges'
import { boxesAchievements } from '../../shared/utils/boxes-badges'
import { crosswordHelpPurchaseCount } from '../../shared/utils/crossword-badges'
import { gameDay, previousGameDay } from '../../shared/utils/game-day'

export const ECONOMY_CAS = `if ARGV[4] and ARGV[4] ~= '' then
local clock = redis.call('TIME')
if tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000) >= tonumber(ARGV[4]) then return -1 end
end
if (redis.call('HGET', KEYS[1], ARGV[1]) or '') ~= ARGV[2] then return 0 end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[3])
redis.call('HSET', KEYS[2], ARGV[1], ARGV[5]); return 1`
const localQueues = new Map<string, Promise<void>>()
export function freshEconomy(): EconomyRecord {
  return {
    version: 1,
    balance: 0,
    peakBalance: 0,
    stats: emptyDailyStats(),
    milestones: {},
    claims: {},
    history: [],
    days: {},
  }
}
async function economyRaw(key: string) {
  if (!redisEnabled) {
    // unstorage's filesystem driver automatically deserializes JSON strings.
    const value = await useStorage('data').getItem<string | EconomyRecord>(
      `economy:${encodeURIComponent(key)}`,
    )
    return value ? (typeof value === 'string' ? value : JSON.stringify(value)) : ''
  }
  const [value] = (await redis([['HGET', 'economy', key]])) as [string | null]
  return value ?? ''
}
export async function readEconomy(name: string): Promise<EconomyRecord | undefined> {
  const key = nameKey(name)
  if (!redisEnabled) await localQueues.get(key)
  const raw = await economyRaw(key)
  return raw ? JSON.parse(raw) : undefined
}
/** Every credit + claim + game outcome commits in one compare-and-set. */
export async function mutateEconomy<T>(
  name: string,
  change: (record: EconomyRecord) => T,
  options: { before?: number; skipUnchanged?: boolean } = {},
): Promise<{ record: EconomyRecord; result: T }> {
  const key = nameKey(name)
  if (!redisEnabled) {
    const previous = localQueues.get(key) ?? Promise.resolve()
    let release = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const tail = previous.then(() => gate)
    localQueues.set(key, tail)
    await previous
    try {
      const raw = await economyRaw(key)
      const record: EconomyRecord = raw ? JSON.parse(raw) : freshEconomy()
      if (record.rouletteGame?.pending) await settleRouletteRecord(record)
      const result = change(record)
      if (options.before !== undefined && Date.now() >= options.before)
        throw createError({
          statusCode: 409,
          statusMessage: 'Indsatserne er låst. Vent på næste runde.',
        })
      const next = JSON.stringify(record)
      if (!options.skipUnchanged || next !== raw) {
        await useStorage('data').setItem(`economy:${encodeURIComponent(key)}`, next)
        await useStorage('data').setItem(
          `economy-public:${encodeURIComponent(key)}`,
          publicEconomyEntry(record),
        )
      }
      return { record, result }
    } finally {
      release()
      if (localQueues.get(key) === tail) localQueues.delete(key)
    }
  }
  for (let attempt = 0; attempt < 16; attempt++) {
    const raw = await economyRaw(key)
    const record: EconomyRecord = raw ? JSON.parse(raw) : freshEconomy()
    if (record.rouletteGame?.pending) await settleRouletteRecord(record)
    const result = change(record)
    const next = JSON.stringify(record)
    // Read-only synchronization may return the current snapshot without rewriting it.
    // All actual changes and deadline-sensitive game actions still use CAS.
    if (options.skipUnchanged && options.before === undefined && next === raw)
      return { record, result }
    const committed = await redisEval(
      ECONOMY_CAS,
      ['economy', 'economy-public'],
      [
        key,
        raw,
        next,
        options.before === undefined ? '' : String(options.before),
        JSON.stringify(publicEconomyEntry(record)),
      ],
    )
    if (committed === -1)
      throw createError({
        statusCode: 409,
        statusMessage: 'Indsatserne er låst. Vent på næste runde.',
      })
    if (committed === 1) return { record, result }
    await new Promise((resolve) => setTimeout(resolve, 5 + attempt * 2))
  }
  throw createError({
    statusCode: 409,
    statusMessage: 'Saldoen blev opdateret fra en anden enhed. Prøv igen.',
  })
}
export function publicEconomy(record: EconomyRecord): EconomyPublic {
  const advent = adventStats(record)
  const boxes = boxesAchievements(record)
  return {
    crosswordHelpPurchases: crosswordHelpPurchaseCount(record),
    ...(record.crosswordWins ? { crosswordWins: record.crosswordWins } : {}),
    ...(advent ? { adventStats: advent } : {}),
    ...(boxes ? { boxesAchievements: boxes } : {}),
    ...(record.parcelAchievements ? { parcelAchievements: record.parcelAchievements } : {}),
    balance: record.balance,
    peakBalance: record.peakBalance,
    stats: record.stats,
    milestones: record.milestones,
    jack: publicJackStats(record),
    wordle: publicWordleStats(record),
    slots: record.slotGame?.stats,
    roulette: record.rouletteGame?.stats,
  }
}
interface PublicEconomyEntry {
  wallet: EconomyPublic
  pendingRevealAt?: number
  legacyStickerRewards?: true
}
function publicEconomyEntry(record: EconomyRecord): PublicEconomyEntry {
  return {
    wallet: {
      ...publicEconomy(record),
      ...(record.wordleStats
        ? { wordle: { ...publicWordleStats(record)!, streak: record.wordleStats.streak } }
        : {}),
    },
    ...(record.rouletteGame?.pending
      ? { pendingRevealAt: roulettePendingRevealsAt(record.rouletteGame.pending) }
      : {}),
    ...(!record.stickerRewards && Object.keys(record.claims).some((id) => id.startsWith('sticker:'))
      ? { legacyStickerRewards: true as const }
      : {}),
  }
}
/** Time-dependent streak expiry is projected at read time, without reading private games. */
export function publicEconomyFromEntry(entry: PublicEconomyEntry): EconomyPublic {
  const wallet = structuredClone(entry.wallet)
  if (
    wallet.wordle &&
    (!wallet.wordle.lastWinDay || wallet.wordle.lastWinDay < previousGameDay(gameDay()))
  )
    wallet.wordle.streak = 0
  return wallet
}
let publicReady = false
let publicPreparing: Promise<void> | undefined
/** Backfill once. Each account passes through CAS, so concurrent trades cannot be overwritten. */
async function preparePublicEconomies() {
  if (publicReady) return
  if (!publicPreparing)
    publicPreparing = (async () => {
      const marker = redisEnabled
        ? (await redis([['GET', 'economy-public-ready:v1']]))[0]
        : await useStorage('data').getItem('economy-public-ready:v1')
      if (marker !== '1') {
        for (const name of Object.keys(await allEconomyRecords()))
          await mutateEconomy(name, () => {})
        if (redisEnabled) await redis([['SET', 'economy-public-ready:v1', '1']])
        else await useStorage('data').setItem('economy-public-ready:v1', '1')
      }
      publicReady = true
    })().finally(() => {
      publicPreparing = undefined
    })
  return publicPreparing
}
export async function readPublicEconomyEntries(): Promise<Record<string, PublicEconomyEntry>> {
  await preparePublicEconomies()
  if (redisEnabled) {
    const [flat] = (await redis([['HGETALL', 'economy-public']])) as [string[]]
    const entries: Record<string, PublicEconomyEntry> = {}
    for (let i = 0; i < flat.length; i += 2) entries[flat[i]!] = JSON.parse(flat[i + 1]!)
    return entries
  }
  await Promise.all(localQueues.values())
  const storage = useStorage('data'),
    keys = await storage.getKeys('economy-public:')
  return Object.fromEntries(
    await Promise.all(
      keys.map(async (key) => [
        decodeURIComponent(key.slice('economy-public:'.length)),
        await storage.getItem<PublicEconomyEntry>(key),
      ]),
    ),
  )
}
export async function allEconomyRecords(): Promise<Record<string, EconomyRecord>> {
  if (!redisEnabled) {
    const storage = useStorage('data')
    const keys = await storage.getKeys('economy:')
    const entries = await Promise.all(
      keys.map(async (key) => {
        const name = decodeURIComponent(key.slice('economy:'.length))
        return [name, await readEconomy(name)] as const
      }),
    )
    return Object.fromEntries(
      entries.filter((entry): entry is readonly [string, EconomyRecord] => !!entry[1]),
    )
  }
  const [flat] = (await redis([['HGETALL', 'economy']])) as [string[]]
  const out: Record<string, EconomyRecord> = {}
  for (let i = 0; i < flat.length; i += 2) out[flat[i]!] = JSON.parse(flat[i + 1]!)
  return out
}
