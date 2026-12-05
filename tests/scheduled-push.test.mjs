import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'

const now = Date.parse('2026-12-03T10:00:00Z')
const due = Date.parse('2026-12-04T11:00:00Z')
const input = {
  title: 'Hej',
  body: 'En testbesked',
  url: '/marked',
  at: '2026-12-04T12:00',
  recipients: null,
}
function harness(production = true) {
  const h = setup(false, ['server/domains/platform/scheduled-push.ts'])
  const a = h.api,
    rows = new Map(),
    queued = [],
    sent = [],
    muted = new Set()
  a.process = { env: production ? { VERCEL_ENV: 'production', QSTASH_TOKEN: 'test-secret' } : {} }
  a.redisEnabled = production
  a.redis = async (commands) =>
    commands.map(([cmd, key, field]) => {
      if (cmd === 'HGET') return rows.get(field) ?? null
      if (cmd === 'HVALS') return [...rows.values()]
      if (cmd === 'HSET') return 1 // observability only
      throw Error(`${cmd} ${key}`)
    })
  a.redisEval = async (_script, _keys, [id, before, after]) => {
    if ((rows.get(id) ?? '') !== before) return 0
    rows.set(id, after)
    return 1
  }
  const user = (name, endpoint, deactivatedAt) => ({
    name,
    deactivatedAt,
    devices: { a: { push: { endpoint } } },
  })
  let users = [
    user('Anna', 'anna'),
    user('Emil', 'emil'),
    user('Inaktiv', 'inactive', '2026-12-01'),
  ]
  a.listUsers = async () => users
  a.allSubs = async () => [
    { endpoint: 'anna' },
    { endpoint: 'anonymous' },
    { endpoint: 'inactive' },
  ]
  a.mutedEndpoints = async (type) => {
    assert.equal(type, 'messages')
    return new Set([...muted, 'inactive'])
  }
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
    a,
    rows,
    queued,
    sent,
    muted,
    setUsers: (u) => {
      users = u
    },
  }
}
test('creation defaults to explicit all, converts Danish wall time, queues and authenticates callbacks', async () => {
  const h = harness()
  const j = await h.a.createScheduledPush(input, now)
  assert.equal(j.at, new Date(due).toISOString())
  assert.equal(j.status, 'scheduled')
  assert.equal(h.queued.length, 1)
  assert.equal(h.queued[0].options.headers['Upstash-Not-Before'], String(due / 1000))
  assert.equal(h.a.scheduledPushAuthorized('Bearer bad'), false)
  assert.equal(
    h.a.scheduledPushAuthorized(h.queued[0].options.headers['Upstash-Forward-Authorization']),
    true,
  )
  await h.a.deliverScheduledPush({ id: j.id }, due)
  assert.deepEqual(h.sent.map((s) => s.endpoint).sort(), ['anna', 'anonymous', 'emil'])
  assert.equal(h.sent[0].message.url, '/marked')
  assert.equal((await h.a.listScheduledPushes())[0].status, 'sent')
  await h.a.deliverScheduledPush({ id: j.id }, due)
  assert.equal(h.sent.length, 3)
})
test('selected recipients are deduplicated and preferences/deactivation checked at delivery', async () => {
  const h = harness()
  const j = await h.a.createScheduledPush({ ...input, recipients: ['anna', 'Anna', 'Emil'] }, now)
  assert.equal(j.recipients.length, 2)
  h.muted.add('emil')
  await h.a.deliverScheduledPush({ id: j.id }, due)
  assert.deepEqual(
    h.sent.map((s) => s.endpoint),
    ['anna'],
  )
  const j2 = await h.a.createScheduledPush({ ...input, recipients: ['Anna'] }, now)
  h.setUsers([
    { name: 'Anna', deactivatedAt: '2026-12-04', devices: { a: { push: { endpoint: 'anna' } } } },
  ])
  await h.a.deliverScheduledPush({ id: j2.id }, due)
  assert.equal(h.sent.length, 1)
})
test('cancelled jobs never send; long delays relay without sending early', async () => {
  const h = harness()
  const j = await h.a.createScheduledPush({ ...input, at: '2027-01-10T12:00' }, now)
  assert.ok(
    Number(h.queued[0].options.headers['Upstash-Not-Before']) <= (now + 6 * 86400000) / 1000,
  )
  await h.a.deliverScheduledPush({ id: j.id }, now + 6 * 86400000)
  assert.equal(h.queued.length, 2)
  assert.equal(h.sent.length, 0)
  await h.a.changeScheduledPush(j.id, 'cancel', now)
  await h.a.deliverScheduledPush({ id: j.id }, Date.parse(j.at))
  assert.equal(h.sent.length, 0)
})
test('partial delivery retries skip acknowledged endpoints', async () => {
  const h = harness()
  const j = await h.a.createScheduledPush({ ...input, recipients: ['Anna', 'Emil'] }, now)
  let failing = true
  h.a.sendPush = async (subs) => {
    if (subs[0].endpoint === 'emil' && failing) throw Error('temporary')
    h.sent.push(subs[0].endpoint)
    return []
  }
  await assert.rejects(h.a.deliverScheduledPush({ id: j.id }, due))
  assert.deepEqual(h.sent, ['anna'])
  failing = false
  await h.a.deliverScheduledPush({ id: j.id }, due + 60000)
  assert.deepEqual(h.sent, ['anna', 'emil'])
})
test('validation rejects invalid dates, destinations, empty and inactive recipient selections', async () => {
  const h = harness()
  for (const patch of [
    { title: '' },
    { url: '//evil.example' },
    { url: '/\\evil' },
    { at: '2026-12-03T11:00' },
    { at: '2027-03-28T02:30' },
    { recipients: [] },
    { recipients: ['Inaktiv'] },
    { recipients: ['Unknown'] },
  ])
    await assert.rejects(
      h.a.createScheduledPush({ ...input, ...patch }, now),
      (e) => e.statusCode === 400,
    )
  assert.equal(h.rows.size, 0)
  assert.equal(h.queued.length, 0)
})
test('local and preview creation cannot send real notifications', async () => {
  const h = harness(false)
  const j = await h.a.createScheduledPush(input, now)
  assert.equal(j.status, 'development')
  await h.a.deliverScheduledPush({ id: j.id }, due)
  assert.equal(h.queued.length, 0)
  assert.equal(h.sent.length, 0)
  h.a.process.env.VERCEL_ENV = 'preview'
  h.a.redisEnabled = true
  const preview = await h.a.createScheduledPush(input, now)
  assert.equal(preview.status, 'development')
  assert.equal(h.queued.length, 0)
})

