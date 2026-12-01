import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'

const company = {
  id: 'a',
  name: 'Firma A',
  ticker: 'AAA',
  logo: null,
  initialPrice: 20,
  risk: 'medium',
}
function harness(start = '2026-11-30T18:59:00Z') {
  let now = Date.parse(start)
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]))
    }
    static now() {
      return now
    }
  }
  const h = setup(false, ['server/domains/market/market-engine.ts'], Clock)
  const config = { revision: 1, opensAt: start, companies: [company] }
  h.storage.set('market:config', config)
  Object.assign(h.api, {
    defineEventHandler: (f) => f,
    setHeader: () => {},
    getQuery: (e) => e.query ?? {},
    economyUser: async () => ({ user: { name: 'Anna' } }),
    readBody: async (e) => e.body,
  })
  const hours = h.load('shared/utils/market-hours.ts')
  return {
    ...h,
    config,
    hours,
    setTime: (at) => {
      now = Date.parse(at)
    },
  }
}

test('closed-market reopening label follows the Copenhagen date across midnight and DST', () => {
  const { hours } = harness()
  for (const [at, day] of [
    ['2026-12-01T19:00:00Z', 'i morgen'],
    ['2026-12-01T23:00:00Z', 'i dag'],
    ['2026-12-02T06:59:59Z', 'i dag'],
    ['2026-03-28T22:30:00Z', 'i morgen'],
    ['2026-03-29T05:59:59Z', 'i dag'],
    ['2026-10-25T06:59:59Z', 'i dag'],
  ])
    assert.equal(
      hours.marketReopeningLabel(Date.parse(at)),
      `Åbner igen ${day} kl. 08.00 dansk tid.`,
    )
})

test('daily movers include opening jumps and retain the completed session overnight', () => {
  const {
    hours: { marketSessionMovement, marketMovementSession },
  } = harness()
  const at = (s) => Date.parse(s)
  const points = [
    ['2026-11-28T19:00:00Z', 90],
    ['2026-11-29T07:00:00Z', 95],
    ['2026-11-29T19:00:00Z', 100],
    ['2026-11-30T07:00:00Z', 110],
    ['2026-11-30T11:00:00Z', 115],
    ['2026-11-30T19:00:00Z', 120],
  ].map(([time, value]) => ({ at: at(time), value }))
  assert.ok(Math.abs(marketSessionMovement(points, at('2026-11-30T11:00:00Z')) - 15) < 1e-9)
  assert.ok(Math.abs(marketSessionMovement(points, at('2026-11-30T07:00:00Z')) - 10) < 1e-9)
  for (const time of ['2026-11-30T19:00:00Z', '2026-12-01T01:00:00Z', '2026-12-01T06:59:59Z']) {
    assert.ok(Math.abs(marketSessionMovement(points, at(time)) - 20) < 1e-9)
    assert.equal(marketMovementSession(at(time)).from, at('2026-11-30T07:00:00Z'))
  }
  assert.equal(marketSessionMovement(points, at('2026-12-01T07:00:00Z')), null)
  assert.equal(marketSessionMovement([], at('2026-11-30T11:00:00Z')), null)
  assert.equal(marketSessionMovement(points.slice(3), at('2026-11-30T07:00:00Z')), 0)
  for (const [time, opening] of [
    ['2026-03-29T05:59:00Z', '2026-03-28T07:00:00Z'],
    ['2026-03-29T06:00:00Z', '2026-03-29T06:00:00Z'],
    ['2026-10-25T06:59:00Z', '2026-10-24T06:00:00Z'],
    ['2026-10-25T07:00:00Z', '2026-10-25T07:00:00Z'],
  ])
    assert.equal(marketMovementSession(at(time)).from, at(opening))
})

test('Danish trading hours include 08:00, exclude 20:00, apply daily and respect both DST changes', () => {
  const {
    hours: { marketHours, marketChartTime },
  } = harness()
  for (const [date, opening, closing] of [
    ['2026-11-30', '07:00', '19:00'],
    ['2026-07-04', '06:00', '18:00'],
    ['2026-03-29', '06:00', '18:00'],
    ['2026-10-25', '07:00', '19:00'],
  ]) {
    const open = Date.parse(`${date}T${opening}:00Z`),
      close = Date.parse(`${date}T${closing}:00Z`)
    assert.equal(marketHours(open - 1).open, false)
    assert.equal(marketHours(open).open, true)
    assert.equal(marketHours(close - 1).open, true)
    assert.equal(marketHours(close).open, false)
    assert.equal(marketHours(open).closesAt, close)
    assert.equal(marketChartTime(close) - marketChartTime(open), 12 * 3600000)
  }
  for (const [close, nextOpen] of [
    ['2026-11-30T19:00:00Z', '2026-12-01T07:00:00Z'],
    ['2026-03-28T19:00:00Z', '2026-03-29T06:00:00Z'],
    ['2026-10-24T18:00:00Z', '2026-10-25T07:00:00Z'],
  ]) {
    const a = Date.parse(close),
      b = Date.parse(nextOpen)
    assert.equal(marketHours(a).nextOpensAt, b)
    assert.equal(marketHours(b - 1).lastQuoteAt, a)
    assert.equal(marketChartTime(a), marketChartTime(b))
    assert.equal(marketChartTime(b + 60000) - marketChartTime(a), 60000)
  }
})

