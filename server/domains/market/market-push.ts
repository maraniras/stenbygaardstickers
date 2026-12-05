import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import type { MarketConfig } from '../../../shared/types/market'
import { readMarketNotifications, mutateMarketNotifications } from './market-notification-state'
import { expectJob } from '../platform/jobs'
import { MARKET_PREVIEW_WINDOW } from '../../../shared/utils/market'
type Kind = 'announced' | 'preview' | 'day-before' | 'hour-before' | 'opened'
interface Job {
  opensAt: string
  kind: Kind
}
const HOUR = 3600000
const active = () => process.env.VERCEL_ENV === 'production' && redisEnabled
const token = () =>
  createHmac('sha256', process.env.QSTASH_TOKEN || '')
    .update('market-launch-push-v1')
    .digest('hex')
// Reconcile old plans without invalidating existing callback credentials.
const planKey = () =>
  createHash('sha256').update(`${token()}:preview-48h-v1`).digest('hex').slice(0, 24)
const key = (job: Job) => `${job.opensAt}:${job.kind}`
const target = (job: Job) =>
  Date.parse(job.opensAt) -
  (job.kind === 'preview'
    ? MARKET_PREVIEW_WINDOW
    : job.kind === 'day-before'
      ? 24 * HOUR
      : job.kind === 'hour-before'
        ? HOUR
        : 0)
