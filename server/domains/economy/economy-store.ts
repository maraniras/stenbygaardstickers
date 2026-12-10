import type { EconomyRecord, EconomyPublic } from '../../../shared/types/economy'
import { emptyDailyStats } from '../../../shared/utils/economy'
import { publicJackStats } from '../casino/jack-stats'
import { publicWordleStats } from '../../utils/wordle-stats'
import { adventStats } from '../../../shared/utils/advent-badges'
import { boxesAchievements } from '../../../shared/utils/boxes-badges'
import { crosswordHelpPurchaseCount } from '../../../shared/utils/crossword-badges'
import { gameDay, previousGameDay } from '../../../shared/utils/game-day'
import {
  splitEconomy,
  joinEconomy,
  newJournalEntries,
  transactionKey,
  type StoredWallet,
} from './storage-layout'
import { withLocalEconomyLock, waitForLocalEconomy, waitForLocalEconomies } from './local-lock'
import { hydrateJournal } from './journal'
import { migrateBadgeBalance } from './badge-balance'
import { historicalCrosswordCompletions, syncRecordedAchievements } from './new-achievements'
import { erasureFingerprint } from '../platform/user-erasure-rules'

export const ECONOMY_CAS = `-- Refuse delayed jobs for an erased account, including after the profile is gone.
local cutoff=redis.call('HGET',KEYS[7],ARGV[9])
if cutoff then
 local rawUser=redis.call('HGET',KEYS[8],ARGV[1])
 if not rawUser then return -3 end
 local user=cjson.decode(rawUser)
 if user.deletion or user.createdAt <= cutoff then return -3 end
end
if ARGV[4] and ARGV[4] ~= '' then
local clock = redis.call('TIME')
if tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000) >= tonumber(ARGV[4]) then return -1 end
end
if (redis.call('HGET', KEYS[1], ARGV[1]) or '') ~= ARGV[2] then return 0 end
for i=2,4 do
  local kind=redis.call('TYPE',KEYS[i]).ok
  if kind ~= 'none' and kind ~= 'hash' then return -2 end
end
local indexType=redis.call('TYPE',KEYS[5]).ok
if indexType ~= 'none' and indexType ~= 'zset' then return -2 end
local effectType=redis.call('TYPE',KEYS[6]).ok
if effectType ~= 'none' and effectType ~= 'hash' then return -2 end
local journal=cjson.decode(ARGV[7])
redis.call('HSET', KEYS[1], ARGV[1], ARGV[3])
redis.call('HSET', KEYS[2], ARGV[1], ARGV[5])
redis.call('HSET', KEYS[3], ARGV[1], ARGV[6])
for _, item in ipairs(journal) do
  redis.call('HSETNX', KEYS[4], item[1], cjson.encode(item[2]))
  redis.call('ZADD',KEYS[5],0,item[3])
end
if ARGV[8] ~= '' then redis.call('HSET',KEYS[6],ARGV[1],ARGV[8]) end
return 1`
export function freshEconomy(): EconomyRecord {
  return {
    version: 1,
    badgeBalance: { version: 2, bonus: 0 },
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
  if (!redisEnabled) await waitForLocalEconomy(key)
  return (await economySnapshot(key)).record
}
/** Read-only projection. All writes still load and compare the full authoritative account. */
export async function readEconomySlice<K extends keyof EconomyRecord>(
  name: string,
  fields: readonly K[],
): Promise<Pick<EconomyRecord, K> | undefined> {
  if (!redisEnabled) {
    const record = await readEconomy(name)
    return record
      ? (Object.fromEntries(
          fields.filter((k) => record[k] !== undefined).map((k) => [k, record[k]]),
        ) as Pick<EconomyRecord, K>)
      : undefined
  }
  const result = (await redisEval(
    `-- economy-slice
local raw=redis.call('HGET',KEYS[1],ARGV[1]);if not raw then return {} end
local wallet=cjson.decode(raw);if wallet.storageVersion ~= 2 then return {raw,''} end
local rawGames=redis.call('HGET',KEYS[2],ARGV[1]);if not rawGames then return redis.error_reply('missing games') end
local saved=cjson.decode(rawGames);if saved.revision ~= wallet.gameRevision then return redis.error_reply('game revision mismatch') end
if not saved.encoded then return {raw,rawGames} end
local result={raw,'encoded'};for _,field in ipairs(cjson.decode(ARGV[2])) do table.insert(result,saved.data[field] or false) end
return result`,
    ['economy', 'economy-games'],
    [nameKey(name), JSON.stringify(fields)],
  )) as string[]
  if (!result.length) return undefined
  const base = JSON.parse(result[0]!),
    fallback = result[1] && result[1] !== 'encoded' ? JSON.parse(result[1]!).data : {}
  return Object.fromEntries(
    fields.flatMap((field, i) => {
      if (Object.hasOwn(base, field)) return [[field, base[field]]]
      if (result[1] === 'encoded') return result[i + 2] ? [[field, JSON.parse(result[i + 2]!)]] : []
      return fallback[field] !== undefined ? [[field, fallback[field]]] : []
    }),
  ) as Pick<EconomyRecord, K>
}
async function economySnapshot(key: string) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const snapshot = redisEnabled
      ? ((await redisEval(
          "-- economy-snapshot\nreturn {redis.call('HGET',KEYS[1],ARGV[1]),redis.call('HGET',KEYS[2],ARGV[1])}",
          ['economy', 'economy-games'],
          [key],
        )) as [string | null, string | null])
      : null
    const raw = snapshot ? snapshot[0] || '' : await economyRaw(key)
    if (!raw) return { raw, record: undefined, stored: undefined }
    const stored: StoredWallet = JSON.parse(raw)
    if (stored.storageVersion !== 2) return { raw, record: stored as EconomyRecord, stored }
    const games = redisEnabled ? JSON.parse(snapshot?.[1] || 'null') : stored.localGames
    if (games?.revision === stored.gameRevision)
      return { raw, record: joinEconomy(stored, games), stored }
  }
  throw createError({ statusCode: 409, statusMessage: 'Saldoen ændres lige nu. Prøv igen.' })
}
export async function economyJournal(name: string) {
  const key = nameKey(name)
  if (!redisEnabled) {
    await waitForLocalEconomy(key)
    const raw = await economyRaw(key)
    if (!raw) return []
    const saved = JSON.parse(raw) as StoredWallet
    return Object.values(
      await hydrateJournal(
        name,
        saved.localJournal ??
          Object.fromEntries((saved.history ?? []).map((t) => [transactionKey(t), t])),
      ),
    )
  }
  const [flat] = (await redis([['HGETALL', `economy-journal:${key}`]])) as [string[]]
  if (!flat.length) return (await readEconomy(name))?.history ?? []
  return Object.values(
    await hydrateJournal(
      name,
      Object.fromEntries(
        flat
          .filter((_, i) => i % 2 === 0)
          .map((id, i) => [
            id,
            flat[i * 2 + 1]!.startsWith('@') ? flat[i * 2 + 1]! : JSON.parse(flat[i * 2 + 1]!),
          ]),
      ),
    ),
  )
}
export async function allEconomyJournals(): Promise<
  Record<string, import('../../../shared/types/economy').BananaTransaction[]>
