import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'

const start = '2026-12-03T07:00:00.000Z'
const company = {
  id: 'a',
  name: 'Firma',
  ticker: 'A',
  logo: null,
  initialPrice: 20,
  risk: 'medium',
}
function harness() {
  let now = Date.parse(start) + 10 * 60000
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
  h.storage.set('market:config', { revision: 1, opensAt: start, companies: [company] })
  h.storage.set('market:engine:v1', h.api.createMarketEngine([company], start, 'pause-test'))
  return {
    ...h,
    setMinute: (minute) => {
      now = Date.parse(start) + minute * 60000
    },
  }
}
test('pause freezes prices and RNG; resume skips paused minutes instead of catching them up', async () => {
  const h = harness(),
    a = h.api
  const before = await a.marketSnapshot()
  const beforeState = await a.readMarketEngine()
  const paused = await a.saveMarketConfig(await a.readMarketConfig(), 'pause')
  assert.ok(paused.pausedAt)
  h.setMinute(39)
  const during = await a.marketSnapshot()
  assert.equal(during.tradingEnabled, false)
  assert.equal(during.quoteAt, before.quoteAt)
  assert.equal(during.prices.a, before.prices.a)
  assert.equal(JSON.stringify(await a.readMarketEngine()), JSON.stringify(beforeState))
  h.setMinute(40)
  const resumed = await a.saveMarketConfig(await a.readMarketConfig(), 'resume')
  assert.equal(resumed.pausedAt, null)
  assert.equal(resumed.pauses.length, 1)
  const reopened = await a.marketSnapshot()
  assert.equal(reopened.prices.a, before.prices.a)
  const history = await a.readMarketPriceHistory(Date.parse(start), Date.parse(start) + 41 * 60000)
  assert.equal(history[0].points.at(-1).at, Date.parse(reopened.quoteAt))
  h.setMinute(41)
  const after = await a.marketSnapshot()
  assert.equal(after.tradingEnabled, true)
  const next = await a.readMarketEngine()
  assert.equal(next.activeMinute, beforeState.activeMinute + 1)
  const control = a.createMarketEngine([company], start, 'pause-test')
  a.advanceMarketEngine(control, 11)
  assert.equal(next.companies[0].logPrice, control.companies[0].logPrice)
  assert.equal(JSON.stringify(next.common), JSON.stringify(control.common))
  // Ordinary company edits cannot forge or erase a server-owned pause history.
  const edited = await a.saveMarketConfig({ ...resumed, pauses: [], pausedAt: 'fake' })
  assert.equal(edited.pausedAt, null)
  assert.equal(edited.pauses.length, 1)
})
test('pause blocks new buy/sell confirmations and cannot be bypassed by a forged config', async () => {
  const h = harness(),
    a = h.api
  await a.saveMarketConfig(await a.readMarketConfig(), 'pause')
  Object.assign(a, {
    setHeader: () => {},
    defineEventHandler: (f) => f,
    economyUser: async () => ({ user: { name: 'Anna' } }),
    readBody: async (e) => e.body,
    readEconomySlice: async () => null,
  })
  for (const endpoint of ['quote', 'trade']) {
    const route = h.load(`server/api/market/${endpoint}.post.ts`).default
    for (const side of ['buy', 'sell'])
      await assert.rejects(
        route({ body: { id: 'valid-trade-id-12345', companyId: 'a', quantity: 1, side } }),
        (e) => e.statusCode === 409 && e.statusMessage.includes('pause'),
      )
  }
  const edited = await a.saveMarketConfig({
    ...(await a.readMarketConfig()),
    pausedAt: null,
    pauses: [],
  })
  assert.ok(edited.pausedAt)
})
test('paused sessions skip opening jumps, and resuming at night does not enable trading', () => {
  const h = harness(),
    a = h.api
  const engine = a.createMarketEngine([company], start, 'pause-openings')
  a.advanceMarketEngine(engine, 720)
  const frozen = structuredClone(engine)
  const pauses = [{ from: '2026-12-03T19:00:00Z', to: '2026-12-04T10:00:00Z' }]
  const ticks = a.advanceMarketEngine(engine, 1440, pauses)
  assert.equal(ticks.length, 0)
  assert.equal(engine.activeMinute, frozen.activeMinute)
  assert.equal(JSON.stringify(engine.common), JSON.stringify(frozen.common))
  assert.equal(engine.companies[0].logPrice, frozen.companies[0].logPrice)
  assert.equal(
    a.marketIsOpen(
      { revision: 1, opensAt: start, companies: [company], pausedAt: null },
      Date.parse('2026-12-04T22:00:00Z'),
    ),
    false,
  )
})
