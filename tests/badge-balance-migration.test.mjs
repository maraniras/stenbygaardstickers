import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'
import { proposalFor } from '../scripts/badge-balance-policy.mjs'

for (const redis of [false, true]) {
  test(`balance migration freezes the bonus before the next action and only pays new tiers (${redis ? 'Redis CAS' : 'local'})`, async () => {
    const h = setup(redis)
    const a = h.api,
      context = { stickers: [], ratings: {}, comments: {} }
    a.economyContext = async () => context
    const original = a.freshEconomy()
    delete original.badgeBalance
    original.balance = original.peakBalance = 500
    original.claims.welcome = true
    original.jackStats = {
      ...a.emptyJackStats(),
      countedSequence: 499,
      naturalStreak: 0,
      rounds: 499,
    }
    original.history = [
      {
        id: 'old-reward',
        amount: 150,
        at: '2026-11-01T12:00:00.000Z',
        label: 'Tidligere belønning',
      },
    ]
    original.claims['old-reward'] = true
    if (redis) h.hashes.set('economy', new Map([['anna', JSON.stringify(original)]]))
    else h.storage.set('economy:anna', JSON.stringify(original))
    await Promise.all(
      Array.from({ length: 6 }, () =>
        a.mutateEconomy('Anna', (r) => {
          if (!r.claims['next-round']) {
            r.jackStats.rounds++
            r.claims['next-round'] = true
          }
          a.settleEconomy(r, 'Anna', context)
        }),
      ),
    )
    const result = await a.readEconomy('Anna')
    assert.equal(result.badgeBalance.version, 2)
    assert.equal(result.badgeBalance.bonus, 3) // 499 rounds: old total 10 minus new 7.
    assert.equal(result.jackStats.rounds, 500)
    assert.equal(result.balance, 650) // Only tier five's 150 bananas.
    assert.equal(result.history.filter((t) => t.id === 'badge:jack-rounds:5').length, 1)
    assert.equal(result.history.filter((t) => /^badge:jack-rounds:[1-4]$/.test(t.id)).length, 0)
    assert.equal(result.history.find((t) => t.id === 'old-reward').amount, 150)
    assert.equal(result.claims['old-reward'], true)
    const projected = a.publicEconomy(result)
    const badges = a.badgesFor('Anna', [], {}, { economy: { anna: projected } })
    assert.equal(badges.find((b) => b.id === 'jack-rounds').points, 10)
    assert.equal(a.totalPoints(badges), 13)
    const marker = JSON.stringify(result.badgeBalance)
    await a.mutateEconomy('Anna', (r) => a.settleEconomy(r, 'Anna', context))
    const again = await a.readEconomy('Anna')
    assert.equal(JSON.stringify(again.badgeBalance), marker)
    assert.equal(again.balance, 650)
  })
}

test('new accounts get total-tier points and approved rewards without a legacy bonus', () => {
  const a = setup().api,
    r = a.freshEconomy()
  r.jackStats = { ...a.emptyJackStats(), countedSequence: 0, naturalStreak: 0, rounds: 500 }
  r.crosswordLetterPurchases = { marvel: ['1:1', '1:2', '1:3', '1:4', '1:5'] }
  const badges = a.badgesFor('New', [], {}, { economy: { new: a.publicEconomy(r) } })
  const rounds = badges.find((b) => b.id === 'jack-rounds'),
    help = badges.find((b) => b.id === 'crossword-help')
  assert.equal(rounds.points, 10)
  assert.equal(rounds.steps.at(-1).points, 10)
  assert.equal(help.points, 2)
  assert.equal(a.bananaRewardFor(help, 2), 0)
  assert.equal(a.totalPoints(badges), 12)
  assert.equal(badges[0].transitionBonus, 0)
  assert.equal(a.bananaRewardFor({ id: 'continent-asien', kind: 'tier' }, 1), 50)
})

test('every active reward and point curve agrees with the approved balance proposal', () => {
  const a = setup().api
  const old = a.badgesFor('', [], {}, { legacyPoints: true })
  const current = a.badgesFor('', [], {})
  for (const b of old) {
    const bananas =
      b.kind === 'tier'
        ? b.steps.map((_, i) => a.bananaRewardFor(b, i + 1, 'legacy'))
        : [a.bananaRewardFor(b, 1, 'legacy')]
    const approved = proposalFor(b, bananas)
    const active = current.find((x) => x.id === b.id)
    const pointValues =
      active.kind === 'tier' ? Array.from(active.steps, (s) => s.points) : [active.worth]
    assert.deepEqual(pointValues, approved.points, b.id + ' points')
    assert.deepEqual(
      approved.bananas.map((_, i) => a.bananaRewardFor(active, i + 1)),
      approved.bananas,
      b.id + ' bananas',
    )
  }
})
