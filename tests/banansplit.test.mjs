import assert from 'node:assert/strict'
import test from 'node:test'
import { setup } from './helpers/economy-harness.mjs'

const now = new Date('2026-12-10T12:00:00Z')
const id = 'split-round-000001'
function fixture() {
  const h = setup(false, ['server/domains/casino/banansplit.ts'])
  const a = h.api,
    r = a.freshEconomy()
  r.balance = 5000
  r.casinoDaily = { day: a.gameDay(now), netLoss: 0 }
  const start = (bet = 30) =>
    a.playSplit(r, { action: 'start', id, previous: null, bet }, now, () => 0)
  const act = (action, bowl = 0, choice = 0) =>
    a.playSplit(r, { action, bowl, choice, id, revision: r.banansplit.revision }, now)
  return { ...h, a, r, start, act }
}
test('three independent bowls debit once and never expose future choices', () => {
  const { a, r, start } = fixture()
  start()
  start()
  assert.equal(r.balance, 4970)
  assert.equal(r.history.length, 1)
  assert.equal(r.banansplit.toppings.flat().length, 15)
  const publicGame = a.splitResponse(r, now)
  assert.equal(JSON.stringify(publicGame).includes('toppings'), false)
  publicGame.game.bowls[0].value = 9999
  assert.equal(r.banansplit.bowls[0].value, 10)
})
test('invalid starts and invalid choices leave the wallet and round unchanged', () => {
  const { a, r, start, act } = fixture()
  for (const bet of [0, -30, 31, 60, 90, 150, 300, NaN, '30']) {
    assert.throws(() => a.playSplit(r, { action: 'start', id, previous: null, bet }, now))
  }
  assert.throws(() => a.playSplit(r, null, now))
  start()
  const before = JSON.stringify(r)
  assert.throws(() => act('cashout'))
  for (const changes of [
    { bowl: -1 },
    { bowl: 3 },
    { choice: 2 },
    { revision: 1 },
    { action: 'cheat' },
  ]) {
    assert.throws(() =>
      a.playSplit(r, { action: 'choose', id, revision: 0, bowl: 0, choice: 0, ...changes }, now),
    )
  }
  assert.equal(JSON.stringify(r), before)
})
test('cashout pays once; a rotten topping loses only its own bowl', () => {
  const { a, r, start, act } = fixture()
  start()
  act('choose')
  assert.equal(r.balance, 4970)
  assert.equal(r.banansplit.bowls[0].value, 19)
  const cashout = { action: 'cashout', id, revision: 1, bowl: 0 }
  a.playSplit(r, cashout, now)
  a.playSplit(r, cashout, now)
  assert.equal(r.balance, 4989)
  act('choose', 1, 1)
  assert.equal(r.banansplit.bowls[1].status, 'lost')
  assert.equal(r.banansplit.bowls[2].status, 'active')
  assert.equal(a.casinoDailyLimit(r, now).netLoss, 1)
  assert.equal(a.casinoDailyLimit(r, now).reserved, 10)
  act('choose', 2, 1)
  assert.equal(r.banansplit.status, 'finished')
  assert.equal(r.balance, 5000 - 30 + 19)
})
test('five successes automatically cash out, with exact floored integer payouts', () => {
  const { r, start, act } = fixture()
  start(45)
  for (let b = 0; b < 3; b++) for (let i = 0; i < 5; i++) act('choose', b)
  assert.equal(r.banansplit.status, 'finished')
  assert.equal(r.banansplit.payout, 1113)
  assert.equal(r.balance, 5000 - 45 + 1113)
  assert.equal(r.history.length, 4)
  assert.throws(() => act('cashout'))
})
test('unsettled bowls reserve the shared casino budget and carry over the 04 reset', () => {
  const { a, r, start, act } = fixture()
  r.casinoDaily.netLoss = 270
  start()
  assert.equal(a.casinoDailyLimit(r, now).remaining, 0)
  assert.throws(() => a.checkCasinoWager(r, 1, now))
  act('choose', 0, 1)
  assert.equal(a.casinoDailyLimit(r, now).remaining, 0)
  const tomorrow = new Date('2026-12-11T04:00:00Z')
  assert.equal(a.casinoDailyLimit(r, tomorrow).remaining, 280)
  a.playSplit(r, { action: 'choose', id, revision: 1, bowl: 1, choice: 1 }, tomorrow)
  assert.equal(a.casinoDailyLimit(r, tomorrow).netLoss, 10)
  assert.equal(a.casinoDailyLimit(r, tomorrow).reserved, 10)
})
test('insufficient funds and exhausted shared budget reject the initial wager', () => {
  const { r, start } = fixture()
  r.balance = 29
  assert.throws(() => start())
  r.balance = 5000
  r.casinoDaily.netLoss = 271
  assert.throws(() => start())
  assert.equal(r.banansplit, undefined)
  assert.equal(r.balance, 5000)
})
test('hidden good choice can be on either side', () => {
  const { a, r } = fixture()
  a.playSplit(r, { action: 'start', id, previous: null, bet: 30 }, now, () => 1)
  a.playSplit(r, { action: 'choose', id, revision: 0, bowl: 0, choice: 1 }, now)
  assert.equal(r.banansplit.bowls[0].level, 1)
})
for (const redis of [false, true])
  test(`concurrent duplicate requests debit and settle only once (${redis ? 'Redis CAS' : 'local queue'})`, async () => {
    const { api: a } = setup(redis, ['server/domains/casino/banansplit.ts'])
    await a.mutateEconomy('Tester', (r) => {
      r.balance = 5000
      r.casinoDaily = { day: a.gameDay(now), netLoss: 0 }
    })
    const request = { action: 'start', id, previous: null, bet: 30 }
    await Promise.all(
      Array.from({ length: 5 }, () =>
        a.mutateEconomy('Tester', (r) => a.playSplit(r, request, now, () => 0)),
      ),
    )
    await a.mutateEconomy('Tester', (r) =>
      a.playSplit(r, { action: 'choose', id, revision: 0, bowl: 0, choice: 0 }, now),
    )
    const cashout = { action: 'cashout', id, revision: 1, bowl: 0 }
    await Promise.all(
      Array.from({ length: 5 }, () =>
        a.mutateEconomy('Tester', (r) => a.playSplit(r, cashout, now)),
      ),
    )
    const r = await a.readEconomy('Tester')
    assert.equal(r.balance, 4989)
    assert.equal(r.banansplit.revision, 2)
    assert.equal(r.banansplit.toppings[0].length, 5)
    assert.equal(r.history.filter((t) => t.id.startsWith('banansplit:')).length, 2)
  })
