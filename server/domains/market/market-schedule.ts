import { createHmac, timingSafeEqual } from 'node:crypto'
const active = () => process.env.VERCEL_ENV === 'production' && redisEnabled
const token = () =>
  createHmac('sha256', process.env.QSTASH_TOKEN || '')
    .update('market-engine-schedule-v1')
    .digest('hex')
const KEY = 'market:schedule:v1'
export function marketJobAuthorized(authorization?: string) {
  if (!active() || !process.env.QSTASH_TOKEN || !authorization) return false
  const actual = Buffer.from(authorization),
    expected = Buffer.from(`Bearer ${token()}`)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}
export async function marketScheduleStatus() {
  if (!active()) return 'development'
  if (!process.env.QSTASH_TOKEN) return 'not-configured'
  return (await redis([['GET', KEY]]))[0] === token().slice(0, 24) ? 'scheduled' : 'pending'
}
export async function scheduleMarketEngine() {
  const status = await marketScheduleStatus()
  if (status !== 'pending') return status
  const base = (process.env.QSTASH_URL || 'https://qstash.upstash.io').replace(/\/$/, '')
  if (!/^https:\/\/qstash(?:-[a-z0-9-]+)?\.upstash\.io$/.test(base))
    throw Error('Ugyldig QStash URL')
  await $fetch(`${base}/v2/schedules/https://stenbygaardstickers.vercel.app/api/cron/market`, {
    method: 'POST',
    timeout: 10000,
    retry: 0,
    headers: {
      Authorization: `Bearer ${process.env.QSTASH_TOKEN}`,
      'Content-Type': 'application/json',
      'Upstash-Cron': '*/15 * * * *',
      'Upstash-Schedule-Id': 'stenbygaard-market-v1',
      'Upstash-Forward-Authorization': `Bearer ${token()}`,
      'Upstash-Retries': '3',
      'Upstash-Timeout': '30s',
    },
    body: { version: 1 },
  })
  await redis([['SET', KEY, token().slice(0, 24)]])
  return 'scheduled'
}
let retryAt = 0
export async function checkMarketSchedule() {
  if (!active() || !process.env.QSTASH_TOKEN || Date.now() < retryAt) return
  retryAt = Date.now() + 3600000
  try {
    await scheduleMarketEngine()
  } catch {
    retryAt = Date.now() + 60000
    await recordOperation('Bananbørsen', 'error', 'Baggrundsberegning afventer planlægning').catch(
      () => {},
    )
  }
}
