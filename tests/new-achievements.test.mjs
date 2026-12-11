import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { setup } from './helpers/economy-harness.mjs'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

const context = { stickers: [], ratings: {}, comments: {} }
const now = new Date('2026-01-31T12:00:00Z')
const date = (value) => new Date(value)
const trade = (a, r, id, side, price, quantity = 1, companyId = 'a', at = now, prices) =>
  a.applyConfirmedMarketTrade(
    r,
    { id: id.padEnd(16, '_'), companyId, side, price, quantity },
    at,
    prices,
  )
const wallet = (a) => {
  const r = a.freshEconomy()
  r.balance = r.peakBalance = 100000
  r.claims.welcome = true
  return r
}
const badges = (a, r) => a.badgesFor('Anna', [], {}, { economy: { anna: a.publicEconomy(r) } })

test('catalog has 17 series / 41 levels, correct rewards and categories', () => {
  const { api: a } = setup(false, ['shared/utils/profile-badge-categories.ts'])
  assert.equal(a.NEW_BADGE_DEFINITIONS.length, 17)
  assert.equal(
    a.NEW_BADGE_DEFINITIONS.reduce((sum, d) => sum + d.names.length, 0),
    41,
  )
  for (const d of a.NEW_BADGE_DEFINITIONS) {
    assert.equal(a.badgeCategory(d.id), d.category)
    const r = wallet(a)
    r.adminGiftReceivedAt = now.toISOString()
    r.shopPurchases = { test: { at: now.toISOString() } }
    r.profileDressedAt = now.toISOString()
    r.crosswordUnaidedAt = now.toISOString()
    r.crosswordCompletions = Object.fromEntries(
      Array.from({ length: 25 }, (_, i) => [String(i), now.toISOString()]),
    )
    r.crosswordWins = Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => [String(i), now.toISOString()]),
    )
    trade(a, r, 'buy', 'buy', 1)
    Object.assign(r.marketProgress.stats, {
      buys: 1,
      sells: 1,
      companyCount: 20,
      bestSaleReturn: 1000,
      worstSaleReturn: -50,
      peakRealizedProfit: 25000,
      holdingLevel: 5,
      paperHands: true,
      concentrated: true,
    })
    const b = badges(a, r).find((b) => b.id === d.id)
    assert.equal(b.earned, true, d.id)
    assert.equal(b.points, d.points.at(-1), d.id)
    for (let level = 1; level <= d.bananas.length; level++)
      assert.equal(a.bananaRewardFor(b, level), d.bananas[level - 1], d.id)
  }
})

for (const remote of [false, true])
  test(`historical admin gifts and completions survive history trimming; rewards once (${remote})`, async () => {
    const { api: a } = setup(remote)
    a.economyContext = async () => context
    await a.mutateEconomy('Anna', (r) => {
      r.claims.welcome = true
      r.balance = r.peakBalance = 100
      r.claims['admin-grant:old'] = true
      for (let i = 0; i < 3; i++) a.recordCrosswordCompletion(r, String(i), now.toISOString())
    })
    await Promise.all(Array.from({ length: 5 }, () => a.syncEconomy('Anna', context)))
    const r = await a.readEconomy('Anna')
    assert.equal(r.balance, 225)
    assert.equal(r.history.filter((t) => t.id === 'badge:admin-gift').length, 1)
    assert.equal(r.history.filter((t) => t.id === 'badge:crossword-completions:1').length, 1)
    assert.equal(a.publicEconomy(r).crosswordCompletedCount, 3)
    assert.equal(JSON.stringify(a.publicEconomy(r)).includes('crosswordCompletions'), false)
  })

test('projection backfills old first crossword non-winner completions without adding a cash prize', async () => {
  const { api: a } = setup()
  await a.mutateEconomy('Anna', (r) => {
    r.balance = 75
  })
  a.readCrossword = async (id) => ({
    finished: { 'u:anna': { name: 'Anna', at: `${id}:finished` } },
  })
  const entries = await a.readPublicEconomyEntries()
  assert.equal(entries.anna.wallet.crosswordCompletedCount, a.CROSSWORD_IDS.length)
  assert.equal((await a.readEconomy('Anna')).balance, 75)
})

test('winner and ordinary solver count once, including the first crossword with no completion money', async () => {
  const { api: a } = crosswordSetup()
  const state = a.freshCrossword()
  state.finished = { 'u:anna': { name: 'Anna', at: now.toISOString() } }
  state.winner = { name: 'Anna', at: now.toISOString() }
  assert.equal(await a.settleCrosswordCompletion(state, 'Anna'), true)
  assert.equal(await a.settleCrosswordCompletion(state, 'Anna'), false)
  const r = await a.readEconomy('Anna')
  assert.equal(a.publicEconomy(r).crosswordCompletedCount, 1)
  assert.equal(r.balance, 0)
  assert.equal(await a.settleCrosswordCompletion(state, 'Nobody'), false)
})