test('all admin endpoints reject unauthenticated requests before reading data or body', async () => {
  for (const method of ['get', 'post', 'patch']) {
    const h = harness()
    h.a.defineEventHandler = (handler) => handler
    h.a.requireAdmin = () => {
      throw Object.assign(Error('Unauthorized'), { statusCode: 401 })
    }
    h.a.readBody = () => {
      throw Error('Body must not be read')
    }
    const route = h.load(`server/api/admin/scheduled-push.${method}.ts`).default
    await assert.rejects(route({}), (e) => e.statusCode === 401)
    assert.equal(h.queued.length, 0)
  }
})

test('concurrent callbacks cannot both send and an in-flight job cannot be cancelled', async () => {
  const h = harness()
  const j = await h.a.createScheduledPush({ ...input, recipients: ['Anna'] }, now)
  let release, entered
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const started = new Promise((resolve) => {
    entered = resolve
  })
  h.a.sendPush = async () => {
    entered()
    await gate
    h.sent.push('anna')
    return []
  }
  const first = h.a.deliverScheduledPush({ id: j.id }, due)
  await started
  await assert.rejects(h.a.deliverScheduledPush({ id: j.id }, due), (e) => e.statusCode === 503)
  await assert.rejects(h.a.changeScheduledPush(j.id, 'cancel', due), (e) => e.statusCode === 409)
  release()
  await first
  assert.deepEqual(h.sent, ['anna'])
})
