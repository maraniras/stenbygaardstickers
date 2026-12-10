import assert from 'node:assert/strict'
import test from 'node:test'
import { setup } from './helpers/economy-harness.mjs'
const now = new Date('2026-12-10T12:00:00Z')
const ctx = { stickers: [], ratings: {}, comments: {} }
function fixture(remote = false) {
  const h = setup(remote, [
    'server/domains/casino/banansplit.ts',
    'shared/utils/profile-badge-categories.ts',
  ])
  const a = h.api,
    r = a.freshEconomy()
  r.balance = 10000
  r.peakBalance = 10000
  a.settleEconomy(r, 'Tester', ctx, now)
  let round = 0
  const start = () =>
    a.playSplit(
      r,
      {
        action: 'start',
        id: `badge-round-${String(++round).padStart(8, '0')}`,
        previous: r.banansplit?.id ?? null,
        bet: 45,
      },
      now,
      () => 0,
    )
  const act = (action, bowl = 0, choice = 0) =>
    a.playSplit(
      r,
      { action, bowl, choice, id: r.banansplit.id, revision: r.banansplit.revision },
      now,
    )
  const badges = () =>
    a
      .badgesFor('Tester', [], {}, { now, economy: { tester: a.publicEconomy(r) } })
      .filter((b) => b.id.startsWith('bananasplit-'))
  return { ...h, a, r, start, act, badges }
}
test('all six badges are visible while missing and belong to casino', () => {
  const { a, badges } = fixture()
  const all = badges()
  assert.equal(all.length, 6)
  assert.ok(all.every((b) => !b.earned && a.badgeCategory(b.id) === 'casino'))
  assert.equal(all.find((b) => b.id === 'bananasplit-profit').progress.target, 250)
})
test('maximum bowl earns the cherry immediately; round and net-profit wait for the other bowls', () => {
  const { a, r, start, act, badges } = fixture()
  start()
  for (let i = 0; i < 5; i++) act('choose')
  a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(r.bananasplitStats.maximumBowls, 1)
  assert.equal(r.bananasplitStats.rounds, 0)
  assert.equal(badges().find((b) => b.id === 'bananasplit-cherry').earned, true)
  assert.equal(badges().find((b) => b.id === 'bananasplit-profit').earned, false)
  act('choose', 1, 1)
  act('choose', 2, 1)
  a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(r.bananasplitStats.biggestNet, 326)
  assert.equal(r.bananasplitStats.rounds, 1)
  assert.equal(badges().find((b) => b.id === 'bananasplit-profit').earned, true)
  const balance = r.balance
  for (let i = 0; i < 5; i++) a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(r.balance, balance)
  assert.equal(r.bananasplitStats.maximumBowls, 1)
  assert.equal(r.bananasplitStats.rounds, 1)
})
test('perfect requires all three maximum bowls in one round and retains a single reward', () => {
  const { a, r, start, act, badges } = fixture()
  start()
  for (let b = 0; b < 3; b++) for (let i = 0; i < 5; i++) act('choose', b)
  a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(r.bananasplitStats.perfectRounds, 1)
  assert.equal(r.bananasplitStats.maximumBowls, 3)
  assert.equal(r.bananasplitStats.biggestNet, 1068)
  const perfect = badges().find((b) => b.id === 'bananasplit-perfect')
  assert.equal(perfect.earned, true)
  assert.equal(perfect.points, 6)
  assert.equal(r.history.filter((t) => t.id === 'badge:bananasplit-perfect').length, 1)
  const reward = r.history.find((t) => t.id === 'badge:bananasplit-perfect')
  assert.equal(reward.amount, 250)
  start()
  for (let b = 0; b < 3; b++) for (let i = 0; i < 5; i++) act('choose', b)
  a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(r.bananasplitStats.perfectRounds, 2)
  assert.equal(r.history.filter((t) => t.id === 'badge:bananasplit-perfect').length, 1)
})
test('sour requires losses on the first topping; a later loss does not qualify', () => {
  const { a, r, start, act, badges } = fixture()
  start()
  act('choose')
  act('choose', 0, 1)
  act('choose', 1, 1)
  act('choose', 2, 1)
  a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(badges().find((b) => b.id === 'bananasplit-sour').earned, false)
  start()
  for (let b = 0; b < 3; b++) act('choose', b, 1)
  a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(r.bananasplitStats.sourRounds, 1)
  assert.equal(badges().find((b) => b.id === 'bananasplit-sour').earned, true)
})
test('careful requires cashing every bowl at level one; two toppings do not qualify', () => {
  const { a, r, start, act, badges } = fixture()
  start()
  for (let b = 0; b < 3; b++) {
    act('choose', b)
    if (b === 0) act('choose', b)
    act('cashout', b)
  }
  a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(badges().find((b) => b.id === 'bananasplit-careful').earned, false)
  start()
  for (let b = 0; b < 3; b++) {
    act('choose', b)
    act('cashout', b)
  }
  a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(r.bananasplitStats.carefulRounds, 1)
  assert.equal(badges().find((b) => b.id === 'bananasplit-careful').earned, true)
})
test('the 250 net threshold excludes stake and all badge bonuses, including payouts mid-round', () => {
  const { a, r, start, act, badges } = fixture()
  start()
  for (let i = 0; i < 4; i++) act('choose')
  act('cashout')
  act('choose', 1, 1)
  act('choose', 2, 1)
  a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(r.banansplit.payout, 195)
  assert.equal(r.bananasplitStats.biggestNet, 150)
  assert.equal(badges().find((b) => b.id === 'bananasplit-profit').earned, false)
  r.bananasplitStats.biggestNet = 249
  assert.equal(badges().find((b) => b.id === 'bananasplit-profit').earned, false)
  r.bananasplitStats.biggestNet = 250
  assert.equal(badges().find((b) => b.id === 'bananasplit-profit').earned, true)
})
test('tier points are cumulative and each banana reward is paid once, including skipped levels', () => {
  const { a, r } = fixture()
  r.bananasplitStats = a.emptySplitStats()
  let expected = 0
  for (const [i, count] of [1, 10, 50, 100, 250].entries()) {
    r.bananasplitStats.rounds = count
    a.settleEconomy(r, 'Tester', ctx, now)
    const b = a
      .badgesFor('Tester', [], {}, { now, economy: { tester: a.publicEconomy(r) } })
      .find((b) => b.id === 'bananasplit-rounds')
    assert.equal(b.points, [1, 2, 4, 7, 10][i])
    assert.equal(b.level, i + 1)
    expected += [10, 20, 40, 75, 150][i]
    const payouts = r.history.filter((t) => t.id.startsWith('badge:bananasplit-rounds:'))
    assert.equal(
      payouts.reduce((sum, t) => sum + t.amount, 0),
      expected,
    )
    const before = r.balance
    a.settleEconomy(r, 'Tester', ctx, now)
    assert.equal(r.balance, before)
  }
})
for (const remote of [false, true])
  test(`concurrent final decisions and reload preserve one round and one payout (${remote ? 'Redis' : 'local'})`, async () => {
    const { a, r, start, act } = fixture(remote)
    start()
    act('choose', 0, 1)
    act('choose', 1, 1)
    await a.mutateEconomy('Tester', (record) => Object.assign(record, r))
    const request = {
      action: 'choose',
      id: r.banansplit.id,
      revision: r.banansplit.revision,
      bowl: 2,
      choice: 1,
    }
    await Promise.all(
      Array.from({ length: 5 }, () =>
        a.mutateEconomy('Tester', (record) => {
          a.playSplit(record, request, now)
          a.settleEconomy(record, 'Tester', ctx, now)
        }),
      ),
    )
    const saved = await a.readEconomy('Tester')
    assert.equal(saved.bananasplitStats.rounds, 1)
    assert.equal(saved.bananasplitStats.sourRounds, 1)
    assert.equal(saved.history.filter((t) => t.id === 'badge:bananasplit-sour').length, 1)
    assert.equal(JSON.stringify(a.publicEconomy(saved)).includes('toppings'), false)
    assert.equal(a.splitPublic(saved).statsRecorded, undefined)
  })