test('new rounds reject stale previous ids and decisions from an older round', () => {
  const { a, r, start, act } = fixture()
  start()
  for (let b = 0; b < 3; b++) act('choose', b, 1)
  assert.throws(() =>
    a.playSplit(r, { action: 'start', id: 'split-round-000002', previous: null, bet: 30 }, now),
  )
  a.playSplit(r, { action: 'start', id: 'split-round-000002', previous: id, bet: 30 }, now)
  assert.throws(() => act('cashout'))
  assert.equal(r.banansplit.sequence, 2)
})
test('every fixed stopping strategy has an expected return at most 95%, declining with risk', () => {
  const { a } = fixture()
  for (const unit of [5, 10, 15]) {
    let previous = 1
    for (let level = 1; level <= 5; level++) {
      const rtp = a.splitValue(unit, level) / (unit * 2 ** level)
      assert.ok(rtp <= 0.95)
      assert.ok(rtp <= previous)
      previous = rtp
    }
  }
})

test('casino feature gates cover both the new API and game page', () => {
  const { api: a } = setup(false, ['shared/utils/features.ts'])
  assert.equal(a.featureForPath('/api/games/banansplit'), 'casino')
  assert.equal(a.featureForPath('/spil/banansplit'), 'casino')
  assert.equal(a.featureForPath('/spil/bananasplit'), 'casino')
  assert.equal(
    a.featureState({ rules: { casino: { mode: 'paused', opensAt: null } } }, 'casino').open,
    false,
  )
})