test('confirmed orders keep decimal cost, floor wallet balances and cannot debit twice or partially fail', () => {
  const { api: a } = setup()
  const r = wallet(a)
  trade(a, r, 'buy', 'buy', 100.01)
  assert.equal(r.balance, 99899)
  assert.equal(trade(a, r, 'buy', 'buy', 100.01), false)
  const before = JSON.stringify(r)
  assert.throws(() => trade(a, r, 'bad', 'sell', 120, 2))
  assert.equal(JSON.stringify(r), before)
  trade(a, r, 'sell', 'sell', 110)
  assert.equal(r.balance, 100008) // Buy for 100.01, floor wallet; sell payout floors to 109.
  assert.ok(Math.abs(r.marketProgress.stats.realizedProfit - 8.99) < 1e-9)
  assert.equal(badges(a, r).find((b) => b.id === 'market-profit').earned, true)
})

test('losses offset magnate profit; granted bananas are excluded and earned records remain', () => {
  const { api: a } = setup()
  const r = wallet(a)
  trade(a, r, 'buy1', 'buy', 100)
  trade(a, r, 'sell1', 'sell', 1000)
  assert.equal(r.marketProgress.stats.realizedProfit, 855)
  trade(a, r, 'buy2', 'buy', 1000)
  trade(a, r, 'sell2', 'sell', 100)
  assert.equal(r.marketProgress.stats.realizedProfit, -45)
  assert.equal(r.marketProgress.stats.peakRealizedProfit, 855)
  a.creditBananas(r, 'admin-grant:test', 50000, 'test')
  assert.equal(r.marketProgress.stats.realizedProfit, -45)
  assert.equal(badges(a, r).find((b) => b.id === 'market-magnate').level, 1)
  assert.equal(badges(a, r).find((b) => b.id === 'market-big-loss').earned, true)
})

test('net profit thresholds include fees, and fractional FIFO cost still allows later buys', () => {
  const { api: a } = setup()
  for (const [price, expected] of [
    [105, false],
    [106, true],
  ]) {
    const r = wallet(a)
    trade(a, r, 'buy', 'buy', 100)
    trade(a, r, 'sell', 'sell', price)
    assert.equal(badges(a, r).find((b) => b.id === 'market-profit').earned, expected)
  }
  const r = wallet(a)
  trade(a, r, 'buy', 'buy', 33.1, 3)
  trade(a, r, 'sell', 'sell', 40, 1)
  assert.ok(trade(a, r, 'again', 'buy', 50, 1))
  assert.equal(r.market.holdings[0].quantity, 3)
})

test('company counts and trade receipts persist beyond the visible history; leap years clamp to February 28', () => {
  const { api: a } = setup()
  const r = wallet(a)
  const leap = date('2024-02-29T12:00:00Z')
  trade(a, r, 'first', 'buy', 10, 1, 'old', leap)
  a.syncMarketAchievements(r, date('2025-02-28T11:59:59Z'))
  assert.equal(r.marketProgress.stats.holdingLevel, 4)
  a.syncMarketAchievements(r, date('2025-02-28T12:00:00Z'))
  assert.equal(r.marketProgress.stats.holdingLevel, 5)
  for (let i = 0; i < 255; i++) trade(a, r, `next${i}`, 'buy', 1, 1, `firm${i % 19}`)
  assert.equal(r.market.history.length, 250)
  assert.equal(r.marketProgress.stats.companyCount, 20)
  assert.equal(trade(a, r, 'first', 'buy', 10, 1, 'old', leap), false)
})

test('FIFO preserves exact age of remaining shares and clamps calendar anniversaries', () => {
  const { api: a } = setup()
  const r = wallet(a)
  trade(a, r, 'old', 'buy', 100, 2)
  a.syncMarketAchievements(r, date('2026-02-28T11:59:59Z'))
  assert.equal(r.marketProgress.stats.holdingLevel, 1)
  a.syncMarketAchievements(r, date('2026-02-28T12:00:00Z'))
  assert.equal(r.marketProgress.stats.holdingLevel, 2)
  trade(a, r, 'new', 'buy', 120, 1, 'a', date('2026-03-01T12:00:00Z'))
  trade(a, r, 'partial', 'sell', 150, 1, 'a', date('2026-03-01T12:00:01Z'))
  assert.equal(r.marketProgress.stats.paperHands, false)
  assert.equal(r.marketProgress.lots[0].quantity, 1)
  trade(a, r, 'last-old', 'sell', 150, 1, 'a', date('2026-03-01T12:00:02Z'))
  a.syncMarketAchievements(r, date('2026-04-30T12:00:00Z'))
  assert.equal(r.marketProgress.stats.holdingLevel, 2)
  a.syncMarketAchievements(r, date('2027-03-01T12:00:00Z'))
  assert.equal(r.marketProgress.stats.holdingLevel, 5)
})

