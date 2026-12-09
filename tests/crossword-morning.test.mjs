import assert from 'node:assert/strict'
import test from 'node:test'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

const morning = '2026-12-09T05:00:00Z'
async function setup({ env = 'production', token = 'fixture', remote = true } = {}) {
  const h = crosswordSetup(remote)
  const a = h.api,
    pushes = [],
    jobs = []
  let time = morning,
    fail = false,
    lookup
  a.process = { env: { VERCEL_ENV: env, QSTASH_TOKEN: token } }
  a.Date = class extends Date {
    constructor(...args) {
      super(...(args.length ? args : [time]))
    }
    static now() {
      return Date.parse(time)
    }
  }
  a.$fetch = async (url, options) => {
    jobs.push({ url, ...options })
    return { scheduleId: 'fixture' }
  }
  a.listUsers = async () => {
    lookup?.()
    return [...h.users.values()].map((u) => structuredClone(u))
  }
  a.findUser = async (name) => {
    const key = name.toLocaleLowerCase('da')
    const user = h.users.get(key)
    return user ? { key, user: structuredClone(user) } : undefined
  }
  a.sendPush = async (subs, message) => {
    if (fail) throw Error('Transport down')
    pushes.push({ subs, message })
    return []
  }
  h.load('server/domains/crosswords/crossword-morning.ts')
  h.load('server/utils/badge-push.ts')
  for (const name of ['Anna', 'Mathias', 'Nicole', 'Emil', 'Norsk', 'Morten'])
    h.users.set(name.toLowerCase(), {
      name,
      createdAt: '2026-11-01T10:00:00Z',
      devices: {
        device: {
          push: { endpoint: 'https://push.example/' + name, keys: { auth: 'x', p256dh: 'x' } },
        },
      },
    })
  h.users.get('norsk').notify = { crossword: false }
  h.users.get('morten').deactivatedAt = '2026-12-01T10:00:00Z'
  const solution = Object.entries(a.crosswordSolution('3'))
  const letters = (n) => Object.fromEntries(solution.slice(0, n))
  await a.mutateCrossword((state) => {
    state.opensAt = '2026-12-07T14:00:00Z'
    state.progress = {
      'u:anna': { letters: letters(30), startedAt: '2026-12-07T15:00:00Z' },
      'u:mathias': { letters: letters(30), startedAt: '2026-12-07T16:00:00Z' },
      'u:nicole': { letters: letters(5), startedAt: '2026-12-07T17:00:00Z' },
      'u:norsk': { letters: letters(10) },
      'u:morten': { letters: Object.fromEntries(solution) },
    }
  }, '3')
  return {
    ...h,
    pushes,
    jobs,
    setTime: (v) => {
      time = v
    },
    setFail: (v) => {
      fail = v
    },
    onLookup: (fn) => {
      lookup = fn
    },
  }
}

test('06:00 sends only started active participants, with tied leaders, exact copy and fixed daily checks', async () => {
  const h = await setup(),
    a = h.api
  await a.deliverCrosswordMorning(new Date(morning))
  assert.equal(h.pushes.length, 3)
  const forName = (name) => h.pushes.find((p) => p.subs[0].endpoint.endsWith('/' + name)).message
  assert.equal(forName('Anna').title, 'Du er i front! 🧩')
  assert.equal(forName('Mathias').title, 'Du er i front! 🧩')
  assert.equal(forName('Nicole').title, 'Du halter bagefter! 🧩')
  assert.equal(
    forName('Anna').body,
    'Dine gemte bogstaver i På Tværs #3 er blevet tjekket. Se, hvad der er rigtigt',
  )
  assert.equal(forName('Anna').url, '/spil/krydsord?id=3')
  const state = await a.readCrossword('3')
  assert.equal(state.progress['u:anna'].checkedDay, '2026-12-09')
  assert.equal(Object.keys(state.progress['u:anna'].correctLetters).length, 30)
  await Promise.all([
    a.deliverCrosswordMorning(new Date(morning)),
    a.deliverCrosswordMorning(new Date(morning)),
  ])
  assert.equal(h.pushes.length, 3, 'same day and concurrent callbacks do not re-send')
  h.setTime('2026-12-10T05:00:00Z')
  await a.deliverCrosswordMorning(new Date('2026-12-10T05:00:00Z'))
  assert.equal(h.pushes.length, 6, 'new day allows another status')
})