for (const method of ['get', 'post'])
  test(`${method.toUpperCase()} authenticates before private reads or a body, respects the feature flag and never exposes the topping plan`, async () => {
    const h = fixture(),
      a = h.a
    let enabled = false,
      authenticated = false,
      bodies = 0
    const headers = {}
    a.defineEventHandler = (handler) => handler
    a.setHeader = (_event, key, value) => {
      headers[key] = value
    }
    a.useRuntimeConfig = () => ({ public: { banansplitEnabled: enabled } })
    a.economyUser = async () => {
      if (!authenticated) throw Object.assign(new Error('Unauthorized'), { statusCode: 401 })
      return { user: { name: 'Tester' } }
    }
    a.readBody = async () => {
      bodies++
      return {
        action: 'start',
        id,
        previous: null,
        bet: 30,
        user: 'Victim',
        balance: 999999,
        payout: 999999,
        toppings: [[0]],
      }
    }
    a.economyContext = async () => ({})
    a.settleEconomy = () => {}
    a.syncBadgesLater = async () => {}
    a.syncEconomy = async (name) => a.readEconomy(name)
    await a.mutateEconomy('Tester', (r) => {
      r.balance = 5000
      r.casinoDaily = { day: a.gameDay(new Date()), netLoss: 0 }
    })
    const route = h.load(`server/api/games/banansplit.${method}.ts`).default
    await assert.rejects(route({}), (e) => e.statusCode === 403)
    enabled = true
    await assert.rejects(route({}), (e) => e.statusCode === 401)
    assert.equal(bodies, 0)
    authenticated = true
    await h.storage.set('bananasplit:launch:v1', {
      revision: 1,
      opensAt: '2026-01-01T00:00:00.000Z',
    })
    const result = await route({})
    assert.equal(headers['Cache-Control'], 'private, no-store')
    assert.equal(JSON.stringify(result).includes('toppings'), false)
    assert.equal(result.balance, method === 'post' ? 4970 : 5000)
    assert.equal(await a.readEconomy('Victim'), undefined)
  })

test('roulette read model includes the unresolved Banansplit reservation', async () => {
  const { api: a } = setup(false, [
    'server/domains/casino/banansplit.ts',
    'server/domains/casino/roulette.ts',
  ])
  a.gameSecret = async () => 'isolated-test-secret'
  const at = new Date()
  await a.mutateEconomy('Tester', (r) => {
    r.balance = 5000
    r.casinoDaily = { day: a.gameDay(at), netLoss: 0 }
    a.playSplit(r, { action: 'start', id, previous: null, bet: 45 }, at, () => 0)
  })
  const view = await a.rouletteView('Tester')
  assert.equal(view.me.limit.reserved, 45)
  assert.equal(view.me.limit.remaining, 255)
})

test('new stakes divide into whole bananas and pay the correct floored first topping', () => {
  for (const [bet, unit, payout] of [
    [15, 5, 9],
    [30, 10, 19],
    [45, 15, 28],
  ]) {
    const { r, start, act } = fixture()
    start(bet)
    assert.equal(r.banansplit.unit, unit)
    assert.equal(r.balance, 5000 - bet)
    act('choose')
    act('cashout')
    assert.equal(r.balance, 5000 - bet + payout)
  }
})

test('eat all settles eligible bowls once, leaving untouched bowls playable', () => {
  const { a, r, start, act } = fixture()
  start()
  const initial = JSON.stringify(r)
  assert.throws(() => act('cashout-all'))
  assert.equal(JSON.stringify(r), initial)
  act('choose', 0)
  act('choose', 1)
  const request = { action: 'cashout-all', id, revision: r.banansplit.revision }
  a.playSplit(r, request, now)
  assert.equal(r.balance, 4970 + 38)
  assert.equal(r.banansplit.payout, 38)
  assert.deepEqual(Array.from(r.banansplit.lastAction.bowls), [0, 1])
  assert.equal(r.banansplit.bowls[2].status, 'active')
  const once = JSON.stringify(r)
  a.playSplit(r, request, now)
  assert.equal(JSON.stringify(r), once)
  act('choose', 2)
  act('cashout-all')
  assert.equal(r.banansplit.status, 'finished')
  assert.equal(r.banansplit.payout, 57)
})

for (const remote of [false, true])
  test(
    'concurrent eat-all pays once and records one finished round (' +
      (remote ? 'Redis' : 'local') +
      ')',
    async () => {
      const { api: a } = setup(remote, ['server/domains/casino/banansplit.ts'])
      await a.mutateEconomy('Tester', (r) => {
        r.balance = 5000
        a.playSplit(r, { action: 'start', id, previous: null, bet: 30 }, now, () => 0)
        for (let bowl = 0; bowl < 3; bowl++)
          a.playSplit(
            r,
            { action: 'choose', id, revision: r.banansplit.revision, bowl, choice: 0 },
            now,
          )
      })
      const request = { action: 'cashout-all', id, revision: 3 }
      await Promise.all(
        Array.from({ length: 5 }, () =>
          a.mutateEconomy('Tester', (r) => a.playSplit(r, request, now)),
        ),
      )
      const r = await a.readEconomy('Tester')
      assert.equal(r.balance, 5027)
      assert.equal(r.banansplit.status, 'finished')
      assert.equal(r.banansplit.revision, 4)
      assert.equal(r.bananasplitStats.rounds, 1)
      assert.equal(r.bananasplitStats.carefulRounds, 1)
      assert.equal(r.history.filter((t) => t.id.includes(':bowl:')).length, 3)
    },
  )
