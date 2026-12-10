import assert from 'node:assert/strict'
import test from 'node:test'
import { setup } from './helpers/economy-harness.mjs'
const NOW = Date.parse('2026-12-10T12:00:00Z')
const OPEN = Date.parse('2026-12-20T11:00:00Z')
const at = '2026-12-20T12:00'
const key = 'bananasplit:launch:v1'
function configHarness(remote = false) {
  const h = setup(remote, ['server/domains/casino/bananasplit-launch.ts'])
  let raw = ''
  if (remote) {
    h.api.redis = async (commands) =>
      commands.map(([cmd, k]) => {
        assert.equal(cmd, 'GET')
        assert.equal(k, key)
        return raw || null
      })
    h.api.redisEval = async (_s, _keys, [before, after]) => {
      if (before !== raw) return 0
      raw = after
      return 1
    }
  }
  return h
}
for (const remote of [false, true])
  test(`launch is closed by default, interprets Copenhagen time, and opens at the exact instant (${remote ? 'Redis' : 'local'})`, async () => {
    const { api: a } = configHarness(remote)
    assert.equal((await a.readBananasplitLaunch()).opensAt, null)
    await assert.rejects(a.requireBananasplitOpen(NOW), (e) => e.statusCode === 403)
    const saved = await a.saveBananasplitLaunch({ revision: 0, opensAt: at }, NOW)
    assert.equal(Date.parse(saved.opensAt), OPEN)
    await assert.rejects(a.requireBananasplitOpen(OPEN - 1), (e) => e.statusCode === 403)
    await a.requireBananasplitOpen(OPEN)
    await assert.rejects(
      a.saveBananasplitLaunch({ revision: 1, opensAt: null }, OPEN),
      (e) => e.statusCode === 409,
    )
  })
test('invalid dates, past dates and stale concurrent edits preserve the saved schedule', async () => {
  const { api: a } = configHarness()
  for (const opensAt of [
    undefined,
    'not-a-date',
    '2026-12-09T12:00',
    '2028-01-01T12:00',
    '2027-03-28T02:30',
  ])
    await assert.rejects(
      a.saveBananasplitLaunch({ revision: 0, opensAt }, NOW),
      (e) => e.statusCode === 400,
    )
  const result = await Promise.allSettled([
    a.saveBananasplitLaunch({ revision: 0, opensAt: at }, NOW),
    a.saveBananasplitLaunch({ revision: 0, opensAt: '2026-12-21T12:00' }, NOW),
  ])
  assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal((await a.readBananasplitLaunch()).revision, 1)
  await a.saveBananasplitLaunch({ revision: 1, opensAt: null }, NOW)
  assert.equal((await a.readBananasplitLaunch()).opensAt, null)
})
function pushHarness() {
  const h = setup(false, ['server/domains/casino/bananasplit-launch-push.ts'])
  const a = h.api,
    jobs = new Map(),
    queued = [],
    sent = []
  let launch = { revision: 1, opensAt: new Date(OPEN).toISOString() }
  a.process = { env: { VERCEL_ENV: 'production', QSTASH_TOKEN: 'test-only' } }
  a.redisEnabled = true
  a.redis = async (commands) =>
    commands.map(([cmd, k, id]) => {
      if (cmd === 'GET' && k === key) return JSON.stringify(launch)
      if (cmd === 'HGET') return jobs.get(id) ?? null
      if (cmd === 'HVALS') return [...jobs.values()]
      throw Error(`${cmd} ${k}`)
    })
  a.redisEval = async (_s, _keys, [id, before, after]) => {
    if ((jobs.get(id) ?? '') !== before) return 0
    jobs.set(id, after)
    return 1
  }
  a.listUsers = async () => [
    { name: 'Anna', devices: { a: { push: { endpoint: 'anna' } } } },
    { name: 'Muted', devices: { a: { push: { endpoint: 'muted' } } } },
  ]
  a.allSubs = async () => [{ endpoint: 'anon' }, { endpoint: 'anna' }, { endpoint: 'muted' }]
  a.mutedEndpoints = async () => new Set(['muted'])
  a.removeSub = async () => {}
  a.$fetch = async (url, options) => {
    queued.push({ url, options })
    return {}
  }
  a.sendPush = async (subs, message) => {
    sent.push({ endpoint: subs[0].endpoint, message })
    return []
  }
  return {
    ...h,
    jobs,
    queued,
    sent,
    change: (opensAt) => {
      launch = { revision: 2, opensAt }
    },
  }
}
test('one opening push is scheduled, relays long delays and delivers only at opening to opted-in devices', async () => {
  const h = pushHarness(),
    a = h.api
  await a.ensureBananasplitLaunchPush(NOW)
  await a.ensureBananasplitLaunchPush(NOW + 1)
  assert.equal(h.queued.length, 1)
  const job = JSON.parse([...h.jobs.values()][0])
  assert.equal(Date.parse(job.at), OPEN)
  assert.equal(job.bananasplitOpensAt, new Date(OPEN).toISOString())
  assert.equal(job.url, '/spil/bananasplit')
  assert.equal(job.title, 'Bananasplit er åbnet! 🍨')
  await a.deliverScheduledPush({ id: job.id }, NOW + 6 * 86400000)
  assert.equal(h.sent.length, 0)
  assert.equal(h.queued.length, 2)
  await a.deliverScheduledPush({ id: job.id }, OPEN)
  assert.deepEqual(h.sent.map((x) => x.endpoint).sort(), ['anna', 'anon'])
  await a.deliverScheduledPush({ id: job.id }, OPEN + 1000)
  assert.equal(h.sent.length, 2)
})
for (const replacement of [null, '2026-12-21T11:00:00.000Z'])
  test(`removing or moving release cancels the outdated push (${replacement})`, async () => {
    const h = pushHarness(),
      a = h.api
    await a.ensureBananasplitLaunchPush(NOW)
    const id = JSON.parse([...h.jobs.values()][0]).id
    h.change(replacement)
    await a.deliverScheduledPush({ id }, OPEN)
    assert.equal(h.sent.length, 0)
    assert.equal(JSON.parse(h.jobs.get(id)).status, 'cancelled')
  })
