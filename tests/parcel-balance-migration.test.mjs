import assert from 'node:assert/strict'
import test from 'node:test'
import { setup } from './helpers/economy-harness.mjs'

for (const redis of [false, true])
  test(`parcel badges earned on 2.10.1.4 retain points and receipts through 3.0 migration (${redis ? 'Redis' : 'local'})`, async () => {
    const h = setup(redis),
      a = h.api
    const { NEW_PARCEL_BADGES: rules } = h.load('shared/utils/parcel-badge-rules.ts')
    const { BADGE_SINGLE_POINTS: points, BADGE_BANANA_REWARDS: rewards } = h.load(
      'shared/utils/badge-balance.ts',
    )
    const context = { stickers: [], ratings: {}, comments: {} }
    a.economyContext = async () => context
    const original = a.freshEconomy()
    delete original.badgeBalance
    original.balance = original.peakBalance = 850
    original.claims.welcome = true
    original.parcelAchievements = {}
    original.history = rules.map((rule) => {
      original.claims[`badge:${rule.id}`] = true
      original.parcelAchievements[rule.id] = '2026-12-03T12:00:00Z'
      assert.equal(points[rule.id], rule.points)
      assert.equal(rewards[rule.id][0], rule.bananas)
      return {
        id: `badge:${rule.id}`,
        amount: rule.bananas,
        label: rule.name,
        at: '2026-12-03T12:00:00Z',
      }
    })
    if (redis) h.hashes.set('economy', new Map([['anna', JSON.stringify(original)]]))
    else h.storage.set('economy:anna', JSON.stringify(original))
    await Promise.all(
      Array.from({ length: 5 }, () =>
        a.mutateEconomy('Anna', (wallet) => a.settleEconomy(wallet, 'Anna', context)),
      ),
    )
    const wallet = await a.readEconomy('Anna')
    assert.equal(wallet.badgeBalance.version, 2)
    assert.equal(wallet.badgeBalance.bonus, 0)
    assert.equal(wallet.balance, 850)
    assert.equal(wallet.history.length, 9)
    assert.deepEqual(
      JSON.parse(JSON.stringify(wallet.parcelAchievements)),
      original.parcelAchievements,
    )
    for (const rule of rules) assert.equal(wallet.claims[`badge:${rule.id}`], true)
    const current = a.badgesFor('Anna', [], {}, { economy: { anna: a.publicEconomy(wallet) } })
    const legacy = a.badgesFor(
      'Anna',
      [],
      {},
      { economy: { anna: a.publicEconomy(wallet) }, legacyPoints: true },
    )
    assert.equal(a.totalPoints(current), 24)
    assert.equal(a.totalPoints(legacy), 24)
  })
