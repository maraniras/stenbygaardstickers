import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'

const start = '2026-11-30T18:59:00.000Z'
const opening = Date.parse('2026-12-01T07:00:00.000Z')
const company = {
  id: 'example',
  name: 'Firma',
  ticker: 'EX',
  initialPrice: 50,
  risk: 'high',
  logo: null,
}
function harness() {
  const h = setup(false, ['server/domains/market/market-model.ts'])
  return { ...h.api, ...h.load('server/domains/market/market-opening-jumps.ts') }
}
function findSeed(a, direction) {
  for (let n = 0; n < 1000; n++) {
    const seed = `opening-test-${n}`
    if (Math.sign(a.marketOpeningChange(seed, company, opening)) === direction) return seed
  }
  throw Error('Missing deterministic opening fixture')
}

test('opening draws follow approved risk bands and probabilities with balanced independent directions', () => {
  const a = harness()
  for (const [risk, chance, min, max] of [
    ['low', 0.05, 0.01, 0.03],
    ['medium', 0.1, 0.03, 0.07],
    ['high', 0.15, 0.04, 0.08],
  ]) {
    let count = 0,
      positive = 0
    for (let n = 0; n < 10000; n++) {
      const c = { ...company, risk },
        seed = `distribution-${n}`
      const value = a.marketOpeningChange(seed, c, opening)
      assert.equal(a.marketOpeningChange(seed, c, opening), value)
      if (!value) continue
      count++
      if (value > 0) positive++
      assert.ok(Math.abs(value) >= min && Math.abs(value) <= max)
    }
    assert.ok(Math.abs(count / 10000 - chance) < 0.012)
    assert.ok(positive / count > 0.43 && positive / count < 0.57)
  }
})

test('opening jumps are published at 08:00 exactly once and consume none of the ordinary RNG', () => {
  const a = harness()
  for (const direction of [-1, 1]) {
    const seed = findSeed(a, direction)
    const state = a.createMarketEngine([company], start, seed)
    a.advanceMarketEngine(state, 1)
    const closing = a.marketEnginePrices(state).example
    const common = JSON.stringify(state.common),
      ordinary = JSON.stringify(state.companies[0].rng)
    const delta = a.marketOpeningChange(seed, company, opening)
    const ticks = a.advanceMarketEngine(state, 721)
    assert.equal(ticks.length, 1)
    assert.equal(ticks[0].at, opening)
    assert.ok(Math.abs(ticks[0].prices.example - closing * (1 + delta)) < 1e-9)
    assert.equal(JSON.stringify(state.common), common)
    assert.equal(JSON.stringify(state.companies[0].rng), ordinary)
    assert.equal(state.lastOpeningAt, opening)
    const saved = JSON.stringify(state)
    assert.equal(a.advanceMarketEngine(state, 721).length, 0)
    assert.equal(JSON.stringify(state), saved)

    // Compare the next ordinary minute with a control whose clock is already past 08:00.
    // Both must evolve identically, proving that the next batch does not apply a second hop.
    const restored = JSON.parse(saved),
      control = JSON.parse(saved)
    control.opensAt = new Date(Date.parse(start) + 60000).toISOString()
    a.advanceMarketEngine(restored, 722)
    a.advanceMarketEngine(control, 722)
    assert.equal(JSON.stringify(restored.companies), JSON.stringify(control.companies))
  }
})

test('first launch preserves start prices, including a launch scheduled outside trading hours', () => {
  const a = harness()
  for (const at of ['2026-12-01T07:00:00.000Z', '2026-11-30T21:00:00.000Z']) {
    const state = a.createMarketEngine([company], at, findSeed(a, 1))
    const minutes = Math.round((opening - Date.parse(at)) / 60000)
    const ticks = a.advanceMarketEngine(state, minutes)
    assert.ok(Math.abs(a.marketEnginePrices(state).example - company.initialPrice) < 1e-9)
    assert.equal(state.activeMinute, 0)
    if (ticks.length) assert.ok(Math.abs(ticks.at(-1).prices.example - company.initialPrice) < 1e-9)
  }
})

test('positive opening jumps respect the price cap and legacy engines migrate deterministically', () => {
  const a = harness(),
    seed = findSeed(a, 1)
  const state = a.createMarketEngine([company], start, seed)
  a.advanceMarketEngine(state, 1)
  state.companies[0].logPrice = Math.log(2499)
  const price = a.advanceMarketEngine(state, 721)[0].prices.example
  assert.ok(Math.abs(Math.exp(state.companies[0].logPrice) - 2500) < 1e-9)
  assert.ok(Math.abs(price - a.marketPublishedPrice(company.initialPrice, 2500)) < 1e-9)
  assert.ok(price < 2500)
  const old = a.createMarketEngine([company], start, 'legacy')
  a.advanceMarketEngine(old, 1)
  delete old.openingSeed
  delete old.lastOpeningAt
  const resumed = structuredClone(old)
  assert.equal(
    JSON.stringify(a.advanceMarketEngine(old, 721)),
    JSON.stringify(a.advanceMarketEngine(resumed, 721)),
  )
  assert.equal(JSON.stringify(old), JSON.stringify(resumed))
  assert.match(old.openingSeed, /^[a-f0-9]{64}$/)
  const published = a.createMarketEngine([company], start, seed)
  a.advanceMarketEngine(published, 721)
  // Model a legacy engine saved exactly at 08:00 after its quote had already been published.
  delete published.openingSeed
  delete published.lastOpeningAt
  const control = structuredClone(published)
  control.opensAt = new Date(Date.parse(start) + 60000).toISOString()
  a.advanceMarketEngine(published, 722)
  a.advanceMarketEngine(control, 722)
  assert.equal(JSON.stringify(published.companies), JSON.stringify(control.companies))
  assert.equal(published.lastOpeningAt, opening)
})