test('local and preview do not schedule pushes; no date means no job', async () => {
  const h = pushHarness(),
    a = h.api
  for (const env of ['', 'preview']) {
    a.process.env.VERCEL_ENV = env
    assert.equal(await a.ensureBananasplitLaunchPush(NOW), 'development')
  }
  a.process.env.VERCEL_ENV = 'production'
  h.change(null)
  assert.equal(await a.ensureBananasplitLaunchPush(NOW), 'unscheduled')
  assert.equal(h.queued.length, 0)
})
test('admin endpoints require admin before reading or saving launch settings', async () => {
  const h = configHarness(),
    a = h.api
  a.defineEventHandler = (f) => f
  a.requireAdmin = () => {
    throw Object.assign(Error('forbidden'), { statusCode: 403 })
  }
  a.readBody = () => {
    throw Error('must authenticate before body')
  }
  a.setHeader = () => {}
  for (const method of ['get', 'put']) {
    const route = h.load(`server/api/admin/bananasplit-launch.${method}.ts`).default
    await assert.rejects(route({}), (e) => e.statusCode === 403)
  }
})
test('both game endpoints reject play before opening without reading or mutating a wallet', async () => {
  const h = configHarness(),
    a = h.api
  a.defineEventHandler = (f) => f
  a.setHeader = () => {}
  a.useRuntimeConfig = () => ({ public: { banansplitEnabled: true } })
  a.economyUser = async () => ({ user: { name: 'Anna' } })
  a.readBody = () => {
    throw Error('must not read the wager before launch')
  }
  a.syncEconomy = () => {
    throw Error('must not read a private wallet before launch')
  }
  for (const method of ['get', 'post']) {
    const route = h.load(`server/api/games/banansplit.${method}.ts`).default
    await assert.rejects(route({}), (e) => e.statusCode === 403)
  }
  assert.equal(h.storage.size, 0)
})
