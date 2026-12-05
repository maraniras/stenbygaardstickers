import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'

const start = '2026-12-03T07:00:00.000Z'
const launch = '2026-12-04T07:00:00.000Z'
const old = {
  id: 'old',
  name: 'Oprindelig',
  ticker: 'OLD',
  initialPrice: 20,
  risk: 'low',
  logo: null,
}
const newcomer = {
  id: 'new',
  name: 'Nyt firma',
  ticker: 'NEW',
  initialPrice: 50,
  risk: 'high',
  logo: null,
  opensAt: launch,
}
function harness() {
  let now = Date.parse(start) + 60000
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]))
    }
    static now() {
      return now
    }
  }
  const h = setup(false, ['server/domains/market/market-engine.ts'], Clock)
  h.api.isAvatarFile = () => true
  h.storage.set('market:config', { revision: 1, opensAt: start, companies: [old] })
  h.storage.set('market:engine:v1', h.api.createMarketEngine([old], start, 'listing-test'))
  return {
    ...h,
    time: (at) => {
      now = Date.parse(at)
    },
  }
}
test('admin can add a future listing to a live market; an opening date at 08:00 is mandatory', async () => {
  const h = harness(),
    a = h.api
  const cfg = await a.readMarketConfig()
  for (const opensAt of [undefined, start, '2026-12-04T09:00:00.000Z'])
    await assert.rejects(
      a.saveMarketConfig({ ...cfg, companies: [old, { ...newcomer, opensAt }] }),
      (e) => e.statusCode === 400,
    )
  const saved = await a.saveMarketConfig({ ...cfg, companies: [old, newcomer] })
  assert.equal(saved.companies.length, 2)
  assert.equal(saved.companies[1].opensAt, launch)
  await assert.rejects(
    a.saveMarketConfig({ ...saved, companies: [newcomer] }),
    (e) => e.statusCode === 409,
  )
  await assert.rejects(
    a.saveMarketConfig({ ...saved, companies: [{ ...old, initialPrice: 99 }, newcomer] }),
    (e) => e.statusCode === 409,
  )
})
test('enrolment keeps old RNG/prices intact, hides unpublished quotes, and opens at exactly the start price', async () => {
  const h = harness(),
    a = h.api
  const cfg = await a.readMarketConfig()
  await a.saveMarketConfig({ ...cfg, companies: [old, newcomer] })
  const before = await a.marketSnapshot()
  assert.equal(before.companies.length, 2)
  assert.equal(before.prices.new, undefined)
  const control = a.createMarketEngine([old], start, 'listing-test')
  a.advanceMarketEngine(control, 1)
  assert.equal(before.prices.old, a.marketEnginePrices(control).old)
  let stored = await a.readMarketEngine()
  assert.equal(stored.companies.find((c) => c.company.id === 'new').virtualMinute, 0)
  h.time(launch)
  const opening = await a.marketSnapshot()
  assert.equal(opening.prices.new, 50)
  a.advanceMarketEngine(control, 1440)
  assert.equal(opening.prices.old, a.marketEnginePrices(control).old)
  let history = await a.readMarketPriceHistory(Date.parse(start), Date.parse(launch) + 1)
  const newHistory = history.find((s) => s.id === 'new')
  assert.equal(newHistory.points[0].at, Date.parse(launch))
  assert.equal(newHistory.points[0].value, 50)
  h.time('2026-12-04T07:01:00Z')
  const after = await a.marketSnapshot()
  assert.ok(after.prices.new > 0)
  stored = await a.readMarketEngine()
  assert.ok(stored.companies.find((c) => c.company.id === 'new').virtualMinute > 0)
  history = await a.readMarketPriceHistory(Date.parse(launch), Date.parse(launch) + 60001)
  assert.equal(history.find((s) => s.id === 'new').points.at(-1).value, after.prices.new)
})
test('buy/sell and quote routes reject early trading even if a forged request supplies the start price', async () => {
  const h = harness(),
    a = h.api
  await a.saveMarketConfig({ ...(await a.readMarketConfig()), companies: [old, newcomer] })
  Object.assign(a, {
    defineEventHandler: (f) => f,
    setHeader: () => {},
    economyUser: async () => ({ user: { name: 'Anna' } }),
    readBody: async (e) => e.body,
    readEconomySlice: async () => null,
  })
  for (const routeName of ['quote', 'trade']) {
    const route = h.load(`server/api/market/${routeName}.post.ts`).default
    for (const side of ['buy', 'sell'])
      await assert.rejects(
        route({
          body: {
            id: 'listing-trade-1234',
            companyId: 'new',
            side,
            quantity: 1,
            price: 50,
            quoteAt: new Date().toISOString(),
          },
        }),
        (e) => e.statusCode === 409,
      )
  }
})
