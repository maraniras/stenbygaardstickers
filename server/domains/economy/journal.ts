import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
import { put } from '@vercel/blob'
import type { H3Event } from 'h3'
import type { BananaTransaction } from '../../../shared/types/economy'
import { transactionKey } from './storage-layout'
import { withLocalEconomyLock } from './local-lock'
export interface JournalArchive {
  id: string
  url?: string
  count: number
  sha256: string
  createdAt: string
}
export const journalMember = (id: string, item: BananaTransaction) =>
  `${new Date(item.at).toISOString()}|${id}`
const indexKey = (name: string) => `economy-journal-index:${nameKey(name)}`
const hashKey = (name: string) => `economy-journal:${nameKey(name)}`
const manifestKey = 'economy-journal-archives'
const SEED = `if redis.call('EXISTS',KEYS[3]) == 1 then return 1 end
for _,item in ipairs(cjson.decode(ARGV[1])) do if redis.call('HEXISTS',KEYS[1],item[1]) == 1 then redis.call('ZADD',KEYS[2],0,item[2]) end end
redis.call('SET',KEYS[3],'1');return 1`
export function packJournalArchive(entries: Record<string, BananaTransaction>, secret: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv(
      'aes-256-gcm',
      createHash('sha256').update(`journal-v1:${secret}`).digest(),
      iv,
    )
  const encrypted = Buffer.concat([
    cipher.update(gzipSync(JSON.stringify(entries))),
    cipher.final(),
  ])
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted])
}
export function unpackJournalArchive(
  bytes: Buffer,
  secret: string,
): Record<string, BananaTransaction> {
  const cipher = createDecipheriv(
    'aes-256-gcm',
    createHash('sha256').update(`journal-v1:${secret}`).digest(),
    bytes.subarray(0, 12),
  )
  cipher.setAuthTag(bytes.subarray(12, 28))
  return JSON.parse(
    gunzipSync(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]), {
      maxOutputLength: 8 * 1024 * 1024,
    }).toString('utf8'),
  )
}
export async function journalArchives(name: string): Promise<JournalArchive[]> {
  if (redisEnabled)
    return JSON.parse(String((await redis([['HGET', manifestKey, nameKey(name)]]))[0] ?? '[]'))
  return (
    (await useStorage('data').getItem<JournalArchive[]>(
      `${manifestKey}:${encodeURIComponent(nameKey(name))}`,
    )) ?? []
  )
}
const manifest = journalArchives
export async function hydrateJournal(
  name: string,
  values: Record<string, BananaTransaction | string>,
) {
  const result: Record<string, BananaTransaction> = {},
    archives = Object.values(values).some((v) => typeof v === 'string') ? await manifest(name) : []
  const loaded = new Map<string, Record<string, BananaTransaction>>()
  for (const [id, value] of Object.entries(values)) {
    if (typeof value !== 'string') {
      result[id] = value
      continue
    }
    const archiveId = value.slice(1),
      entry = archives.find((a) => a.id === archiveId)
    if (!value.startsWith('@') || !entry) throw Error('Transaktionsarkivet mangler')
    if (!loaded.has(archiveId)) {
      let bytes: Buffer
      if (entry.url) {
        const url = new URL(entry.url)
        if (
          url.protocol !== 'https:' ||
          !/^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i.test(url.hostname) ||
          !url.pathname.startsWith(`/${blobFolder}journal-archives/`)
        )
          throw Error('Ugyldig arkivadresse')
        bytes = Buffer.from(
          await $fetch<ArrayBuffer>(entry.url, {
            responseType: 'arrayBuffer',
            timeout: 15000,
            retry: 1,
          }),
        )
      } else
        bytes = Buffer.from(
          (await useStorage('data').getItem<string>(`journal-archive:${archiveId}`)) ?? '',
          'base64',
        )
      if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256)
        throw Error('Transaktionsarkivet er beskadiget')
      loaded.set(archiveId, unpackJournalArchive(bytes, await gameSecret()))
    }
    const item = loaded.get(archiveId)![id]
    if (!item || transactionKey(item) !== id) throw Error('Transaktionen mangler i arkivet')
    result[id] = item
  }
  return result
}
export async function readJournalPage(
  name: string,
  options: { cursor?: string; limit?: number; search?: string } = {},
) {
  const limit = Math.min(250, Math.max(1, options.limit ?? 100)),
    cursor = options.cursor ?? '',
    search = (options.search ?? '').trim().toLocaleLowerCase('da')
  if (cursor && !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z\|[a-f0-9]{64}$/.test(cursor))
    throw createError({ statusCode: 400, statusMessage: 'Ugyldig historikside' })
  let pairs: [string, string][], total: number
  if (redisEnabled) {
    const ready = `${indexKey(name)}:ready`
    if (!(await redis([['GET', ready]]))[0]) {
      const [flat] = (await redis([['HGETALL', hashKey(name)]])) as [string[]]
      const seed = []
      for (let i = 0; i < flat.length; i += 2)
        if (!flat[i + 1]!.startsWith('@'))
          seed.push([flat[i], journalMember(flat[i]!, JSON.parse(flat[i + 1]!))])
      // Legacy accounts may not yet have a journal. Import their retained history once.
      if (!flat.length) {
        const record = await readEconomy(name)
        if (record?.history.length)
          await redis([
            [
              'HSET',
              hashKey(name),
              ...record.history.flatMap((t) => [transactionKey(t), JSON.stringify(t)]),
            ],
          ])
        for (const t of record?.history ?? [])
          seed.push([transactionKey(t), journalMember(transactionKey(t), t)])
      }
      await redisEval(SEED, [hashKey(name), indexKey(name), ready], [JSON.stringify(seed)])
    }
    const [members, count] = (await redis([
      ['ZREVRANGEBYLEX', indexKey(name), cursor ? `(${cursor}` : '+', '-', 'LIMIT', 0, limit],
      ['ZCARD', indexKey(name)],
    ])) as [string[], number]
    total = count
    const ids = members.map((m) => m.slice(25))
    const values = ids.length
      ? ((await redis([['HMGET', hashKey(name), ...ids]]))[0] as (string | null)[])
      : []
    pairs = members.flatMap((m, i) => (values[i] === null ? [] : [[m, values[i]!]]))
  } else {
    const raw = await useStorage('data').getItem<any>(
      `economy:${encodeURIComponent(nameKey(name))}`,
    )
    const wallet = typeof raw === 'string' ? JSON.parse(raw) : raw
    const values =
      wallet?.localJournal ??
      Object.fromEntries(
        (wallet?.history ?? []).map((t: BananaTransaction) => [transactionKey(t), t]),
      )
    const hydrated = await hydrateJournal(name, values)
    const all = Object.entries(hydrated)
      .map(([id, t]) => [journalMember(id, t), JSON.stringify(t)] as [string, string])
      .sort(([a], [b]) => b.localeCompare(a))
    total = all.length
    pairs = all.filter(([member]) => !cursor || member < cursor).slice(0, limit)
  }
  const raw = Object.fromEntries(
    pairs.map(([m, v]) => [m.slice(25), v.startsWith('@') ? v : JSON.parse(v)]),
  )
  const values = await hydrateJournal(name, raw)
  const history = pairs
    .map(([m]) => values[m.slice(25)]!)
    .filter((t) => !search || `${t.label} ${t.amount}`.toLocaleLowerCase('da').includes(search))
  return { history, total, nextCursor: pairs.length === limit ? pairs.at(-1)![0] : null }
}
const ARCHIVE_CAS = `if (redis.call('HGET',KEYS[2],ARGV[1]) or '[]') ~= ARGV[2] then return 0 end
local rows=cjson.decode(ARGV[4]);for _,row in ipairs(rows) do if redis.call('HGET',KEYS[1],row[1]) ~= row[2] then return 0 end end
redis.call('HSET',KEYS[2],ARGV[1],ARGV[3]);for _,row in ipairs(rows) do redis.call('HSET',KEYS[1],row[1],ARGV[5]) end;return 1`
export async function archiveJournal(name: string, event: H3Event, now = Date.now()) {
  if (redisEnabled) await readJournalPage(name, { limit: 1 })
  const before = await manifest(name),
    cutoff = now - 90 * 86400000
  let values: Record<string, BananaTransaction> = {}
  if (redisEnabled) {
    const [flat] = (await redis([['HGETALL', hashKey(name)]])) as [string[]]
    for (let i = 0; i < flat.length; i += 2)
      if (!flat[i + 1]!.startsWith('@')) values[flat[i]!] = JSON.parse(flat[i + 1]!)
  } else {
    const raw = await useStorage('data').getItem<any>(
      `economy:${encodeURIComponent(nameKey(name))}`,
    )
    const saved = typeof raw === 'string' ? JSON.parse(raw) : raw
    values = saved?.localJournal ?? {}
  }
  const selected = Object.fromEntries(
    Object.entries(values)
      .filter(([, t]) => Date.parse(t.at) < cutoff)
      .sort(([, a], [, b]) => a.at.localeCompare(b.at))
      .slice(0, 500),
  )
  if (!Object.keys(selected).length) return { archived: 0 }
  const id = randomUUID(),
    bytes = packJournalArchive(selected, await gameSecret()),
    entry: JournalArchive = {
      id,
      count: Object.keys(selected).length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      createdAt: new Date(now).toISOString(),
    }
  if (blobEnabled)
    entry.url = (
      await put(`${blobFolder}journal-archives/${id}.bin`, bytes, {
        access: 'public',
        addRandomSuffix: true,
        ...blobAuth(event),
      })
    ).url
  else await useStorage('data').setItem(`journal-archive:${id}`, bytes.toString('base64'))
  if (redisEnabled) {
    const rows = Object.entries(selected).map(([key, t]) => [key, JSON.stringify(t)])
    // Compare original bytes, including field order, rather than reserializing Redis JSON.
    const originals = (
      await redis([['HMGET', hashKey(name), ...Object.keys(selected)]])
    )[0] as string[]
    rows.forEach((row, i) => {
      row[1] = originals[i]!
    })
    const committed = await redisEval(
      ARCHIVE_CAS,
      [hashKey(name), manifestKey],
      [
        nameKey(name),
        JSON.stringify(before),
        JSON.stringify([...before, entry]),
        JSON.stringify(rows),
        `@${id}`,
      ],
    )
    if (committed !== 1) return { archived: 0 }
  } else
    await withLocalEconomyLock(name, async () => {
      const store = useStorage('data'),
        key = `economy:${encodeURIComponent(nameKey(name))}`,
        raw = await store.getItem<any>(key),
        saved = typeof raw === 'string' ? JSON.parse(raw) : raw
      for (const [id, item] of Object.entries(selected))
        if (JSON.stringify(saved.localJournal?.[id]) !== JSON.stringify(item))
          throw Error('Journalen blev ændret under arkivering')
      await store.setItem(`${manifestKey}:${encodeURIComponent(nameKey(name))}`, [...before, entry])
      for (const key of Object.keys(selected)) saved.localJournal[key] = `@${id}`
      await store.setItem(key, JSON.stringify(saved))
    })
  return { archived: entry.count }
}
