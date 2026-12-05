import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'
const NOW = Date.parse('2026-12-03T10:00:00Z'),
  OPEN = Date.parse('2026-12-20T03:00:00Z')
function harness() {
  const h = setup(false, ['server/domains/platform/shop-push.ts']),
    a = h.api
  const jobs = new Map(),
    queued = [],
    sent = []
  let config = a.defaultShopConfig()
  a.process = { env: { VERCEL_ENV: 'production', QSTASH_TOKEN: 'test-only' } }
  a.redisEnabled = true
  a.redis = async (commands) =>
    commands.map(([cmd, key, id]) => {
      if (cmd === 'GET' && key === 'shop:config:v1') return JSON.stringify(config)
      if (cmd === 'HGET') return jobs.get(id) ?? null
      if (cmd === 'HVALS') return [...jobs.values()]
      if (cmd === 'HSET') return 1
      throw Error(`${cmd} ${key}`)
    })
  a.redisEval = async (_script, _keys, [id, before, after]) => {
    if ((jobs.get(id) ?? '') !== before) return 0
    jobs.set(id, after)
    return 1
  }
  a.listUsers = async () => [
    { name: 'Anna', devices: { one: { push: { endpoint: 'anna' } } } },
    { name: 'Muted', devices: { one: { push: { endpoint: 'muted' } } } },
  ]
  a.allSubs = async () => [{ endpoint: 'anon' }, { endpoint: 'anna' }, { endpoint: 'muted' }]
  a.mutedEndpoints = async () => new Set(['muted'])
  a.removeSub = async () => {}
  a.$fetch = async (url, options) => {
    queued.push({ url, options })
    return {}
  }
  a.sendPush = async (subs, msg) => {
    sent.push({ endpoint: subs[0].endpoint, msg })
    return []
  }
  return {
    ...h,
    queued,
    sent,
    jobs,
    moveOpening: () => {
      config = { ...config, opensAt: '2026-12-21T03:00:00.000Z' }
    },
  }
}
test('opening push is scheduled exactly once, relays long delays and delivers only at 04:00 Copenhagen', async () => {
  const h = harness(),
    a = h.api
  assert.equal(await a.ensureShopLaunchPush(NOW), 'scheduled')
  await a.ensureShopLaunchPush(NOW + 1)
  assert.equal(h.queued.length, 1)
  assert.equal(h.jobs.size, 1)
  const job = JSON.parse([...h.jobs.values()][0])
  assert.equal(Date.parse(job.at), OPEN)
  assert.equal(job.title, 'Shoppen er åben 🎁')
  assert.ok(job.body.includes('15 %'))
  assert.equal(job.url, '/shop')
  assert.equal(h.sent.length, 0)
  await a.deliverScheduledPush({ id: job.id }, NOW + 6 * 86400000)
  assert.equal(h.sent.length, 0)
  assert.equal(h.queued.length, 2)
  await a.deliverScheduledPush({ id: job.id }, OPEN)
  assert.deepEqual(h.sent.map((s) => s.endpoint).sort(), ['anna', 'anon'])
  await a.deliverScheduledPush({ id: job.id }, OPEN + 1000)
  assert.equal(h.sent.length, 2)
})
test('changing shop opening cancels obsolete callbacks, and local/preview never schedule real pushes', async () => {
  const h = harness(),
    a = h.api
  await a.ensureShopLaunchPush(NOW)
  const id = JSON.parse([...h.jobs.values()][0]).id
  h.moveOpening()
  await a.deliverScheduledPush({ id }, OPEN)
  assert.equal(h.sent.length, 0)
  assert.equal(JSON.parse(h.jobs.get(id)).status, 'cancelled')
  a.process.env.VERCEL_ENV = 'preview'
  assert.equal(await a.ensureShopLaunchPush(NOW), 'development')
  a.process.env.VERCEL_ENV = ''
  assert.equal(await a.ensureShopLaunchPush(NOW), 'development')
  assert.equal(h.queued.length, 1)
})