test('a saved finished round migrates once; no earlier deleted rounds are guessed', () => {
  const { a, r, start, act } = fixture()
  start()
  for (let b = 0; b < 3; b++) act('choose', b, 1)
  delete r.bananasplitStats
  delete r.banansplit.statsRecorded
  delete r.banansplit.statsMaximums
  a.syncSplitAchievements(r)
  a.syncSplitAchievements(r)
  assert.equal(r.bananasplitStats.rounds, 1)
  assert.equal(r.bananasplitStats.sourRounds, 1)
})

test('lifetime financial totals include only completed rounds, exclude badges and survive reload', () => {
  const { a, r, start, act } = fixture()
  start()
  act('choose')
  act('cashout')
  assert.equal(r.bananasplitStats.financialRounds, 0)
  act('choose', 1, 1)
  act('choose', 2, 1)
  assert.equal(r.bananasplitStats.net, -17)
  assert.equal(r.bananasplitStats.totalStaked, 45)
  assert.equal(r.bananasplitStats.totalPaid, 28)
  start()
  for (let b = 0; b < 3; b++) {
    act('choose', b)
    act('cashout', b)
  }
  a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(r.bananasplitStats.financialRounds, 2)
  assert.equal(r.bananasplitStats.profitableRounds, 1)
  assert.equal(r.bananasplitStats.net, 22)
  assert.equal(r.bananasplitStats.totalStaked, 90)
  assert.equal(r.bananasplitStats.totalPaid, 112)
  const before = JSON.stringify(r.bananasplitStats)
  a.settleEconomy(r, 'Tester', ctx, now)
  assert.equal(JSON.stringify(r.bananasplitStats), before)
  assert.equal(a.publicEconomy(r).bananasplit.net, 22)
  assert.equal(a.splitPublic(r).statsFinancialRecorded, undefined)
})
test('older achievement-only stats migrate only the latest preserved round, without inventing missing money', () => {
  const { a, r, start, act } = fixture()
  start()
  for (let b = 0; b < 3; b++) act('choose', b, 1)
  r.bananasplitStats.rounds = 5
  for (const field of ['financialRounds', 'profitableRounds', 'totalStaked', 'totalPaid', 'net'])
    delete r.bananasplitStats[field]
  delete r.banansplit.statsFinancialRecorded
  a.syncSplitAchievements(r)
  a.syncSplitAchievements(r)
  assert.equal(r.bananasplitStats.rounds, 5)
  assert.equal(r.bananasplitStats.financialRounds, 1)
  assert.equal(r.bananasplitStats.net, -45)
})
