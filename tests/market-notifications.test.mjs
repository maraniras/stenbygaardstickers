import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { setup } from './helpers/economy-harness.mjs'
const now = Date.parse('2026-11-30T10:00:00Z')
const company = {
  id: 'a',
  ticker: 'AAA',
  name: 'Firma A',
  risk: 'medium',
  initialPrice: 100,
  logo: null,
}
const snapshot = {
  revision: 1,
  companies: [company],
  opensAt: '2026-11-30T07:00:00.000Z',
  quoteAt: new Date(now).toISOString(),
  serverNow: new Date(now).toISOString(),
  prices: { a: 100 },
  tradingEnabled: true,
}
function harness(production = false) {
  const h = setup(false)
  const a = h.api
  a.process = {
    env: {
      VERCEL_ENV: production ? 'production' : 'development',
      QSTASH_TOKEN: 'test-market-token',
    },
  }
  const raw = new Map()
  a.redisEnabled = production
  a.redis = async (commands) =>
    commands.map(([cmd, key]) => {
      if (cmd === 'GET') return raw.get(key) ?? null
      throw Error(cmd)
    })
  a.redisEval = async (_script, [key], [before, after]) => {
    if ((raw.get(key) ?? '') !== before) return 0
    raw.set(key, after)
    return 1
  }
  const state = h.load('server/domains/market/market-notification-state.ts')
  const alerts = h.load('server/domains/market/market-alerts.ts')
  h.load('server/domains/platform/jobs.ts').expectJob = async () => {}
  const push = h.load('server/domains/market/market-push.ts')
  let config = { ...snapshot, opensAt: '2026-12-02T07:00:00.000Z' }
  let history = []
  h.load('server/domains/market/market-history.ts').readMarketPriceHistory = async () => history
  const user = {
    name: 'Anna',
    devices: { one: { push: { endpoint: 'test-endpoint', keys: {} } } },
    notify: {},
  }
  a.findUser = async (name) => (name === 'Anna' ? { key: 'anna', user } : undefined)
  a.listUsers = async () => [user]
  a.readMarketConfig = async () => config
  a.recordOperation = async () => {}
  a.updateUser = async (_key, update) => update(user)
  a.allSubs = async () => [user.devices.one?.push].filter(Boolean)
  a.mutedEndpoints = async () => new Set()
  a.removeSub = async () => {}
  const sent = [],
    queued = []
  let fail = false
  a.sendPush = async (subs, message, options) => {
    assert.equal(options.strict, true)
    if (fail) throw Error('transient push failure')
    sent.push({ subs, message })
    return []
  }
  a.$fetch = async (url, options) => {
    queued.push({ url, ...options })
    return {}
  }
  a.defineEventHandler = (f) => f
  a.setHeader = () => {}
  a.economyUser = async () => ({ user })
  a.getRouterParam = (event) => event.id
  return {
    ...h,
    state,
    alerts,
    push,
    sent,
    queued,
    user,
    setFail: (v) => {
      fail = v
    },
    history: (points) => {
      history = [{ id: 'a', name: 'a', points }]
    },
    config: (value) => {
      config = value
    },
  }
}
test('start dates resolve to 08:00 Copenhagen across DST and reject impossible dates', () => {
  const h = harness(),
    { marketStartAt, marketStartDate } = h.load('shared/utils/market-hours.ts')
  for (const [date, utc] of [
    ['2026-12-02', '07'],
    ['2027-07-01', '06'],
    ['2027-03-28', '06'],
    ['2027-10-31', '07'],
  ]) {
    assert.equal(marketStartAt(date), date + 'T' + utc + ':00:00.000Z')
    assert.equal(marketStartDate(marketStartAt(date)), date)
  }
  for (const date of ['2027-02-30', '2027-13-01', 'wrong', '2027-01-01T08:00'])
    assert.throws(() => marketStartAt(date))
})
test('alarms infer direction on the server, preserve ownership, and enforce the concurrent limit', async () => {
  const h = harness(),
    a = h.alerts
  assert.equal(
    (
      await a.createMarketAlert(
        'Anna',
        { companyId: 'a', target: 110, direction: 'below' },
        snapshot,
        now,
      )
    ).direction,
    'above',
  )
  assert.equal(
    (await a.createMarketAlert('Anna', { companyId: 'a', target: 90 }, snapshot, now)).direction,
    'below',
  )
  for (const target of [100, 0, -1, NaN, 2.555, '120'])
    await assert.rejects(
      () => a.createMarketAlert('Anna', { companyId: 'a', target }, snapshot, now),
      (e) => e.statusCode === 400,
    )
  await assert.rejects(
    () => a.createMarketAlert('Anna', { companyId: 'a', target: 110 }, snapshot, now),
    (e) => e.statusCode === 409,
  )
  const results = await Promise.allSettled(
    Array.from({ length: 25 }, (_, i) =>
      a.createMarketAlert('Anna', { companyId: 'a', target: 200 + i }, snapshot, now),
    ),
  )
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 18)
  assert.equal(Object.keys((await h.state.readMarketNotifications()).alarms).length, 20)
  const other = await a.createMarketAlert('Mathias', { companyId: 'a', target: 110 }, snapshot, now)
  const remove = h.load('server/api/market/alerts/[id].delete.ts').default
  await assert.rejects(
    () => remove({ id: other.id }),
    (e) => e.statusCode === 404,
  )
  assert.ok((await h.state.readMarketNotifications()).alarms[other.id])
})
test('replaying minute history catches a transient crossing even when the latest quote is back below', async () => {
  const h = harness(),
    a = h.alerts
  const alert = await a.createMarketAlert('Anna', { companyId: 'a', target: 110 }, snapshot, now)
  h.history([
    { at: now - 60000, value: 120 },
    { at: now + 60000, value: 111 },
    { at: now + 120000, value: 100 },
  ])
  await a.captureMarketAlerts({ ...snapshot, quoteAt: new Date(now + 120000).toISOString() })
  const saved = (await h.state.readMarketNotifications()).alarms[alert.id]
  assert.equal(saved.triggeredAt, new Date(now + 60000).toISOString())
  assert.equal(saved.triggeredPrice, 111)
  assert.equal(h.sent.length, 0)
})
test('alarm delivery retries failures, respects preferences, claims concurrent sends, then deletes on success', async () => {
  const h = harness(true),
    a = h.alerts
  const alert = await a.createMarketAlert('Anna', { companyId: 'a', target: 110 }, snapshot, now)
  await a.captureMarketAlerts({
    ...snapshot,
    quoteAt: new Date(now + 60000).toISOString(),
    prices: { a: 111 },
  })
  h.setFail(true)
  await a.deliverMarketAlerts(now + 120000)
  assert.ok((await h.state.readMarketNotifications()).alarms[alert.id])
  h.setFail(false)
  h.user.notify['market-alerts'] = false
  await a.deliverMarketAlerts(now + 180000)
  assert.equal(h.sent.length, 0)
  h.user.notify['market-alerts'] = true
  await Promise.all([a.deliverMarketAlerts(now + 240000), a.deliverMarketAlerts(now + 240000)])
  assert.equal(h.sent.length, 1)
  assert.equal(h.sent[0].message.url, '/marked/firma/a')
  assert.equal((await h.state.readMarketNotifications()).alarms[alert.id], undefined)
})
test('local alarms never send push and cancelled or deactivated users do not receive alarms', async () => {
  const h = harness()
  await h.alerts.deliverMarketAlerts()
  assert.equal(h.sent.length, 0)
  const prod = harness(true)
  const alert = await prod.alerts.createMarketAlert(
    'Anna',
    { companyId: 'a', target: 90 },
    snapshot,
    now,
  )
  await prod.alerts.captureMarketAlerts({
    ...snapshot,
    quoteAt: new Date(now + 60000).toISOString(),
    prices: { a: 89 },
  })
  prod.user.deactivatedAt = '2026-11-30'
  await prod.alerts.deliverMarketAlerts(now + 120000)
  assert.equal(prod.sent.length, 0)
  assert.equal((await prod.state.readMarketNotifications()).alarms[alert.id], undefined)
})
test('launch announces once, queues exact day/hour/opening times, and skips stale and duplicate callbacks', async () => {
  const h = harness(true),
    opensAt = '2026-12-02T07:00:00.000Z'
  const config = { ...snapshot, opensAt }
  assert.equal(await h.push.scheduleMarketPushes(config, now), 'scheduled')
  await h.push.scheduleMarketPushes(config, now)
  assert.equal(h.sent.length, 1)
  assert.equal(h.queued.length, 8)
  assert.deepEqual(
    h.queued
      .slice(0, 4)
      .map((q) => new Date(Number(q.headers['Upstash-Not-Before']) * 1000).toISOString()),
    [new Date(now).toISOString(), '2026-12-01T07:00:00.000Z', '2026-12-02T06:00:00.000Z', opensAt],
  )
  assert.equal(h.sent[0].message.url, '/marked')
  const job = { opensAt, kind: 'hour-before' },
    at = Date.parse(opensAt) - 3600000
  await h.push.deliverMarketPush(job, at)
  await h.push.deliverMarketPush(job, at + 1)
  assert.equal(h.sent.length, 2)
  h.config({ ...config, opensAt: '2026-12-03T07:00:00.000Z' })
  assert.equal(
    (await h.push.deliverMarketPush({ opensAt, kind: 'opened' }, Date.parse(opensAt))).skipped,
    true,
  )
  const auth = createHmac('sha256', 'test-market-token')
    .update('market-launch-push-v1')
    .digest('hex')
  assert.equal(h.push.marketPushAuthorized('Bearer ' + auth), true)
  assert.equal(h.push.marketPushAuthorized('Bearer wrong'), false)
})
test('failed launch pushes retry without consuming the receipt; token changes get fresh callback jobs', async () => {
  const h = harness(true),
    config = { ...snapshot, opensAt: '2026-12-02T07:00:00.000Z' }
  h.setFail(true)
  await assert.rejects(() => h.push.scheduleMarketPushes(config, now))
  assert.equal(Object.keys((await h.state.readMarketNotifications()).sent).length, 0)
  h.setFail(false)
  await h.push.scheduleMarketPushes(config, now)
  const original = h.queued[0].headers['Upstash-Deduplication-Id']
  h.api.process.env.QSTASH_TOKEN = 'new-test-token'
  assert.equal(await h.push.marketPushStatus(config), 'pending')
  await h.push.scheduleMarketPushes(config, now)
  assert.notEqual(original, h.queued[4].headers['Upstash-Deduplication-Id'])
  assert.equal(h.sent.length, 1)
})

