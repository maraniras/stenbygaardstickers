import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'
import { createHmac } from 'node:crypto'
const start = Date.parse('2026-11-26T08:00:00Z')
const companies = Array.from({ length: 20 }, (_, i) => ({
  id: `firm-${i}`,
  name: `Firma ${i}`,
  ticker: `F${i}`,
  logo: null,
  initialPrice: 1 + i * 10,
  risk: ['low', 'medium', 'high'][i % 3],
}))
const config = { revision: 1, opensAt: new Date(start).toISOString(), companies }
function harness() {
  const h = setup(false, [
    'server/domains/market/market-engine.ts',
    'shared/utils/market-performance.ts',
  ])
  h.storage.set('market:config', structuredClone(config))
  h.api.defineEventHandler = (f) => f
  h.api.setHeader = () => {}
  h.api.economyUser = async () => ({ user: { name: 'Anna' } })
  h.api.syncBadgesLater = async () => {}
  h.api.readBody = async (e) => e.body
  h.api.getQuery = (e) => e.query ?? {}
  return h
}
test('model resumes identically across persisted batches, independent of company order and horizon', () => {
  const { api: a } = harness()
  const one = a.createMarketEngine(companies, config.opensAt, 'fixed-secret')
  const split = structuredClone(one)
  const all = a.advanceMarketEngine(one, 480)
  const part = [
    ...a.advanceMarketEngine(split, 15),
    ...a.advanceMarketEngine(split, 240),
    ...a.advanceMarketEngine(split, 480),
  ]
  assert.equal(JSON.stringify(all), JSON.stringify(part))
  assert.equal(JSON.stringify(one), JSON.stringify(split))
  assert.equal(all.length, 480)
  assert.equal(all.at(-1).at, start + 8 * 3600000)
  assert.ok(all.every((t) => Object.values(t.prices).every((p) => p > 0 && p <= 2500.00000001)))
  const reversed = a.createMarketEngine([...companies].reverse(), config.opensAt, 'fixed-secret')
  assert.equal(JSON.stringify(a.advanceMarketEngine(reversed, 480)), JSON.stringify(all))
  const sigma = 0.012 / Math.sqrt(1440)
  assert.ok(Math.abs(a.marketNoiseCorrection(sigma) - (sigma * sigma) / 2) < 1e-14)
})
test('market remains closed until the exact opening; public snapshots reveal no RNG or hidden regimes', async () => {
  const h = harness(),
    a = h.api
  const closed = await a.marketSnapshot(config, start - 1)
  assert.equal(closed.tradingEnabled, false)
  assert.equal(await a.readMarketEngine(), null)
  const opened = await a.marketSnapshot(config, start)
  assert.equal(opened.tradingEnabled, true)
  assert.equal(Object.keys(opened.prices).length, 20)
  assert.equal(opened.prices['firm-0'], 1)
  const later = await a.marketSnapshot(config, start + 8 * 3600000)
  assert.equal(later.quoteAt, new Date(start + 8 * 3600000).toISOString())
  assert.equal(Object.keys(later).includes('common'), false)
  assert.equal(JSON.stringify(later).includes('logPrice'), false)
  const history = await a.readMarketPriceHistory(start - 1, start + 8 * 3600000)
  assert.equal(history.length, 20)
  assert.equal(history[0].points[0].at, start)
  assert.equal(history[0].points.at(-1).value, later.prices[history[0].id])
  const saved = JSON.stringify(await a.readMarketEngine())
  await a.marketSnapshot(config, start + 8 * 3600000 + 10000)
  assert.equal(JSON.stringify(await a.readMarketEngine()), saved)
})
test('background history is durable, backed up with engine state and restart continues the same trajectory', async () => {
  const h = harness(),
    a = h.api
  // Retention must use the same historical clock as the generated price path.
  a.Date = class extends Date {
    static now() {
      return start + 3600000
    }
  }
  await a.marketSnapshot(config, start + 3600000)
  const backup = await a.marketBackupSnapshot()
  assert.ok(Object.keys(backup.history).length >= 3)
  const resumed = structuredClone(backup.engine)
  const expected = a.advanceMarketEngine(resumed, 75).at(-1).prices
  assert.equal(
    JSON.stringify((await a.marketSnapshot(config, start + 75 * 60000)).prices),
    JSON.stringify(expected),
  )
})
test('fractional buy price is the FIFO cost while wallet rounding is separately recorded and idempotent', () => {
  const { api: a } = harness()
  const r = a.freshEconomy()
  r.balance = 1500
  const trade = { id: 'fractional-buy-test', companyId: 'a', side: 'buy', quantity: 3, price: 88.5 }
  assert.equal(a.applyConfirmedMarketTrade(r, trade, new Date(start), { a: 88.5 }), true)
  assert.equal(r.balance, 1234)
  assert.equal(r.market.holdings[0].cost, 265.5)
  const receipt = r.market.ledger[0]
  assert.equal(receipt.total, 265.5)
  assert.equal(receipt.rounding, 0.5)
  assert.equal(
    r.history.find((entry) => entry.id === 'market-trade:fractional-buy-test').amount,
    -266,
  )
  assert.ok(Math.abs(r.market.performance.nav - (265.5 / 266) * 100) < 1e-10)
  assert.equal(a.applyConfirmedMarketTrade(r, trade), false)
  assert.equal(r.balance, 1234)
  a.applyConfirmedMarketTrade(
    r,
    { ...trade, id: 'fractional-sell-test', side: 'sell', quantity: 1, price: 100 },
    new Date(start + 60000),
    { a: 100 },
  )
  assert.equal(r.market.ledger[1].basis, 88.5)
  assert.ok(Math.abs(r.market.ledger[1].fee - 0.575) < 1e-10)
})

