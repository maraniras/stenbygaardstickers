import { createHash } from 'node:crypto'
import { readShopConfig } from './shop-config'
import { createScheduledPush, changeScheduledPush } from './scheduled-push'
import { SHOP_ITEMS, shopItemPrice } from '../../../shared/utils/shop'
export async function ensureShopLaunchPush(now = Date.now()) {
  if (process.env.VERCEL_ENV !== 'production' || !redisEnabled) return 'development'
  const config = await readShopConfig()
  const due = Date.parse(config.opensAt)
  if (due < now + 60000) return 'started'
  const hash = createHash('sha256').update(`shop-opening:${config.opensAt}`).digest('hex')
  const id = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`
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
  const discount = Math.min(...SHOP_ITEMS.map((i) => shopItemPrice(i, config, due).discount))
  const body = discount
    ? `Åbningsudsalg: Spar ${discount} % på alle profilrammer og bannere. Find dit nye look i shoppen!`
    : 'Find din nye profilramme eller dit nye banner i shoppen!'
  const job = await createScheduledPush(
    { title: 'Shoppen er åben 🎁', body, url: '/shop', at, recipients: null },
    now,
    { id, shopOpensAt: config.opensAt },
  )
  if (job.status === 'failed') {
    await changeScheduledPush(job.id, 'retry', now)
    return 'scheduled'
  }
  return job.status
}
let last = 0,
  pending: Promise<unknown> | undefined
export async function checkShopLaunchPush() {
  if (process.env.VERCEL_ENV !== 'production' || !redisEnabled || Date.now() - last < 600000) return
  if (pending) return pending
  last = Date.now()
  pending = ensureShopLaunchPush()
    .catch(() => {
      console.error('Kunne ikke planlægge shoppens åbningsbesked')
    })
    .finally(() => {
      pending = undefined
    })
  return pending
}