> {
  return Object.fromEntries(
    await Promise.all(
      Object.keys(await allEconomyRecords()).map(async (name) => [
        name,
        await economyJournal(name),
      ]),
    ),
  )
}
/** Every credit + claim + game outcome commits in one compare-and-set. */
export async function mutateEconomy<T>(
  name: string,
  change: (record: EconomyRecord) => T,
  options: { before?: number; skipUnchanged?: boolean } = {},
): Promise<{ record: EconomyRecord; result: T }> {
  const key = nameKey(name)
  if (!redisEnabled) {
    return withLocalEconomyLock(key, async () => {
      const erased = await useStorage('data').getItem<Record<string, string>>('users:erased')
      const cutoff = erased?.[erasureFingerprint(name)]
      if (cutoff) {
        const found = await findUser(name)
        if (!found || found.user.deletion || found.user.createdAt <= cutoff)
          throw createError({
            statusCode: 403,
            statusMessage: 'Brugeren er slettet eller ved at blive slettet.',
          })
      }
      const { record: before, stored } = await economySnapshot(key)
      const record: EconomyRecord = before ? structuredClone(before) : freshEconomy()
      if (before) await migrateBadgeBalance(record, name)
      if (record.rouletteGame?.pending) await settleRouletteRecord(record)
      const result = change(record)
      if (options.before !== undefined && Date.now() >= options.before)
        throw createError({
          statusCode: 409,
          statusMessage: 'Indsatserne er låst. Vent på næste runde.',
        })
      const next = JSON.stringify(record)
      if (!options.skipUnchanged || next !== JSON.stringify(before)) {
        const split = splitEconomy(record)
        const fresh = newJournalEntries(before, record, stored?.storageVersion === 2)
        const legacy =
          stored?.storageVersion !== 2
            ? await useStorage('data').getItem<
                import('../../../shared/types/economy').BananaTransaction[]
              >(`economy-journal-legacy:${encodeURIComponent(key)}`)
            : undefined
        const journal = {
          ...Object.fromEntries((legacy ?? []).map((t) => [transactionKey(t), t])),
          ...stored?.localJournal,
          ...Object.fromEntries(fresh.map(([id, item]) => [id, item])),
        }
        await useStorage('data').setItem(
          `economy:${encodeURIComponent(key)}`,
          JSON.stringify({
            ...split.wallet,
            localGames: split.games,
            localJournal: journal,
            localEffect: fresh.length ? split.wallet.gameRevision : stored?.localEffect,
          }),
        )
        await useStorage('data').setItem(
          `economy-public:${encodeURIComponent(key)}`,
          publicEconomyEntry(record),
        )
      }
      return { record, result }
    })
  }
  for (let attempt = 0; attempt < 16; attempt++) {
    const { raw, record: before, stored } = await economySnapshot(key)
    const record: EconomyRecord = before ? structuredClone(before) : freshEconomy()
    if (before) await migrateBadgeBalance(record, name)
    if (record.rouletteGame?.pending) await settleRouletteRecord(record)
    const result = change(record)
    const next = JSON.stringify(record)
    // Read-only synchronization may return the current snapshot without rewriting it.
    // All actual changes and deadline-sensitive game actions still use CAS.
    if (options.skipUnchanged && options.before === undefined && next === JSON.stringify(before))
      return { record, result }
    const split = splitEconomy(record)
    const committed = await redisEval(
      ECONOMY_CAS,
      [
        'economy',
        'economy-public',
        'economy-games',
        `economy-journal:${key}`,
        `economy-journal-index:${key}`,
        'economy-effects',
        'users:erased',
        'users',
      ],
      [
        key,
        raw,
        JSON.stringify(split.wallet),
        options.before === undefined ? '' : String(options.before),
        JSON.stringify(publicEconomyEntry(record)),
        JSON.stringify(split.games),
        JSON.stringify(newJournalEntries(before, record, stored?.storageVersion === 2)),
        newJournalEntries(before, record, stored?.storageVersion === 2).length
          ? split.wallet.gameRevision!
          : '',
        erasureFingerprint(name),
      ],
    )
    if (committed === -3)
      throw createError({
        statusCode: 403,
        statusMessage: 'Brugeren er slettet eller ved at blive slettet.',
      })
    if (committed === -1)
      throw createError({
        statusCode: 409,
        statusMessage: 'Indsatserne er låst. Vent på næste runde.',
      })
    if (committed === -2)
      throw createError({
        statusCode: 503,
        statusMessage: 'Økonomilageret skal kontrolleres af admin.',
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
    ...(record.market?.holdings.length
      ? { marketHoldings: record.market.holdings.map((h) => ({ ...h })) }
      : {}),
    shopPurchased: Object.keys(record.shopPurchases ?? {}).length > 0,
    profileDressed: !!record.profileDressedAt,
    crosswordUnaided: !!record.crosswordUnaidedAt,
    adminGiftReceived:
      !!record.adminGiftReceivedAt ||
      Object.keys(record.claims).some((id) => id.startsWith('admin-grant:')),
    crosswordCompletedCount: new Set([
      ...Object.keys(record.crosswordCompletions ?? {}),
      ...Object.keys(record.crosswordWins ?? {}),
    ]).size,
    ...(record.marketProgress ? { marketAchievements: { ...record.marketProgress.stats } } : {}),
    ...(record.badgeBalance ? { badgeBalance: record.badgeBalance } : {}),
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
    bananasplit: record.bananasplitStats ? { ...record.bananasplitStats } : undefined,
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
        ? (await redis([['GET', 'economy-public-ready:new-badges-v1']]))[0]
        : await useStorage('data').getItem('economy-public-ready:new-badges-v1')
      if (marker !== '1') {
        const completed = await historicalCrosswordCompletions()
        for (const name of Object.keys(await allEconomyRecords()))
          await mutateEconomy(name, (record) => {
            record.crosswordCompletions = {
              ...completed[nameKey(name)],
              ...record.crosswordCompletions,
            }
            syncRecordedAchievements(record)
          })
        if (redisEnabled) await redis([['SET', 'economy-public-ready:new-badges-v1', '1']])
        else await useStorage('data').setItem('economy-public-ready:new-badges-v1', '1')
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
  await waitForLocalEconomies()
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
  await Promise.all(
    flat
      .filter((_, i) => i % 2 === 0)
      .map(async (name) => {
        const record = await readEconomy(name)
        if (record) out[name] = record
      }),
  )
  return out
}