test('absolute returns exclude purchases and sales and count fees and wallet rounding', () => {
  const { api: a } = harness()
  const at = (minute) => start + minute * 60000
  const account = {
    holdings: [{ companyId: 'a', quantity: 2, cost: 220 }],
    ledger: [
      {
        companyId: 'a',
        side: 'buy',
        quantity: 2,
        price: 100,
        total: 200,
        at: new Date(at(0)).toISOString(),
      },
      {
        companyId: 'a',
        side: 'buy',
        quantity: 1,
        price: 120.5,
        total: 120.5,
        rounding: 0.5,
        at: new Date(at(2)).toISOString(),
      },
      {
        companyId: 'a',
        side: 'sell',
        quantity: 1,
        price: 130,
        total: 128,
        at: new Date(at(3)).toISOString(),
      },
    ],
  }
  const history = [{ id: 'a', points: [{ at: at(1), value: 110 }] }]
  const result = a.marketReturnAmounts(account, history, { a: 140 }, at(1), at(4))
  assert.equal(result.totalAmount, 87)
  assert.equal(result.periodAmount, 67)
})

test('unitized performance excludes cash flows and includes fees, including selling the entire portfolio', () => {
  const { api: a } = harness()
  const r = a.freshEconomy()
  r.balance = 10000
  const act = (id, side, q, price, minute) =>
    a.applyConfirmedMarketTrade(
      r,
      { id: id.padEnd(16, '_'), companyId: 'a', side, quantity: q, price },
      new Date(start + minute * 60000),
      { a: price },
    )
  act('first', 'buy', 1, 100, 0)
  assert.equal(r.market.performance.nav, 100)
  act('second', 'buy', 1, 200, 1)
  assert.equal(r.market.performance.nav, 200) // Deposit at current NAV does not create return.
  act('sell', 'sell', 2, 200, 2)
  assert.equal(r.market.performance.units, 0)
  assert.equal(r.market.performance.nav, 197.5) // Five bananas fee / two units.
  act('again', 'buy', 1, 100, 3)
  assert.ok(Math.abs(r.market.performance.nav - 197.5) < 1e-9)
  const s = a.marketPerformanceSeries(
    r.market,
    [
      {
        id: 'a',
        name: 'a',
        points: [
          { at: start, value: 100 },
          { at: start + 60000, value: 200 },
          { at: start + 120000, value: 200 },
          { at: start + 180000, value: 100 },
        ],
      },
    ],
    start,
    start + 180000,
  )
  assert.equal(s.points[0].value, 100)
  assert.ok(Math.abs(s.points.at(-1).value - 197.5) < 1e-9)
})
test('public investor performance excludes a 3000-banana purchase and hides private account details', async () => {
  const h = harness(),
    a = h.api
  const record = a.freshEconomy()
  record.balance = 10000
  for (const [i, quantity] of [10, 30].entries()) {
    a.applyConfirmedMarketTrade(
      record,
      {
        id: ('public-performance-' + i).padEnd(24, '_'),
        companyId: 'a',
        side: 'buy',
        quantity,
        price: 100,
      },
      new Date(start + i * 60000),
      { a: 100 },
    )
  }
  h.load('server/domains/market/market-engine.ts').marketSnapshot = async () => ({
    ...config,
    prices: { a: 100 },
    quoteAt: new Date(start + 120000).toISOString(),
    serverNow: new Date(start + 120000).toISOString(),
  })
  a.listUsers = async () => [{ name: 'Mathias' }, { name: 'Inaktiv', deactivatedAt: '2026-01-01' }]
  a.economyUser = async () => {
    throw Error('Public performance must not require authentication')
  }
  a.readEconomySlice = async (name) => {
    assert.equal(name, 'Mathias')
    return { market: record.market }
  }
  a.readMarketPriceHistory = async () => [
    {
      id: 'a',
      name: 'a',
      points: [0, 1, 2].map((minute) => ({ at: start + minute * 60000, value: 100 })),
    },
  ]
  const handler = h.load('server/api/market/performance.get.ts').default
  const result = await handler({ query: { name: 'mathias', range: '1h' } })
  assert.equal(result.totalReturn, 0)
  assert.ok(result.series[0].points.length >= 3)
  assert.ok(result.series[0].points.every((p) => p.value === 100))
  assert.deepEqual(Object.keys(result).sort(), [
    'periodAmount',
    'series',
    'totalAmount',
    'totalReturn',
  ])
  assert.equal(result.totalAmount, 0)
  assert.equal(result.periodAmount, 0)
  for (const name of ['Inaktiv', 'Ukendt'])
    await assert.rejects(
      () => handler({ query: { name } }),
      (e) => e.statusCode === 404,
    )
  await assert.rejects(
    () => handler({ query: { name: ['Mathias'] } }),
    (e) => e.statusCode === 400,
  )
})