test('overnight recovery holds prices and ordinary RNG until the next opening draw', () => {
  const { api: a, config, load } = harness()
  const state = a.createMarketEngine([company], config.opensAt, 'fixed')
  a.advanceMarketEngine(state, 1) // 20:00 Danish time
  const closing = JSON.stringify(state.companies),
    virtual = state.virtualMinute
  assert.equal(a.advanceMarketEngine(state, 200).length, 0)
  assert.equal(JSON.stringify(state.companies), closing)
  const reopening = a.advanceMarketEngine(state, 721)
  assert.equal(reopening.length, 1)
  assert.equal(reopening[0].at, Date.parse('2026-12-01T07:00:00Z'))
  const delta = load('server/domains/market/market-opening-jumps.ts').marketOpeningChange(
    'fixed',
    company,
    reopening[0].at,
  )
  const expected = Math.min(2500, Math.exp(JSON.parse(closing)[0].logPrice) * (1 + delta))
  assert.ok(Math.abs(reopening[0].prices.a - expected) < 1e-9)
  assert.equal(JSON.stringify(state.companies[0].rng), JSON.stringify(JSON.parse(closing)[0].rng))
  assert.equal(state.virtualMinute, virtual)
  assert.equal(state.activeMinute, 1)
  a.advanceMarketEngine(state, 722)
  assert.notEqual(JSON.stringify(state.companies), closing)
  assert.equal(state.activeMinute, 2)
})

test('overnight batching and both DST transitions resume the same deterministic trajectory', () => {
  for (const start of ['2026-11-30T18:00:00Z', '2026-03-28T18:00:00Z', '2026-10-24T17:00:00Z']) {
    const { api: a, config } = harness(start)
    const whole = a.createMarketEngine([company], config.opensAt, 'same-seed'),
      split = structuredClone(whole)
    const expected = a.advanceMarketEngine(whole, 1200)
    const actual = [60, 200, 800, 1200].flatMap((n) => a.advanceMarketEngine(split, n))
    assert.equal(JSON.stringify(actual), JSON.stringify(expected))
    assert.equal(JSON.stringify(split), JSON.stringify(whole))
  }
})

test('night snapshots preserve quotes and history while both buy and sell endpoints reject new orders', async () => {
  const h = harness(),
    a = h.api
  await a.marketSnapshot(h.config)
  await a.mutateEconomy('Anna', (wallet) => {
    wallet.balance = 1000
    a.applyConfirmedMarketTrade(
      wallet,
      { id: 'initial-market-buy', companyId: 'a', side: 'buy', quantity: 1, price: 20 },
      new Date(h.config.opensAt),
      { a: 20 },
    )
  })
  h.setTime('2026-11-30T19:00:00Z')
  const close = await a.marketSnapshot(h.config)
  assert.equal(close.tradingEnabled, false)
  assert.equal(close.quoteAt, '2026-11-30T19:00:00.000Z')
  const saved = JSON.stringify(await a.readMarketEngine())
  h.setTime('2026-12-01T02:00:00Z')
  const night = await a.marketSnapshot(h.config)
  assert.equal(night.tradingEnabled, false)
  assert.equal(JSON.stringify(night.prices), JSON.stringify(close.prices))
  assert.equal(JSON.stringify(await a.readMarketEngine()), saved)
  const history = await h
    .load('server/api/market/history.get.ts')
    .default({ query: { range: '1h' } })
  assert.ok(history[0].points.length > 0)
  assert.equal(history[0].points.at(-1).at, Date.parse(close.quoteAt))
  const performance = await h
    .load('server/api/market/performance.get.ts')
    .default({ query: { range: '1h' } })
  assert.ok(performance.series[0].points.length > 0)
  assert.equal(performance.series[0].points.at(-1).at, Date.parse(close.quoteAt))
  const wallet = JSON.stringify(await a.readEconomy('Anna'))
  for (const side of ['buy', 'sell']) {
    const body = {
      id: `overnight-order-${side}`,
      companyId: 'a',
      side,
      quantity: 1,
      quoteAt: close.quoteAt,
      price: close.prices.a,
    }
    for (const path of ['server/api/market/quote.post.ts', 'server/api/market/trade.post.ts'])
      await assert.rejects(
        () => h.load(path).default({ body }),
        (e) => e.statusCode === 409 && /08–20/.test(e.message),
      )
  }
  assert.equal(JSON.stringify(await a.readEconomy('Anna')), wallet)
  h.setTime('2026-12-01T07:00:00Z')
  const open = await a.marketSnapshot(h.config)
  assert.equal(open.tradingEnabled, true)
  assert.equal(open.quoteAt, '2026-12-01T07:00:00.000Z')
  const seed = (await a.readMarketEngine()).openingSeed
  const delta = h
    .load('server/domains/market/market-opening-jumps.ts')
    .marketOpeningChange(seed, company, Date.parse(open.quoteAt))
  assert.ok(Math.abs(open.prices.a - Math.min(2500, close.prices.a * (1 + delta))) < 1e-9)
  assert.equal(JSON.stringify(open).includes(seed), false)
  const openingHistory = await h
    .load('server/api/market/history.get.ts')
    .default({ query: { range: '1h' } })
  assert.equal(openingHistory[0].points.at(-1).value, open.prices.a)
})