test('far-future plans relay below the free delay limit and local scheduling creates no external jobs', async () => {
  const local = harness()
  await local.push.scheduleMarketPushes({ ...snapshot, opensAt: '2027-01-01T07:00:00.000Z' }, now)
  assert.equal(local.sent.length + local.queued.length, 0)
  const h = harness(true),
    config = { ...snapshot, opensAt: '2027-01-01T07:00:00.000Z' }
  h.config(config)
  await h.push.scheduleMarketPushes(config, now)
  assert.ok(
    h.queued.every((q) => Number(q.headers['Upstash-Not-Before']) * 1000 - now <= 6 * 86400000),
  )
  const before = h.sent.length
  assert.equal(
    (await h.push.deliverMarketPush({ opensAt: config.opensAt, kind: 'opened' }, now)).relayed,
    true,
  )
  assert.equal(h.sent.length, before)
})

test('preview push is timed exactly 48 hours before launch, respects mute settings and deduplicates callbacks', async () => {
  const h = harness(true)
  const opensAt = '2026-12-03T07:00:00.000Z'
  const config = { ...snapshot, opensAt }
  h.config(config)
  await h.push.scheduleMarketPushes(config, now)
  const queued = h.queued.find((job) => job.body.kind === 'preview')
  const due = Date.parse(opensAt) - 48 * 3600000
  assert.equal(Number(queued.headers['Upstash-Not-Before']) * 1000, due)
  const job = { opensAt, kind: 'preview' }
  const before = h.sent.length
  assert.equal((await h.push.deliverMarketPush(job, due - 1)).relayed, true)
  assert.equal(h.sent.length, before)
  h.api.mutedEndpoints = async () => new Set(['test-endpoint'])
  await Promise.all([h.push.deliverMarketPush(job, due), h.push.deliverMarketPush(job, due)])
  assert.equal(h.sent.length, before + 1)
  assert.equal(h.sent.at(-1).subs.length, 0)
  assert.match(h.sent.at(-1).message.title, /smugkig på Bananbørsen/)
  assert.match(h.sent.at(-1).message.body, /Handel åbner/)
  assert.equal(h.sent.at(-1).message.url, '/marked')
  await h.push.deliverMarketPush(job, due + 60000)
  assert.equal(h.sent.length, before + 1)
})

test('preview is announced when a date is set within 48 hours, but never after opening or for superseded dates', async () => {
  const h = harness(true)
  const opensAt = new Date(now + 12 * 3600000).toISOString()
  h.config({ ...snapshot, opensAt })
  await h.push.scheduleMarketPushes({ ...snapshot, opensAt }, now)
  const queued = h.queued.find((job) => job.body.kind === 'preview')
  assert.equal(Number(queued.headers['Upstash-Not-Before']) * 1000, now)
  const job = { opensAt, kind: 'preview' }
  await h.push.deliverMarketPush(job, now)
  assert.match(h.sent.at(-1).message.title, /smugkig/)
  assert.equal((await h.push.deliverMarketPush(job, Date.parse(opensAt))).skipped, true)
  h.config({ ...snapshot, opensAt: new Date(now + 72 * 3600000).toISOString() })
  assert.equal((await h.push.deliverMarketPush(job, now)).skipped, true)
})