test('trade route uses server quotes, rejects stale/tampered requests, and retries cannot spend twice', async () => {
  const h = harness(),
    a = h.api
  const at = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString()
  const snapshot = {
    ...config,
    tradingEnabled: true,
    quoteAt: at,
    prices: { a: 100 },
    serverNow: new Date().toISOString(),
  }
  h.load('server/domains/market/market-engine.ts').marketSnapshot = async () => snapshot
  const route = h.load('server/api/market/trade.post.ts').default
  await a.mutateEconomy('Anna', (r) => {
    r.balance = 1000
  })
  const body = {
    id: 'route-live-buy-once',
    companyId: 'a',
    side: 'buy',
    quantity: 2,
    price: 100,
    quoteAt: at,
  }
  await assert.rejects(
    () => route({ body: { ...body, quantity: 1.5 } }),
    (e) => e.statusCode === 400,
  )
  await assert.rejects(
    () => route({ body: { ...body, price: 1 } }),
    (e) => e.statusCode === 409,
  )
  await Promise.all(Array.from({ length: 8 }, () => route({ body })))
  assert.equal((await a.readEconomy('Anna')).balance, 800)
  assert.equal((await a.readEconomy('Anna')).market.ledger.length, 1)
  snapshot.prices.a = 150
  const retried = await route({ body })
  assert.equal(retried.repeated, true)
  assert.equal(retried.trade.total, 200)
  await assert.rejects(
    () => route({ body: { ...body, quantity: 1 } }),
    (e) => e.statusCode === 409,
  )
  snapshot.tradingEnabled = false
  await assert.rejects(
    () => route({ body: { ...body, id: 'different-live-trade' } }),
    (e) => e.statusCode === 409,
  )
})
test('both buy and sell reject a changed price or expired quote without changing the wallet', async () => {
  const h = harness(),
    a = h.api
  const at = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString()
  const snapshot = {
    ...config,
    tradingEnabled: true,
    quoteAt: at,
    prices: { a: 101 },
    serverNow: at,
  }
  h.load('server/domains/market/market-engine.ts').marketSnapshot = async () => snapshot
  await a.mutateEconomy('Anna', (r) => {
    r.balance = 1000
    a.applyConfirmedMarketTrade(r, {
      id: 'initial-price-buy',
      companyId: 'a',
      side: 'buy',
      quantity: 2,
      price: 100,
    })
  })
  const route = h.load('server/api/market/trade.post.ts').default
  const before = JSON.stringify(await a.readEconomy('Anna'))
  for (const side of ['buy', 'sell']) {
    for (const body of [
      { price: 100, quoteAt: at },
      { price: 102, quoteAt: at },
      { price: 101, quoteAt: new Date(Date.parse(at) - 60000).toISOString() },
    ]) {
      await assert.rejects(
        () =>
          route({
            body: { id: `changed-price-${side}`, companyId: 'a', side, quantity: 1, ...body },
          }),
        (e) => e.statusCode === 409,
      )
      assert.equal(JSON.stringify(await a.readEconomy('Anna')), before)
    }
  }
  const result = await route({
    body: {
      id: 'confirmed-new-price',
      companyId: 'a',
      side: 'buy',
      quantity: 1,
      price: 101,
      quoteAt: at,
    },
  })
  assert.equal(result.trade.price, 101)
  assert.equal(result.trade.total, 101)
  assert.equal((await a.readEconomy('Anna')).balance, 699)
})

