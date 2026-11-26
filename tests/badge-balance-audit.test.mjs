import test from 'node:test'
import assert from 'node:assert/strict'
import { audit, markdownReport } from '../scripts/audit-badge-balance.mjs'
import { PLANNED_BADGES, proposalFor } from '../scripts/badge-balance-policy.mjs'
import { setup } from './helpers/economy-harness.mjs'

test('offline comparison distinguishes cumulative old points from proposed tier totals and protects earned points', async () => {
  const a = setup().api
  const wallet = {
    balance: 1000,
    peakBalance: 0,
    stats: { ...a.emptyDailyStats(), cityFirstWins: 1 },
    milestones: {},
    jack: { ...a.emptyJackStats(), rounds: 500 },
  }
  const snapshot = {
    source: 'fixture',
    fetchedAt: '2026-11-26T09:30:00.000Z',
    version: { id: 'fixture' },
    users: [{ name: 'Anna' }, { name: 'Inactive', inactive: true }],
    stickers: [],
    ratings: {},
    'comment-stats': {},
    'economy/public': { anna: wallet },
  }
  const original = JSON.stringify(snapshot)
  const report = await audit(snapshot)
  const person = report.people.find((p) => p.name === 'Anna')
  // Rounds: old 1+2+3+4+5=15, new total 10. First-try city badge: old 1, new 2.
  assert.equal(person.currentPoints, 16)
  assert.equal(person.proposedPoints, 12)
  assert.equal(person.transitionBonus, 5)
  assert.equal(person.protectedPoints, 17)
  assert.equal(person.currentLevel, 2)
  assert.equal(person.protectedLevel, 2)
  assert.equal(person.immediateBananaChange, 0)
  assert.equal(person.balance, 1000)
  assert.equal(JSON.stringify(snapshot), original)
  assert.equal(report.people.at(-1).inactive, true)
  const text = markdownReport(report)
  assert.ok(text.includes('IKKE saldi'))
  assert.ok(text.includes('Lærepenge'))
  assert.ok(!text.includes('undefined'))
  assert.ok(!text.includes('NaN'))
})

test('planned badges retain the agreed thresholds and cumulative point values', () => {
  const profit = PLANNED_BADGES.find((b) => b.id === 'market-profit-tiers')
  assert.deepEqual(profit.points, [3, 4, 6, 8, 10])
  assert.deepEqual(profit.bananas, [100, 150, 250, 400, 750])
  const magnate = PLANNED_BADGES.find((b) => b.id === 'market-magnate')
  assert.deepEqual(
    magnate.requirements.map((s) => Number(s.split(' ')[0])),
    [500, 1000, 5000, 10000, 25000],
  )
  assert.ok(
    PLANNED_BADGES.find((b) => b.id === 'market-concentration').requirements[0].includes(
      'mindst 3 firmaer',
    ),
  )
  for (const b of PLANNED_BADGES) {
    assert.equal(b.names.length, b.points.length)
    assert.equal(b.names.length, b.bananas.length)
    assert.equal(b.names.length, b.requirements.length)
    assert.ok(
      b.points.every((p, i) => Number.isInteger(p) && p >= 0 && (!i || p >= b.points[i - 1])),
    )
    assert.ok(b.bananas.every((n) => Number.isSafeInteger(n) && n >= 0))
  }
  assert.deepEqual(
    proposalFor(
      { id: 'unmodified', kind: 'tier', steps: [{ points: 1 }, { points: 2 }, { points: 3 }] },
      [10, 20, 30],
    ),
    { points: [1, 3, 6], bananas: [10, 20, 30] },
  )
})
