import { readBananasplitLaunch } from '../casino/bananasplit-launch'
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import type { PushSubscription } from 'web-push'
import type { ScheduledPush } from '../../../shared/types/scheduled-push'
import { expectJob } from './jobs'
import { crosswordOpeningTime } from '../../../shared/utils/crossword'
import { readShopConfig } from './shop-config'

const KEY = 'push:scheduled'
const CAS = `-- scheduled-push-cas
if (redis.call('HGET',KEYS[1],ARGV[1]) or '') ~= ARGV[2] then return 0 end
redis.call('HSET',KEYS[1],ARGV[1],ARGV[3]); return 1`
const active = () => process.env.VERCEL_ENV === 'production' && redisEnabled
const secret = () =>
  createHmac('sha256', process.env.QSTASH_TOKEN || '')
    .update('admin-scheduled-push-v1')
    .digest('hex')
let tail = Promise.resolve()

export async function listScheduledPushes(): Promise<ScheduledPush[]> {
  if (!redisEnabled)
    return Object.values(
      (await useStorage('data').getItem<Record<string, ScheduledPush>>(KEY)) ?? {},
    )
  const [values] = (await redis([['HVALS', KEY]])) as [string[]]
  return values.map((v) => JSON.parse(v))
}
async function mutate<T>(
  id: string,
  update: (job: ScheduledPush | undefined) => { job: ScheduledPush; result: T },
) {
  const previous = tail
  let release = () => {}
  tail = new Promise<void>((resolve) => {
    release = resolve
  })
  await previous
  try {
    for (let attempt = 0; attempt < 15; attempt++) {
      const store = useStorage('data')
      const local = !redisEnabled
        ? ((await store.getItem<Record<string, ScheduledPush>>(KEY)) ?? {})
        : {}
      const raw = redisEnabled
        ? String((await redis([['HGET', KEY, id]]))[0] ?? '')
        : local[id]
          ? JSON.stringify(local[id])
          : ''
      const { job, result } = update(raw ? JSON.parse(raw) : undefined)
      if (redisEnabled) {
        if ((await redisEval(CAS, [KEY], [id, raw, JSON.stringify(job)])) !== 1) continue
      } else {
        local[id] = job
        await store.setItem(KEY, local)
      }
      return result
    }
    throw createError({ statusCode: 409, statusMessage: 'Prøv igen om lidt' })
  } finally {
    release()
  }
}
export function scheduledPushAuthorized(header?: string) {
  if (!active() || !process.env.QSTASH_TOKEN || !header) return false
  const a = Buffer.from(header),
    b = Buffer.from(`Bearer ${secret()}`)
  return a.length === b.length && timingSafeEqual(a, b)
}
async function queue(job: ScheduledPush, now: number) {
  const due = Date.parse(job.at)
  const delivery = Math.min(due, now + 6 * 86400000)
  const timestamp = Math.ceil(delivery / 1000)
  const base = (process.env.QSTASH_URL || 'https://qstash.upstash.io').replace(/\/$/, '')
  if (!/^https:\/\/qstash(?:-[a-z0-9-]+)?\.upstash\.io$/.test(base))
    throw Error('Ugyldig QStash URL')
  await $fetch(
    `${base}/v2/publish/https://stenbygaardstickers.vercel.app/api/cron/scheduled-push`,
    {
      method: 'POST',
      timeout: 10000,
      retry: 0,
      headers: {
        Authorization: `Bearer ${process.env.QSTASH_TOKEN}`,
        'Upstash-Forward-Authorization': `Bearer ${secret()}`,
        'Upstash-Not-Before': String(timestamp),
        'Upstash-Retries': '5',
        'Upstash-Timeout': '30s',
        'Upstash-Deduplication-Id': createHash('sha256')
          .update(`${job.id}:${timestamp}:${secret()}`)
          .digest('hex'),
      },
      body: { id: job.id },
    },
  )
  await expectJob(`scheduled-push-${job.id}`, `Push · ${job.title}`, job.at).catch(() => {})
}
export async function createScheduledPush(
  input: unknown,
  now = Date.now(),
  internal?: { id: string; shopOpensAt?: string; bananasplitOpensAt?: string },
) {
  if (internal) {
    const existing = (await listScheduledPushes()).find((j) => j.id === internal.id)
    if (existing) return existing
  }
  const b = (input ?? {}) as Partial<ScheduledPush>
  let at = NaN
  try {
    at = Date.parse(crosswordOpeningTime(b.at) ?? '')
  } catch {
    /* Validated below. */
  }
  if (
    typeof b.title !== 'string' ||
    !b.title.trim() ||
    b.title.length > 100 ||
    typeof b.body !== 'string' ||
    !b.body.trim() ||
    b.body.length > 1000 ||
    !Number.isFinite(at) ||
    at < now + 60000 ||
    at > now + 366 * 86400000 ||
    typeof b.url !== 'string' ||
    !/^\/(?!\/)/.test(b.url) ||
    /[\\\s]/.test(b.url) ||
    [...b.url].some((c) => c.charCodeAt(0) < 32) ||
    b.url.length > 500 ||
    (b.recipients !== null &&
      (!Array.isArray(b.recipients) ||
        !b.recipients.length ||
        b.recipients.length > 200 ||
        b.recipients.some((n) => typeof n !== 'string')))
  )
    throw createError({
      statusCode: 400,
      statusMessage:
        'Udfyld titel, tekst, internt link og et tidspunkt mindst ét minut fremme (maks. ét år).',
    })
  if (active() && !process.env.QSTASH_TOKEN)
    throw createError({ statusCode: 503, statusMessage: 'QStash er ikke konfigureret.' })
  const users = await listUsers()
  const recipients =
    b.recipients === null
      ? null
      : [
          ...new Set(
            b.recipients!.map((n) => {
              const user = users.find((u) => !u.deactivatedAt && nameKey(u.name) === nameKey(n))
              if (!user)
                throw createError({
                  statusCode: 400,
                  statusMessage: 'En valgt bruger findes ikke eller er deaktiveret.',
                })
              return user.name
            }),
          ),
        ]
  const job: ScheduledPush = {
    id: internal?.id ?? randomUUID(),
    ...(internal?.shopOpensAt ? { shopOpensAt: internal.shopOpensAt } : {}),
    ...(internal?.bananasplitOpensAt ? { bananasplitOpensAt: internal.bananasplitOpensAt } : {}),
    title: b.title.trim(),
    body: b.body.trim(),
    url: b.url,
    at: new Date(at).toISOString(),
    recipients,
    createdAt: new Date(now).toISOString(),
    status: active() ? 'scheduled' : 'development',
    delivered: [],
  }
  const created = await mutate(job.id, (existing) =>
    existing ? { job: existing, result: false } : { job, result: true },
  )
  if (!created) return (await listScheduledPushes()).find((j) => j.id === job.id)!
  if (active()) {
    try {
      await queue(job, now)
    } catch {
      await mutate(job.id, (j) => ({
        job: { ...j!, status: 'failed', error: 'Kunne ikke planlægge afsendelsen. Prøv igen.' },
        result: null,
      }))
    }
  }
  return (await listScheduledPushes()).find((j) => j.id === job.id)!
}
export async function changeScheduledPush(id: string, action: unknown, now = Date.now()) {
  if (!['cancel', 'retry'].includes(String(action))) throw createError({ statusCode: 400 })
  const job = await mutate(id, (j) => {
    if (!j) throw createError({ statusCode: 404 })
    if (j.status === 'sent' || j.status === 'cancelled' || (j.lease?.until ?? 0) > now)
      throw createError({
        statusCode: 409,
        statusMessage: 'Beskeden er afsendt, annulleret eller ved at blive sendt.',
      })
    if (
      action === 'retry' &&
      (!active() || !process.env.QSTASH_TOKEN || Date.parse(j.at) < now + 60000)
    )
      throw createError({
        statusCode: 400,
        statusMessage: 'Genforsøg kræver et fremtidigt tidspunkt og QStash på drift.',
      })
    j.status = action === 'cancel' ? 'cancelled' : 'scheduled'
    delete j.error
    return { job: j, result: j }
  })
  if (action === 'retry') {
    try {
      await queue(job, now)
    } catch {
      await mutate(id, (j) => ({
        job: { ...j!, status: 'failed', error: 'Kunne ikke planlægge afsendelsen.' },
        result: null,
      }))
    }
  }
}
export async function deliverScheduledPush(input: unknown, now = Date.now()) {
  if (!active()) return { skipped: true }
  const id = (input as { id?: unknown })?.id
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) throw createError({ statusCode: 400 })
  let job = (await listScheduledPushes()).find((j) => j.id === id)
  if (!job || !['scheduled', 'failed'].includes(job.status)) return { skipped: true }
  if (job.shopOpensAt && (await readShopConfig()).opensAt !== job.shopOpensAt) {
    await mutate(id, (j) => ({ job: { ...j!, status: 'cancelled' }, result: null }))
    return { skipped: true }
  }
  if (
    job.bananasplitOpensAt &&
    (await readBananasplitLaunch()).opensAt !== job.bananasplitOpensAt
  ) {
    await mutate(id, (j) => ({ job: { ...j!, status: 'cancelled' }, result: null }))
    return { skipped: true }
  }
  if (now < Date.parse(job.at)) {
    await queue(job, now)
    return { relayed: true }
  }
  if (now - Date.parse(job.at) > 86400000) {
    await mutate(id, (j) => ({
      job: { ...j!, status: 'failed', error: 'Tidspunktet er overskredet med mere end ét døgn.' },
      result: null,
    }))
    return { skipped: true }
  }
  const lease = randomUUID()
  const claimed = await mutate(id, (j) => {
    const ok = !!j && ['scheduled', 'failed'].includes(j.status) && (j.lease?.until ?? 0) <= now
    if (ok) j!.lease = { token: lease, until: now + 120000 }
    return { job: j!, result: ok }
  })
  if (!claimed) {
    const current = (await listScheduledPushes()).find((j) => j.id === id)
    if (current?.lease && current.lease.until > now)
      throw createError({
        statusCode: 503,
        statusMessage: 'Afsendelsen er allerede i gang. Prøv igen.',
      })
    return { skipped: true }
  }
  try {
    job = (await listScheduledPushes()).find((j) => j.id === id)!
    const [users, muted, publicSubs] = await Promise.all([
      listUsers(),
      mutedEndpoints('messages'),
      job.recipients === null ? allSubs('all') : Promise.resolve([]),
    ])
    const subs = new Map(publicSubs.map((s) => [s.endpoint, s]))
    for (const user of users)
      if (
        !user.deactivatedAt &&
        (job.recipients === null || job.recipients.some((n) => nameKey(n) === nameKey(user.name)))
      )
        for (const d of Object.values(user.devices)) if (d.push) subs.set(d.push.endpoint, d.push)
    for (const endpoint of muted) subs.delete(endpoint)
    const pending = [...subs.values()]
    const delivered = job.delivered
    const message = { title: job.title, body: job.body, url: job.url, tag: `scheduled-${id}` }
    const send = async (sub: PushSubscription) => {
      const key = createHash('sha256').update(sub.endpoint).digest('hex')
      if (delivered.includes(key)) return
      const gone = await sendPush([sub], message, { strict: true })
      for (const endpoint of gone) await removeSub('all', endpoint)
      await mutate(id, (j) => {
        if (j!.lease?.token !== lease) throw Error('Afsendelsen har mistet sin lås')
        j!.delivered.push(key)
        j!.lease!.until = Date.now() + 120000
        return { job: j!, result: null }
      })
    }
    const started = Date.now()
    for (let i = 0; i < pending.length; i += 8) {
      const results = await Promise.allSettled(pending.slice(i, i + 8).map(send))
      const failed = results.find((r) => r.status === 'rejected')
      if (failed?.status === 'rejected') throw failed.reason
      if (i + 8 < pending.length && Date.now() - started > 20000)
        throw createError({
          statusCode: 503,
          statusMessage: 'Afsendelsen fortsætter ved næste forsøg.',
        })
    }
    await mutate(id, (j) => {
      if (j!.lease?.token !== lease) throw Error('Afsendelsen har mistet sin lås')
      return {
        job: {
          ...j!,
          status: 'sent',
          sentAt: new Date(now).toISOString(),
          lease: undefined,
          error: undefined,
        },
        result: null,
      }
    })
    return { sent: true }
  } catch (error) {
    await mutate(id, (j) => ({
      job: {
        ...j!,
        ...(j!.lease?.token === lease
          ? {
              status: 'failed' as const,
              error: 'Afsendelsen fejlede. Automatiske genforsøg fortsætter.',
              lease: undefined,
            }
          : {}),
      },
      result: null,
    }))
    throw error
  }
}