test('quote preview neither spends money nor awards badges and shows FIFO fee', async () => {
  const h = harness(),
    a = h.api
  const at = new Date().toISOString()
  const snapshot = {
    ...config,
    tradingEnabled: true,
    quoteAt: at,
    prices: { a: 200 },
    serverNow: at,
  }
  h.load('server/domains/market/market-engine.ts').marketSnapshot = async () => snapshot
  await a.mutateEconomy('Anna', (r) => {
    r.balance = 1000
    a.applyConfirmedMarketTrade(r, {
      id: 'first-cheap-share',
      companyId: 'a',
      side: 'buy',
      quantity: 1,
      price: 100,
    })
    a.applyConfirmedMarketTrade(r, {
      id: 'second-dear-share',
      companyId: 'a',
      side: 'buy',
      quantity: 1,
      price: 200,
    })
  })
  const before = JSON.stringify(await a.readEconomy('Anna'))
  const q = await h
    .load('server/api/market/quote.post.ts')
    .default({ body: { companyId: 'a', side: 'sell', quantity: 1 } })
  assert.equal(q.fee, 5)
  assert.equal(q.basis, 100)
  assert.equal(q.total, 195)
  assert.equal(JSON.stringify(await a.readEconomy('Anna')), before)
})

test('portfolio reads recognize concentration from current prices without requiring another trade', async () => {
  const h = harness(),
    a = h.api
  const now = new Date().toISOString()
  h.load('server/domains/market/market-engine.ts').marketSnapshot = async () => ({
    ...config,
    tradingEnabled: true,
    serverNow: now,
    prices: { a: 900, b: 50, c: 50 },
  })
  a.userForToken = async () => ({ user: { name: 'Anna' } })
  a.readToken = () => ''
  let syncs = 0
  a.syncBadgesLater = async () => {
    syncs++
  }
  await a.mutateEconomy('Anna', (r) => {
    r.balance = 10000
    for (const [i, companyId, price] of [
      [1, 'a', 900],
      [2, 'b', 50],
      [3, 'c', 50],
    ])
      a.applyConfirmedMarketTrade(r, {
        id: `concentration-${i}`.padEnd(16, '_'),
        companyId,
        side: 'buy',
        quantity: 1,
        price,
      })
  })
  const route = h.load('server/api/market/account.get.ts').default
  const balance = (await a.readEconomy('Anna')).balance
  const result = await route({})
  assert.equal(result.ledger, undefined)
  assert.equal(result.chartTrades.length, 3)
  assert.deepEqual(Object.keys(result.chartTrades[0]).sort(), [
    'at',
    'companyId',
    'id',
    'price',
    'quantity',
    'side',
  ])
  assert.equal((await a.readEconomy('Anna')).marketProgress.stats.concentrated, true)
  assert.equal((await a.readEconomy('Anna')).balance, balance)
  assert.equal(syncs, 1)
  await route({})
  assert.equal(syncs, 1)
})
test('live market prevents changes to risk, start price, membership and opening while allowing renamed firms', async () => {
  const h = harness(),
    a = h.api
  a.isAvatarFile = () => true
  await assert.rejects(
    () => a.saveMarketConfig({ ...config, companies: companies.slice(1) }),
    (e) => e.statusCode === 409,
  )
  await assert.rejects(
    () => a.saveMarketConfig({ ...config, opensAt: null }),
    (e) => e.statusCode === 409,
  )
  await assert.rejects(
    () =>
      a.saveMarketConfig({
        ...config,
        companies: companies.map((c, i) => (i === 0 ? { ...c, risk: 'high' } : c)),
      }),
    (e) => e.statusCode === 409,
  )
  const updated = await a.saveMarketConfig({
    ...config,
    companies: companies.map((c, i) => (i === 0 ? { ...c, name: 'Nyt navn', ticker: 'NEW' } : c)),
  })
  assert.equal(updated.companies[0].name, 'Nyt navn')
})

