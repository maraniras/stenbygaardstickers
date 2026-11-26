import { createHash } from 'node:crypto'
import type { H3Event } from 'h3'
import { list, del } from '@vercel/blob'
import { recordOperation } from './operations'
export const UPLOAD_MAX_PER_HOUR = 60
export const UPLOAD_MAX_BYTES_PER_DAY = 2 * 1024 * 1024 * 1024
export const UPLOAD_ORPHAN_AGE = 72 * 3600000
interface UploadIntent {
  path: string
  createdAt: number
  size: number
  owner: string
}
const RESERVE = `local old=redis.call('HGET',KEYS[3],ARGV[1])
if old then local saved=cjson.decode(old); if saved.owner == ARGV[5] and saved.size == tonumber(ARGV[2]) then return 1 else return -3 end end
if tonumber(redis.call('GET',KEYS[1]) or '0') >= tonumber(ARGV[3]) then return -1 end
if tonumber(redis.call('GET',KEYS[2]) or '0') + tonumber(ARGV[2]) > tonumber(ARGV[4]) then return -2 end
redis.call('INCR',KEYS[1]); redis.call('EXPIRE',KEYS[1],7200)
redis.call('INCRBY',KEYS[2],ARGV[2]); redis.call('EXPIRE',KEYS[2],172800)
redis.call('HSET',KEYS[3],ARGV[1],ARGV[6]); return 1`
let localTail = Promise.resolve()
export function uploadSize(payload: string | null, pathname: string) {
  const maximum = /^(dev\/)?avatars\//.test(pathname) ? 10 * 1024 * 1024 : 100 * 1024 * 1024
  if (!payload) return maximum // Old clients remain supported, with the full size reserved.
  let value: unknown
  try {
    value = JSON.parse(payload)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Ugyldige uploadoplysninger' })
  }
  const size = (value as { size?: unknown })?.size
  if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 1 || size > maximum)
    throw createError({ statusCode: 400, statusMessage: 'Filen er for stor eller tom' })
  return size
}
export async function reserveUpload(
  path: string,
  size: number,
  identity: string,
  now = Date.now(),
) {
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 100 * 1024 * 1024 ||
    !(
      /^\/api\/media\/[\w-]+\.[a-z0-9]+$/i.test(path) ||
      /^(dev\/)?(stickers|avatars)\/[\w.-]+$/.test(path)
    )
  )
    throw createError({ statusCode: 400, statusMessage: 'Ugyldig upload' })
  const owner = createHash('sha256').update(identity).digest('hex'),
    hour = Math.floor(now / 3600000),
    day = Math.floor(now / 86400000)
  const intent: UploadIntent = { path, createdAt: now, size, owner }
  let outcome: number
  if (redisEnabled)
    outcome = (await redisEval(
      RESERVE,
      [`upload:count:${owner}:${hour}`, `upload:bytes:${owner}:${day}`, 'upload:intents'],
      [
        path,
        String(size),
        String(UPLOAD_MAX_PER_HOUR),
        String(UPLOAD_MAX_BYTES_PER_DAY),
        owner,
        JSON.stringify(intent),
      ],
    )) as number
  else {
    let result = 0
    const job = localTail
      .catch(() => {})
      .then(async () => {
        const storage = useStorage('data'),
          intents = (await storage.getItem<Record<string, UploadIntent>>('upload:intents')) ?? {},
          limits =
            (await storage.getItem<
              Record<
                string,
                { hour: number; day: number; count: number; bytes: number; at: number }
              >
            >('upload:limits')) ?? {}
        if (intents[path]) {
          result = intents[path]!.owner === owner && intents[path]!.size === size ? 1 : -3
          return
        }
        for (const [key, value] of Object.entries(limits))
          if (value.at < now - 2 * 86400000) delete limits[key]
        const before = limits[owner],
          count = before?.hour === hour ? before.count : 0,
          bytes = before?.day === day ? before.bytes : 0
        if (count >= UPLOAD_MAX_PER_HOUR) {
          result = -1
          return
        }
        if (bytes + size > UPLOAD_MAX_BYTES_PER_DAY) {
          result = -2
          return
        }
        limits[owner] = { hour, day, count: count + 1, bytes: bytes + size, at: now }
        intents[path] = intent
        await storage.setItem('upload:limits', limits)
        await storage.setItem('upload:intents', intents)
        result = 1
      })
    localTail = job
    await job
    outcome = result
  }
  if (outcome !== 1)
    throw createError({
      statusCode: 429,
      statusMessage:
        outcome === -1
          ? 'Der er uploadet mange filer. Prøv igen om en time.'
          : outcome === -2
            ? 'Dagens uploadgrænse er nået. Prøv igen i morgen.'
            : 'Uploadnavnet er allerede i brug.',
    })
}
export async function authorizeUpload(event: H3Event, path: string, payload: string | null) {
  const size = uploadSize(payload, path)
  await reserveUpload(path, size, getRequestIP(event, { xForwardedFor: true }) ?? 'unknown')
  return size
}
export function uploadReferences(
  stickers: StoredSticker[],
  users: UserRecord[],
  config: { companies: { logo: string | null }[] },
) {
  return new Set([
    ...stickers.flatMap((s) => s.media.flatMap((m) => [m.src, ...(m.poster ? [m.poster] : [])])),
    ...users.flatMap((u) => (u.avatar ? [u.avatar] : [])),
    ...config.companies.flatMap((c) => (c.logo ? [c.logo] : [])),
  ])
}
export function orphanCandidate(
  intent: UploadIntent,
  pathname: string,
  uploadedAt: number,
  references: Set<string>,
  url: string,
  now: number,
) {
  if (
    now - intent.createdAt < UPLOAD_ORPHAN_AGE ||
    now - uploadedAt < UPLOAD_ORPHAN_AGE ||
    references.has(url)
  )
    return false
  if (intent.path.startsWith('/api/media/')) return pathname === intent.path
  const dot = intent.path.lastIndexOf('.'),
    stem = intent.path.slice(0, dot),
    ext = intent.path.slice(dot)
  return (
    pathname === intent.path ||
    (pathname.startsWith(stem + '-') &&
      pathname.endsWith(ext) &&
      /^[A-Za-z0-9]+$/.test(pathname.slice(stem.length + 1, -ext.length)))
  )
}
/** Only tracked uploads can be deleted. Referenced, recent and pre-feature files are protected. */
export async function cleanupUploads(event: H3Event, dryRun = true, now = Date.now()) {
  const [stickers, users, config] = await Promise.all([
    listStickers(),
    listUsers(),
    readMarketConfig(),
  ])
  const refs = uploadReferences(stickers, users, config),
    storage = useStorage('data')
  let intents: Record<string, UploadIntent>
  if (redisEnabled) {
    const flat = (await redis([['HGETALL', 'upload:intents']]))[0] as string[]
    intents = {}
    for (let i = 0; i < flat.length; i += 2) intents[flat[i]!] = JSON.parse(flat[i + 1]!)
  } else {
    await localTail.catch(() => {})
    intents = (await storage.getItem<Record<string, UploadIntent>>('upload:intents')) ?? {}
  }
  let candidates = 0,
    deleted = 0,
    released = 0
  for (const intent of Object.values(intents)) {
    if (now - intent.createdAt < UPLOAD_ORPHAN_AGE) continue
    let keepIntent = false
    if (intent.path.startsWith('/api/media/')) {
      if (orphanCandidate(intent, intent.path, intent.createdAt, refs, intent.path, now)) {
        candidates++
        if (!dryRun) {
          await storage.removeItem(`uploads:${intent.path.split('/').pop()}`)
          deleted++
        }
      }
    } else if (blobEnabled) {
      if (
        !intent.path.startsWith(`${blobFolder}stickers/`) &&
        !intent.path.startsWith(`${blobFolder}avatars/`)
      )
        continue
      const prefix = intent.path.slice(0, intent.path.lastIndexOf('.'))
      let cursor: string | undefined
      do {
        const page = await list({ prefix, cursor, ...blobAuth(event) })
        for (const blob of page.blobs) {
          // A signed upload may complete long after its reservation. Keep tracking it
          // until the actual file has also passed the grace period.
          if (
            orphanCandidate(intent, blob.pathname, intent.createdAt, new Set(), blob.url, now) &&
            now - new Date(blob.uploadedAt).getTime() < UPLOAD_ORPHAN_AGE
          )
            keepIntent = true
          if (
            orphanCandidate(
              intent,
              blob.pathname,
              new Date(blob.uploadedAt).getTime(),
              refs,
              blob.url,
              now,
            )
          ) {
            candidates++
            if (!dryRun) {
              await del(blob.url, blobAuth(event))
              deleted++
            }
          }
        }
        cursor = page.hasMore ? page.cursor : undefined
      } while (cursor)
    } else continue
    if (!dryRun && !keepIntent) {
      if (redisEnabled) await redis([['HDEL', 'upload:intents', intent.path]])
      else {
        const job = localTail
          .catch(() => {})
          .then(async () => {
            const current =
              (await storage.getItem<Record<string, UploadIntent>>('upload:intents')) ?? {}
            delete current[intent.path]
            await storage.setItem('upload:intents', current)
          })
        localTail = job
        await job
      }
      released++
    }
  }
  if (!dryRun && deleted)
    await recordOperation('Upload', 'info', `${deleted} ubrugte uploads ryddet op`)
  return { dryRun, candidates, deleted, released, minimumAgeHours: 72 }
}