test('no messages before help, outside 06, after a winner, for completed players or outside production', async () => {
  for (const args of [
    { env: 'preview' },
    { env: 'development' },
    { token: '' },
    { remote: false },
  ]) {
    const h = await setup(args)
    await h.api.deliverCrosswordMorning(new Date(morning))
    await h.api.scheduleCrosswordMorning()
    assert.equal(h.pushes.length, 0)
    assert.equal(h.jobs.length, 0)
  }
  const h = await setup(),
    a = h.api
  await a.deliverCrosswordMorning(new Date('2026-12-09T04:59:59Z'))
  await a.deliverCrosswordMorning(new Date('2026-12-09T06:00:00Z'))
  await a.deliverCrosswordMorning(new Date('2026-12-08T05:00:00Z'))
  assert.equal(h.pushes.length, 0)
  await a.mutateCrossword((s) => {
    s.finished['u:nicole'] = { name: 'Nicole', at: morning }
  }, '3')
  await a.deliverCrosswordMorning(new Date(morning))
  assert.equal(h.pushes.length, 2)
  await a.mutateCrossword((s) => {
    s.winner = { name: 'Anna', at: morning }
  }, '3')
  h.setTime('2026-12-10T05:00:00Z')
  await a.deliverCrosswordMorning(new Date('2026-12-10T05:00:00Z'))
  assert.equal(h.pushes.length, 2)
})

test('transport retry retains one durable message; winner or expired morning cancels pending delivery', async () => {
  const h = await setup(),
    a = h.api
  h.setFail(true)
  await a.deliverCrosswordMorning(new Date(morning))
  assert.equal(h.pushes.length, 0)
  assert.equal(Object.keys(h.users.get('anna').pendingNotifications).length, 1)
  h.setTime('2026-12-09T05:10:00Z')
  h.setFail(false)
  await a.deliverQueuedUserNotifications('anna')
  assert.equal(h.pushes.length, 1)
  await a.mutateCrossword((s) => {
    s.winner = { name: 'Anna', at: morning }
  }, '3')
  await a.deliverQueuedUserNotifications('mathias')
  assert.equal(h.pushes.length, 1, 'a newly recorded winner cancels an already queued reminder')
  assert.equal(Object.keys(h.users.get('mathias').pendingNotifications).length, 0)
  h.setTime('2026-12-09T06:00:00Z')
  await a.deliverQueuedUserNotifications('nicole')
  assert.equal(h.pushes.length, 1)
})

test('a winner arriving during lookup cancels the morning and schedule follows Copenhagen DST', async () => {
  const h = await setup(),
    a = h.api
  h.onLookup(() => {
    const state = JSON.parse(h.hashes.get('crossword-games').get('3'))
    state.winner = { name: 'Anna', at: morning }
    h.hashes.get('crossword-games').set('3', JSON.stringify(state))
  })
  await a.deliverCrosswordMorning(new Date(morning))
  assert.equal(h.pushes.length, 0)
  assert.equal(await a.scheduleCrosswordMorning(), 'scheduled')
  assert.equal(h.jobs[0].headers['Upstash-Cron'], 'CRON_TZ=Europe/Copenhagen 0 6 * * *')
  assert.equal(
    a.crosswordMorningAuthorized(h.jobs[0].headers['Upstash-Forward-Authorization']),
    true,
  )
  assert.equal(a.crosswordMorningAuthorized('Bearer wrong'), false)
  await a.scheduleCrosswordMorning()
  assert.equal(h.jobs.length, 1)
  const summer = await setup()
  summer.setTime('2027-07-01T04:00:00Z')
  await summer.api.deliverCrosswordMorning(new Date('2027-07-01T04:00:00Z'))
  assert.equal(summer.pushes.length, 3, '06:00 in summer is 04:00 UTC')
})

test('first simultaneous callbacks still deliver once and the cron route rejects unauthorized callers', async () => {
  const h = await setup(),
    a = h.api
  await Promise.all([
    a.deliverCrosswordMorning(new Date(morning)),
    a.deliverCrosswordMorning(new Date(morning)),
  ])
  assert.equal(h.pushes.length, 3)
  const routeTest = await setup(),
    r = routeTest.api
  r.defineEventHandler = (handler) => handler
  r.setHeader = () => {}
  r.getHeader = (event) => event.authorization
  const handler = routeTest.load('server/api/cron/crossword-morning.post.ts').default
  await assert.rejects(handler({ authorization: 'Bearer invalid' }), { statusCode: 401 })
  assert.equal(routeTest.pushes.length, 0)
  await r.scheduleCrosswordMorning()
  await handler({ authorization: routeTest.jobs[0].headers['Upstash-Forward-Authorization'] })
  assert.equal(routeTest.pushes.length, 3)
})