test('QStash schedules one 15-minute job, authenticates callbacks and never schedules from local/preview', async () => {
  const h = setup(true),
    a = h.api
  let calls = 0,
    request
  a.process = { env: { VERCEL_ENV: 'preview', QSTASH_TOKEN: 'test-only-token' } }
  a.$fetch = async (url, options) => {
    calls++
    request = { url, ...options }
    return { scheduleId: 'test' }
  }
  const job = h.load('server/domains/market/market-schedule.ts')
  assert.equal(await job.scheduleMarketEngine(), 'development')
  assert.equal(calls, 0)
  a.process.env.VERCEL_ENV = 'production'
  delete a.process.env.QSTASH_TOKEN
  assert.equal(await job.scheduleMarketEngine(), 'not-configured')
  a.process.env.QSTASH_TOKEN = 'test-only-token'
  assert.equal(await job.scheduleMarketEngine(), 'scheduled')
  assert.equal(request.headers['Upstash-Cron'], '*/15 * * * *')
  assert.equal(await job.scheduleMarketEngine(), 'scheduled')
  assert.equal(calls, 1)
  assert.equal(job.marketJobAuthorized('Bearer test-only-token'), false)
  const valid =
    'Bearer ' +
    createHmac('sha256', 'test-only-token').update('market-engine-schedule-v1').digest('hex')
  assert.equal(job.marketJobAuthorized(valid), true)
  a.process.env.QSTASH_TOKEN = 'rotated-test-token'
  assert.equal(job.marketJobAuthorized(valid), false)
  assert.equal(await job.scheduleMarketEngine(), 'scheduled')
  assert.equal(calls, 2)
})

test('performance includes confirmed trades newer than the latest quote minute', async () => {
  for (const [side, quantity] of [
    ['buy', 10],
    ['sell', 5],
    ['sell', 20],
  ]) {
    const h = harness(),
      a = h.api,
      record = a.freshEconomy()
    record.balance = 10000
    a.applyConfirmedMarketTrade(
      record,
      { id: 'minute-first-buy-001', companyId: 'a', side: 'buy', quantity: 20, price: 100 },
      new Date(start),
      { a: 100 },
    )
    a.applyConfirmedMarketTrade(
      record,
      { id: 'minute-next-trade-001', companyId: 'a', side, quantity, price: 100 },
      new Date(start + 90000),
      { a: 100 },
    )
    h.load('server/domains/market/market-engine.ts').marketSnapshot = async () => ({
      ...config,
      prices: { a: 100 },
      quoteAt: new Date(start + 60000).toISOString(),
      serverNow: new Date(start + 100000).toISOString(),
    })
    a.readEconomySlice = async () => ({ market: record.market })
    a.readMarketPriceHistory = async () => [
      {
        id: 'a',
        name: 'a',
        points: [
          { at: start, value: 100 },
          { at: start + 60000, value: 100 },
        ],
      },
    ]
    const result = await h
      .load('server/api/market/performance.get.ts')
      .default({ query: { range: '1h' } })
    assert.equal(result.totalAmount, 0, side + ' must not count as profit or loss')
    assert.equal(result.periodAmount, 0, side + ' must be included in period cash flow')
    assert.equal(result.totalReturn, 0)
    assert.ok(
      result.series[0].points.some((p) => p.at === start + 90000),
      'chart includes the confirmed trade',
    )
    assert.ok(result.series[0].points.every((p) => p.value === 100))
  }
})