test('paper hands boundary is strictly less than one hour and legacy holdings do not invent an age', () => {
  const { api: a } = setup()
  for (const [elapsed, expected] of [
    [3599999, true],
    [3600000, false],
  ]) {
    const r = wallet(a)
    trade(a, r, 'buy', 'buy', 100)
    trade(a, r, 'sell', 'sell', 100, 1, 'a', date(now.getTime() + elapsed))
    assert.equal(r.marketProgress.stats.paperHands, expected)
  }
  const r = wallet(a)
  r.market = { favorites: [], history: [], holdings: [{ companyId: 'a', quantity: 1, cost: 100 }] }
  a.syncMarketAchievements(r, date('2030-01-01T00:00:00Z'))
  assert.equal(r.marketProgress.stats.holdingLevel, 0)
})

test('concentration needs three companies, 1000 invested and complete current prices', () => {
  const { api: a } = setup()
  const r = wallet(a)
  trade(a, r, 'buy1', 'buy', 900, 1, 'a')
  trade(a, r, 'buy2', 'buy', 50, 1, 'b')
  a.syncMarketAchievements(r, now, { a: 9000, b: 50 })
  assert.equal(r.marketProgress.stats.concentrated, false)
  trade(a, r, 'buy3', 'buy', 50, 1, 'c')
  a.syncMarketAchievements(r, now, { a: 9000, b: 50 })
  assert.equal(r.marketProgress.stats.concentrated, false)
  a.syncMarketAchievements(r, now, { a: 900, b: 50, c: 50 })
  assert.equal(r.marketProgress.stats.concentrated, true)
  assert.equal(badges(a, r).find((b) => b.id === 'market-companies').level, 1)
})

test('new tiers pay every reached reward once, total points do not sum tier totals', () => {
  const { api: a } = setup()
  const r = wallet(a)
  r.crosswordCompletions = Object.fromEntries(
    Array.from({ length: 25 }, (_, i) => [String(i), now.toISOString()]),
  )
  a.settleEconomy(r, 'Anna', context, now)
  const rewards = r.history.filter((t) => t.id.startsWith('badge:crossword-completions:'))
  assert.equal(rewards.length, 5)
  assert.equal(
    rewards.reduce((sum, t) => sum + t.amount, 0),
    1650,
  )
  assert.equal(badges(a, r).find((b) => b.id === 'crossword-completions').points, 10)
  const balance = r.balance
  a.settleEconomy(r, 'Anna', context, now)
  assert.equal(r.balance, balance)
  const route = readFileSync('server/api/market/trade.post.ts', 'utf8')
  assert.ok(route.includes('409'))
  assert.ok(route.includes('applyConfirmedMarketTrade'))
})

for (const remote of [false, true])
  test(`crossword wins count first-place receipts once, not completions (${remote})`, async () => {
    const { api: a } = setup(remote)
    a.economyContext = async () => context
    await a.mutateEconomy('Anna', (r) => {
      r.claims.welcome = true
      r.crosswordCompletions = Object.fromEntries(
        Array.from({ length: 10 }, (_, i) => ['done-' + i, now.toISOString()]),
      )
      r.crosswordWins = { first: now.toISOString(), second: now.toISOString() }
    })
    let r = await a.readEconomy('Anna')
    assert.equal(badges(a, r).find((b) => b.id === 'crossword-wins').earned, false)
    for (let wins = 3; wins <= 7; wins++) {
      await a.mutateEconomy('Anna', (wallet) => {
        wallet.crosswordWins['winner-' + wins] = now.toISOString()
      })
      await Promise.all(Array.from({ length: 3 }, () => a.syncEconomy('Anna', context)))
      r = await a.readEconomy('Anna')
      const badge = badges(a, r).find((b) => b.id === 'crossword-wins')
      assert.equal(badge.level, wins - 2)
      assert.equal(badge.value, wins)
      assert.equal(badge.points, [4, 6, 8, 10, 12][wins - 3])
      assert.equal(r.history.filter((t) => t.id === 'badge:crossword-wins:' + (wins - 2)).length, 1)
    }
    assert.equal(
      r.history
        .filter((t) => t.id.startsWith('badge:crossword-wins:'))
        .reduce((n, t) => n + t.amount, 0),
      2850,
    )
  })