export function marketPushAuthorized(authorization?: string) {
  if (!active() || !process.env.QSTASH_TOKEN || !authorization) return false
  const a = Buffer.from(authorization),
    b = Buffer.from(`Bearer ${token()}`)
  return a.length === b.length && timingSafeEqual(a, b)
}
export async function marketPushStatus(config: MarketConfig) {
  if (!active()) return 'development'
  if (!config.opensAt) return 'unscheduled'
  if (!process.env.QSTASH_TOKEN) return 'not-configured'
  const state = await readMarketNotifications()
  return state.plan?.opensAt === config.opensAt && state.plan.tokenKey === planKey()
    ? 'scheduled'
    : 'pending'
}
async function queue(job: Job, now: number) {
  const due = target(job),
    maxDelay = 6 * 24 * HOUR
  let delivery = due
  if (delivery - now > maxDelay) delivery -= Math.ceil((delivery - now) / maxDelay - 1) * maxDelay
  const timestamp = Math.ceil(Math.max(now, delivery) / 1000)
  const base = (process.env.QSTASH_URL || 'https://qstash.upstash.io').replace(/\/$/, '')
  if (!/^https:\/\/qstash(?:-[a-z0-9-]+)?\.upstash\.io$/.test(base))
    throw Error('Ugyldig QStash URL')
  await expectJob(
    `market-launch-${job.kind}`,
    'Bananbørsen · åbningsbesked',
    new Date(due).toISOString(),
  ).catch(() => {})
  await $fetch(`${base}/v2/publish/https://stenbygaardstickers.vercel.app/api/cron/market-push`, {
    method: 'POST',
    timeout: 10000,
    retry: 0,
    headers: {
      Authorization: `Bearer ${process.env.QSTASH_TOKEN}`,
      'Content-Type': 'application/json',
      'Upstash-Forward-Authorization': `Bearer ${token()}`,
      'Upstash-Not-Before': String(timestamp),
      'Upstash-Retries': '3',
      'Upstash-Timeout': '30s',
      'Upstash-Deduplication-Id': createHash('sha256')
        .update(`${key(job)}:${timestamp}:${planKey()}`)
        .digest('hex'),
    },
    body: job,
  })
}
async function broadcast(job: Job, now: number) {
  const config = await readMarketConfig()
  if (config.opensAt !== job.opensAt) return { skipped: true }
  const state = await readMarketNotifications()
  if (state.sent[key(job)]) return { skipped: true }
  const [subs, users, muted] = await Promise.all([
    allSubs('all'),
    listUsers(),
    mutedEndpoints('market'),
  ])
  const unique = new Map(subs.map((s) => [s.endpoint, s]))
  for (const u of users)
    for (const d of Object.values(u.devices)) if (d.push) unique.set(d.push.endpoint, d.push)
  for (const endpoint of muted) unique.delete(endpoint)
  const lease = randomUUID()
  const claimed = await mutateMarketNotifications((s) => {
    if (s.sent[key(job)] || (s.leases[key(job)]?.until ?? 0) > now) return false
    s.leases[key(job)] = { token: lease, until: now + 60000 }
    return true
  })
  if (!claimed) return { skipped: true }
  try {
    const when = new Date(job.opensAt).toLocaleString('da-DK', {
      timeZone: 'Europe/Copenhagen',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    const message = {
      title:
        job.kind === 'announced'
          ? '📈 Bananbørsen har fået en startdato'
          : job.kind === 'preview'
            ? '👀 Få et smugkig på Bananbørsen'
            : job.kind === 'day-before'
              ? '📈 Bananbørsen åbner i morgen'
              : job.kind === 'hour-before'
                ? '📈 Bananbørsen åbner om én time'
                : '📈 Bananbørsen er åben!',
      body:
        job.kind === 'opened'
          ? 'Nu kan du købe dine første aktier. Bananbørsen er åben hver dag kl. 08–20.'
          : job.kind === 'preview'
            ? `Nu kan du se firmaerne og finde dine favoritter. Handel åbner ${when} kl. 08.00.`
            : `Vi åbner ${when} kl. 08.00. Find dine favoritter og gør dig klar til at investere bananer.`,
      url: '/marked',
      tag: `market-launch-${key(job)}`,
    }
    const gone = await sendPush([...unique.values()], message, { strict: true })
    for (const endpoint of gone) await removeSub('all', endpoint)
    for (const user of users)
      if (Object.values(user.devices).some((d) => d.push && gone.includes(d.push.endpoint)))
        await updateUser(nameKey(user.name), (u) => {
          for (const d of Object.values(u.devices))
            if (d.push && gone.includes(d.push.endpoint)) delete d.push
        })
    await mutateMarketNotifications((s) => {
      if (s.leases[key(job)]?.token === lease) {
        s.sent[key(job)] = new Date(now).toISOString()
        delete s.leases[key(job)]
      }
    })
    return { sent: true }
  } finally {
    await mutateMarketNotifications((s) => {
      if (s.leases[key(job)]?.token === lease) delete s.leases[key(job)]
    })
  }
}
export async function scheduleMarketPushes(config: MarketConfig, now = Date.now()) {
  if (!active() || !config.opensAt || Date.parse(config.opensAt) <= now)
    return marketPushStatus(config)
  await broadcast({ opensAt: config.opensAt, kind: 'announced' }, now)
  if (!process.env.QSTASH_TOKEN) return 'not-configured'
  const state = await readMarketNotifications()
  for (const kind of ['preview', 'day-before', 'hour-before', 'opened'] as const) {
    const job = { opensAt: config.opensAt, kind }
    if ((target(job) >= now || kind === 'preview') && !state.sent[key(job)]) await queue(job, now)
  }
  await mutateMarketNotifications((s) => {
    s.plan = { opensAt: config.opensAt!, tokenKey: planKey() }
  })
  return 'scheduled'
}
export async function deliverMarketPush(body: unknown, now = Date.now()) {
  if (!active() || !process.env.QSTASH_TOKEN) return { skipped: true }
  const job = body as Job
  if (
    !job ||
    typeof job.opensAt !== 'string' ||
    !Number.isFinite(Date.parse(job.opensAt)) ||
    !['preview', 'day-before', 'hour-before', 'opened'].includes(job.kind)
  )
    throw createError({ statusCode: 400, statusMessage: 'Ugyldig markedsbesked' })
  if ((await readMarketConfig()).opensAt !== job.opensAt) return { skipped: true }
  if (now < target(job)) {
    await queue(job, now)
    return { relayed: true }
  }
  if (
    (job.kind !== 'preview' && now > target(job) + HOUR) ||
    (job.kind !== 'opened' && now >= Date.parse(job.opensAt))
  )
    return { skipped: true }
  return broadcast(job, now)
}
let nextCheck = 0
export async function checkMarketPushSchedule() {
  if (!active() || Date.now() < nextCheck) return
  nextCheck = Date.now() + 5 * 60000
  try {
    const config = await readMarketConfig()
    if (
      config.opensAt &&
      Date.parse(config.opensAt) > Date.now() &&
      (await marketPushStatus(config)) !== 'scheduled'
    )
      await scheduleMarketPushes(config)
  } catch {
    nextCheck = Date.now() + 60000
    await recordOperation('Bananbørsen', 'error', 'Åbningsbeskeder afventer planlægning').catch(
      () => {},
    )
  }
}
