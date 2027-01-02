import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { setup } from './helpers/economy-harness.mjs'
const company = {
  id: 'first',
  name: 'Firma A',
  ticker: 'AAA',
  logo: null,
  initialPrice: 10,
  risk: 'medium',
}
function rules() {
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(readFileSync('shared/utils/market.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    { exports },
  )
  return exports
}

test('the 24-company catalogue validates and includes the four requested firms', () => {
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(readFileSync('server/data/market-companies.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    { exports, structuredClone },
  )
  const config = exports.initialMarketConfig()
  assert.equal(config.companies.length, 24)
  assert.equal(rules().cleanMarketConfig(config, 1).companies.length, 24)
  assert.deepEqual(
    Array.from(config.companies.slice(-4), (c) => [c.ticker, c.risk, c.initialPrice]),
    [
      ['BILD', 'medium', 18],
      ['TOUR', 'high', 40],
      ['DK', 'medium', 65],
      ['RTA', 'low', 75],
    ],
  )
  for (const [risk, count] of [
    ['low', 7],
    ['medium', 10],
    ['high', 7],
  ])
    assert.equal(config.companies.filter((c) => c.risk === risk).length, count)
  assert.doesNotThrow(() =>
    rules().cleanMarketConfig(
      {
        ...config,
        companies: [...config.companies, { ...company, id: 'extra' }],
      },
      1,
    ),
  )
})

test('favorites accepts all 24 companies and rejects over-limit or unknown entries', async () => {
  const exports = {}
  const ids = Array.from({ length: 24 }, (_, i) => 'firm-' + i)
  let body = { ids },
    stored
  vm.runInNewContext(
    ts.transpileModule(readFileSync('server/api/market/favorites.put.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    {
      exports,
      require: () => rules(),
      defineEventHandler: (f) => f,
      userForToken: async () => ({ user: { name: 'Test' } }),
      readToken: () => '',
      readBody: async () => body,
      readMarketConfig: async () => ({ companies: ids.map((id) => ({ id })) }),
      mutateEconomy: async (_name, update) => {
        stored = {}
        update(stored)
      },
      createError: (v) => Object.assign(new Error(v.statusMessage), v),
    },
  )
  await exports.default({})
  assert.equal(stored.market.favorites.length, 24)
  for (const invalid of [Array.from({ length: 101 }, () => ids[0]), ['missing']]) {
    body = { ids: invalid }
    await assert.rejects(
      () => exports.default({}),
      (e) => e.statusCode === 400,
    )
  }
})
test('buy orders retain fractional prices and only the remaining wallet is rounded down', () => {
  const a = rules()
  assert.ok(Math.abs(a.marketBuyTotal(3, 1.14) - 3.42) < 1e-12)
  assert.equal(a.marketBuyTotal(4, 1.14), 4.56)
  assert.ok(Math.abs(a.marketBuyTotal(100, 0.28) - 28) < 1e-12)
  assert.equal(a.marketBuyTotal(1, 0.001), 0.001)
  assert.equal(a.marketBuyTotal(5, 2), 10)
  assert.equal(a.marketBalanceAfterBuy(1500, 265.5), 1234)
  assert.equal(a.marketBalanceAfterBuy(100, a.marketBuyTotal(100, 0.28)), 72)
  assert.equal(a.marketBalanceAfterBuy(1, 0.001), 0)
  assert.equal(a.marketBalanceAfterBuy(10, 10), 0)
  assert.throws(() => a.marketBalanceAfterBuy(10, 10.01))
  for (const [quantity, price] of [
    [0, 2],
    [1.5, 2],
    [1, 0],
    [1, NaN],
  ])
    assert.throws(() => a.marketBuyTotal(quantity, price))
})
test('period return uses exactly the same filtered points as the chart', () => {
  const a = rules(),
    end = Date.parse('2026-11-25T12:00:00Z')
  const points = [
    { at: end - 7 * 86400000, value: 100 },
    { at: end - 86400000, value: 120 },
    { at: end - 3600000, value: 150 },
    { at: end, value: 180 },
  ]
  assert.equal(a.marketPeriodChange(points, '7d').percent, 80)
  assert.equal(a.marketPeriodChange(points, '24h').percent, 50)
  assert.ok(Math.abs(a.marketPeriodChange(points, '1h').percent - 20) < 1e-10)
  assert.equal(a.marketPeriodChange(points, '1h').amount, 30)
  assert.equal(a.marketPeriodPoints(points, '1h').length, 2)
  assert.equal(a.marketPeriodChange([], '7d'), null)
})
test('market accepts whole shares only and keeps long time ranges unavailable before enough history', () => {
  const a = rules()
  for (const n of [1, 2, 1000000]) assert.equal(a.wholeShares(n), true)
  for (const n of [0, -1, 1.5, '2', NaN, Infinity, 1000001]) assert.equal(a.wholeShares(n), false)
  assert.equal(a.marketRanges(null).length, 5)
  const start = '2026-01-01T00:00:00Z'
  assert.equal(a.marketRanges(start, Date.parse(start) + 29 * 86400000).length, 5)
  assert.equal(a.marketRanges(start, Date.parse(start) + 30 * 86400000).length, 6)
  assert.equal(a.marketRanges(start, Date.parse(start) + 365 * 86400000).length, 9)
})
test('market rejects duplicate identities/tickers, fractional price precision and invalid configuration', () => {
  const a = rules(),
    base = { revision: 0, opensAt: null, companies: [company] }
  const valid = a.cleanMarketConfig(base, 1)
  assert.equal(valid.companies[0].id, 'first')
  assert.equal(valid.revision, 1)
  for (const companies of [
    [company, { ...company, id: 'second' }],
    [company, { ...company, ticker: 'BBB' }],
    [{ ...company, initialPrice: 0.1 }],
    [{ ...company, initialPrice: 2.555 }],
    [{ ...company, risk: 'unknown' }],
    [{ ...company, ticker: 'bad ticker' }],
    Array.from({ length: 101 }, (_, i) => ({ ...company, id: `id-${i}`, ticker: `C${i}` })),
  ]) {
    assert.throws(() => a.cleanMarketConfig({ ...base, companies }, 1))
  }
  assert.throws(() => a.cleanMarketConfig({ ...base, opensAt: 'not a date' }, 1))
})
test('market configuration persists, preserves stable identities and rejects stale admin writes', async () => {
  class MarketClock extends Date {
    static now() {
      return Date.parse('2026-12-31T12:00:00Z')
    }
  }
  const h = setup(false, ['server/domains/market/market-config.ts'], MarketClock)
  Object.assign(h.api, rules(), { isAvatarFile: () => false })
  const first = await h.api.saveMarketConfig({
    revision: 0,
    opensAt: '2027-01-01T07:00:00Z',
    companies: [{ ...company, opensAt: '2027-01-01T07:00:00.000Z' }],
  })
  assert.equal(first.revision, 1)
  assert.equal((await h.api.readMarketConfig()).opensAt, '2027-01-01T07:00:00.000Z')
  await assert.rejects(
    () => h.api.saveMarketConfig({ revision: 0, opensAt: null, companies: [] }),
    (e) => e.statusCode === 409,
  )
  const second = await h.api.saveMarketConfig({
    ...first,
    companies: [{ ...first.companies[0], name: 'Nyt navn', ticker: 'BBB' }],
  })
  assert.equal(second.companies[0].id, 'first')
  await assert.rejects(
    () =>
      h.api.saveMarketConfig({
        ...second,
        companies: [{ ...second.companies[0], logo: 'https://untrusted.example/logo.png' }],
      }),
    (e) => e.statusCode === 400,
  )
  assert.equal((await h.api.readMarketConfig()).revision, 2)
})
test('trade endpoint requires an opened engine and rejects fractional shares before any wallet mutation', async () => {
  const code = ts.transpileModule(readFileSync('server/api/market/trade.post.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  let body = { id: 'trade-guard-request', companyId: 'first', side: 'buy', quantity: 1 },
    loggedIn = true
  const exports = {}
  vm.runInNewContext(code, {
    exports,
    require: () => ({ ...rules(), marketSnapshot: async () => ({ tradingEnabled: false }) }),
    setHeader: () => {},
    readEconomySlice: async () => null,
    economyUser: async () => {
      if (!loggedIn) throw Object.assign(new Error('Log ind'), { statusCode: 401 })
      return { user: { name: 'Test' } }
    },
    defineEventHandler: (f) => f,
    userForToken: async () => (loggedIn ? { user: { name: 'Test' } } : undefined),
    readToken: () => '',
    readBody: async () => body,
    createError: (v) => Object.assign(new Error(v.statusMessage), v),
  })
  await assert.rejects(
    () => exports.default({}),
    (e) => e.statusCode === 409,
  )
  body = { ...body, quantity: 1.5 }
  await assert.rejects(
    () => exports.default({}),
    (e) => e.statusCode === 400,
  )
  loggedIn = false
  await assert.rejects(
    () => exports.default({}),
    (e) => e.statusCode === 401,
  )
})
