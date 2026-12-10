import { createHash } from 'node:crypto'
import { readBananasplitLaunch } from './bananasplit-launch'
import {
  createScheduledPush,
  changeScheduledPush,
  deliverScheduledPush,
  listScheduledPushes,
} from '../platform/scheduled-push'
export async function ensureBananasplitLaunchPush(now = Date.now()) {
  if (process.env.VERCEL_ENV !== 'production' || !redisEnabled) return 'development'
  const config = await readBananasplitLaunch()
  if (!config.opensAt) return 'unscheduled'
  const hash = createHash('sha256').update(`bananasplit-opening:${config.opensAt}`).digest('hex')
  const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`
  const due = Date.parse(config.opensAt)
  if (due < now + 60000) {
    const existing = (await listScheduledPushes()).find((job) => job.id === id)
    if (existing && ['scheduled', 'failed'].includes(existing.status) && due <= now)
      await deliverScheduledPush({ id }, now)
    return existing?.status ?? 'started'
  }
  const at = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Copenhagen',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(new Date(due))
    .replace(' ', 'T')
  const job = await createScheduledPush(
    {
      title: 'Bananasplit er åbnet! 🍨',
      body: 'Tre skåle, gode toppings og risiko for rådden dessert. Prøv det nye casinospil!',
      url: '/spil/bananasplit',
      at,
      recipients: null,
    },
    now,
    { id, bananasplitOpensAt: config.opensAt },
  )
  if (job.status === 'failed') {
    await changeScheduledPush(job.id, 'retry', now)
    return (await listScheduledPushes()).find((item) => item.id === job.id)?.status ?? 'failed'
  }
  return job.status
}
let next = 0
let pending: Promise<unknown> | undefined
export async function checkBananasplitLaunchPush() {
  if (process.env.VERCEL_ENV !== 'production' || !redisEnabled || Date.now() < next) return
  if (pending) return pending
  next = Date.now() + 600000
  pending = ensureBananasplitLaunchPush()
    .catch(() => {
      next = Date.now() + 60000
      console.error('Bananasplits åbningspush afventer genforsøg')
    })
    .finally(() => {
      pending = undefined
    })
  return pending
}
