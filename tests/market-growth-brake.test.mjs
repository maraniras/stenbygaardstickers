import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'

const company = {
  id: 'example',
  name: 'Firma',
  ticker: 'EX',
  initialPrice: 10,
  risk: 'high',
  logo: null,
}
const opensAt = '2026-12-01T07:00:00Z'
const harness = () => setup(false, ['server/domains/market/market-engine.ts'])

test('shared brakes preserve ordinary prices and match the approved extremes', () => {
  const { api: a } = harness()
  for (const initial of [1, 3, 10, 125]) {
    for (const multiplier of [0.75, 0.9, 1, 2, 3])
      assert.equal(a.marketPublishedPrice(initial, initial * multiplier), initial * multiplier)
    for (const multiplier of [0.01, 0.1, 0.5]) {
      const expected = (initial * 0.75) / (1 + Math.log(0.75 / multiplier))
      assert.ok(Math.abs(a.marketPublishedPrice(initial, initial * multiplier) - expected) < 1e-10)
    }
    // Largest return in the paired 10,000-run, 90-day comparison.
    const raw = initial * (1 + 2516.8598213398045 / 100)
    if (raw <= 2500)
      assert.ok(
        Math.abs((a.marketPublishedPrice(initial, raw) / initial - 1) * 100 - 592.7269412431281) <
          1e-9,
      )
  }
})

test('the published curve is smooth, increasing and reversible through the threshold', () => {
  const { api: a } = harness()
  let previous = 0
  for (let raw = 0.1; raw <= 2500; raw += 0.5) {
    const price = a.marketPublishedPrice(10, raw)
    assert.ok(price > previous)
    if (raw < 7.5) assert.ok(price > raw)
    else assert.ok(price <= raw + 1e-10)
    previous = price
  }
  const epsilon = 1e-5,
    at = a.marketPublishedPrice(10, 30)
  assert.ok(Math.abs((at - a.marketPublishedPrice(10, 30 - epsilon)) / epsilon - 1) < 1e-6)
  assert.ok(Math.abs((a.marketPublishedPrice(10, 30 + epsilon) - at) / epsilon - 1) < 1e-6)
  assert.equal(a.marketPublishedPrice(10, 29), 29)
  assert.ok(a.marketPublishedPrice(1, 2500) > a.marketPublishedPrice(1, 1000))
  const lower = a.marketPublishedPrice(10, 7.5)
  assert.ok(Math.abs((lower - a.marketPublishedPrice(10, 7.5 - epsilon)) / epsilon - 1) < 2e-6)
  assert.ok(Math.abs((a.marketPublishedPrice(10, 7.5 + epsilon) - lower) / epsilon - 1) < 2e-6)
  // No fixed floor, forced recovery or numerical underflow at tiny latent prices.
  assert.ok(a.marketPublishedPrice(10, 0.001) < a.marketPublishedPrice(10, 0.01))
  assert.ok(Number.isFinite(a.marketPublishedPrice(125, Number.MIN_VALUE)))
  assert.ok(a.marketPublishedPrice(125, Number.MIN_VALUE) > 0)
})

for (const rawPrice of [1, 100]) {
  test(`snapshot, saved history and resumed engines publish the same braked price (${rawPrice})`, async () => {
    const h = harness(),
      a = h.api
    const config = { revision: 1, opensAt, companies: [company] }
    h.storage.set('market:config', config)
    const state = a.createMarketEngine([company], opensAt, 'growth-brake-integration')
    state.companies[0].logPrice = Math.log(rawPrice)
    h.storage.set('market:engine:v1', state)
    const now = Date.parse(opensAt) + 60000
    const snapshot = await a.marketSnapshot(config, now)
    const saved = await a.readMarketEngine()
    assert.equal(
      snapshot.prices.example,
      a.marketPublishedPrice(10, Math.exp(saved.companies[0].logPrice)),
    )
    if (rawPrice < 7.5) assert.ok(snapshot.prices.example > Math.exp(saved.companies[0].logPrice))
    else assert.ok(snapshot.prices.example < Math.exp(saved.companies[0].logPrice))
    const history = await a.readMarketPriceHistory(Date.parse(opensAt) - 1, now + 1)
    assert.equal(history[0].points.at(-1).value, snapshot.prices.example)
    const restored = JSON.parse(JSON.stringify(saved)),
      uninterrupted = structuredClone(saved)
    assert.deepEqual(
      JSON.parse(JSON.stringify(a.advanceMarketEngine(restored, 2))),
      JSON.parse(JSON.stringify(a.advanceMarketEngine(uninterrupted, 2))),
    )
  })
}
