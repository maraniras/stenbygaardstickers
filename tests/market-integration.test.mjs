import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { setup } from './helpers/economy-harness.mjs'

const OPEN = Date.parse('2026-12-02T07:00:00Z')
const MINUTE = 60000,
  HOUR = 60 * MINUTE
const EMPTY = { stickers: [], ratings: {}, comments: {} }

/** Real routes, motor, storage serializers/CAS, rewards and jobs. Only Redis transport,
 * clock, authentication boundary and external QStash/Web Push transports are test doubles. */
function integratedMarket() {
  let now = OPEN - 49 * HOUR,
    actor = 'Anna'
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]))
    }
    static now() {
      return now
    }
  }
  const h = setup(true, [], Clock),
    a = h.api
  const kv = new Map(),
    expiry = new Map()
  const originalRedis = a.redis,
    originalEval = a.redisEval
  const get = (key) => {
    if ((expiry.get(key) ?? Infinity) <= now) kv.delete(key)
    return kv.get(key) ?? null
  }
  a.process = { env: { VERCEL_ENV: 'production', QSTASH_TOKEN: 'integration-test-only' } }
  a.redis = async (commands) =>
    Promise.all(
      commands.map(async ([cmd, key, ...args]) => {
        if (cmd === 'GET') return get(key)
        if (cmd === 'SET') {
          if (args.includes('NX') && get(key) !== null) return null
          kv.set(key, args[0])
          const px = args.indexOf('PX')
          if (px >= 0) expiry.set(key, now + Number(args[px + 1]))
          return 'OK'
        }
        if (cmd === 'HSET') {
          if (!h.hashes.has(key)) h.hashes.set(key, new Map())
          for (let i = 0; i < args.length; i += 2) h.hashes.get(key).set(args[i], args[i + 1])
          return 1
        }
        if (cmd === 'HDEL') return Number(h.hashes.get(key)?.delete(args[0]))
        return (await originalRedis([[cmd, key, ...args]]))[0]
      }),
    )
  a.redisEval = async (script, keys, args) => {
    if (script.includes('market-engine-cas')) {
      if ((get(keys[0]) ?? '') !== args[0] || (get(keys[1]) ?? '') !== args[2]) return 0
      kv.set(keys[0], args[1])
      return 1
    }
    if (
      script.includes('market-notification-cas') ||
      (keys[0] === 'market:config' && args.length === 2)
    ) {
      if ((get(keys[0]) ?? '') !== args[0]) return 0
      kv.set(keys[0], args[1])
      return 1
    }
    if (script.includes('MGET')) return keys.map((key) => get(key) ?? false)
    if (keys[0]?.startsWith('market:history:')) {
      if (keys.some((key, i) => (get(key) ?? '') !== args[i * 3])) return 0
      keys.forEach((key, i) => {
        kv.set(key, args[i * 3 + 1])
        expiry.set(key, Number(args[i * 3 + 2]) * 1000)
      })
      return 1
    }
    return originalEval(script, keys, args)
  }
  const users = [
    { name: 'Anna', notify: {}, devices: { one: { push: { endpoint: 'test:anna', keys: {} } } } },
    {
      name: 'Mathias',
      notify: {},
      devices: { one: { push: { endpoint: 'test:mathias', keys: {} } } },
    },
    {
      name: 'Muted',
      notify: { market: false },
      devices: { one: { push: { endpoint: 'test:muted', keys: {} } } },
    },
    {
      name: 'Inactive',
      notify: {},
      deactivatedAt: '2026-01-01',
      devices: { one: { push: { endpoint: 'test:inactive', keys: {} } } },
    },
  ]
  Object.assign(a, {
    defineEventHandler: (f) => f,
    setHeader: () => {},
    readBody: async (event) => event.body,
    getQuery: (event) => event.query ?? {},
    getHeader: (event, key) => event.headers?.[key],
    getRouterParam: (event, key) => event[key],
    requireAdmin: (event) => {
      if (!event.admin) throw Object.assign(Error('Admin'), { statusCode: 401 })
    },
    economyUser: async () => ({ user: users.find((u) => u.name === actor) }),
    readToken: () => 'test-session',
    userForToken: async () => ({ user: users.find((u) => u.name === actor) }),
    listUsers: async () => users,
    findUser: async (name) => {
      const user = users.find((u) => a.nameKey(u.name) === a.nameKey(name))
      return user ? { key: a.nameKey(name), user } : undefined
    },
    updateUser: async (key, update) => update(users.find((u) => a.nameKey(u.name) === key)),
    allSubs: async () => users.map((u) => u.devices.one.push),
    publicPushPrefs: async () => ({}),
    removeSub: async () => {},
    recordOperation: async () => {},
  })
  h.load('shared/utils/notify.ts')
  h.load('server/utils/badge-push.ts')
  const pushes = [],
    requests = [],
    badgeSyncs = []
  a.sendPush = async (subs, message, options) => {
    assert.equal(options.strict, true)
    pushes.push({
      endpoints: Array.from(subs, (s) => s.endpoint),
      message,
      at: new Clock().toISOString(),
    })
    return []
  }
  a.$fetch = async (url, options) => {
    requests.push({ url, ...options })
    return {}
  }
  a.syncBadgesLater = async (_event, names) => {
    for (const name of names) {
      await a.syncEconomy(name, EMPTY)
      badgeSyncs.push(name)
    }
  }
  const engine = h.load('server/domains/market/market-engine.ts')
  const catalogue = h.load('server/data/market-companies.ts').INITIAL_MARKET_COMPANIES
  const routes = Object.fromEntries(
    Object.entries({
      admin: 'server/api/admin/market.put.ts',
      market: 'server/api/market/index.get.ts',
      quote: 'server/api/market/quote.post.ts',
      trade: 'server/api/market/trade.post.ts',
      account: 'server/api/market/account.get.ts',
      performance: 'server/api/market/performance.get.ts',
      portfolios: 'server/api/market/portfolios.get.ts',
      alarms: 'server/api/market/alerts.get.ts',
      createAlarm: 'server/api/market/alerts.post.ts',
      cron: 'server/api/cron/market.post.ts',
      launch: 'server/api/cron/market-push.post.ts',
    }).map(([key, file]) => [key, h.load(file).default]),
  )
  const call = async (key, event = {}) => {
    const background = []
    const result = await routes[key]({ ...event, waitUntil: (job) => background.push(job) })
    await Promise.all(background)
    return result
  }
  const auth = (purpose) =>
    'Bearer ' + createHmac('sha256', 'integration-test-only').update(purpose).digest('hex')
  const cron = () => call('cron', { headers: { authorization: auth('market-engine-schedule-v1') } })
  const launch = (kind) =>
    call('launch', {
      headers: { authorization: auth('market-launch-push-v1') },
      body: { opensAt: new Date(OPEN).toISOString(), kind },
    })
  return {
    ...h,
    a,
    kv,
    expiry,
    users,
    pushes,
    requests,
    badgeSyncs,
    engine,
    catalogue,
    call,
    cron,
    launch,
    time: (value) => {
      now = typeof value === 'string' ? Date.parse(value) : value
    },
    actor: (value) => {
      actor = value
    },
  }
}

test('complete 24-company launch, trading, portfolio, badge, alert, overnight and restart journey', async (t) => {
  const h = integratedMarket(),
    { a, call } = h
  const report = {
    date: '2026-11-30',
    mode: 'Real API handlers and algorithm; isolated simulated Redis/QStash/Web Push',
    steps: [],
  }
  const step = (name, data = {}) => {
    report.steps.push({ name, status: 'passed', ...data })
    t.diagnostic(name)
  }
  const moneyDelta = (before, after, tradeAmount) => {
    const old = new Set(before.history.map((entry) => entry.id))
    const rewards = after.history
      .filter((entry) => !old.has(entry.id) && entry.id.startsWith('badge:'))
      .reduce((sum, entry) => sum + entry.amount, 0)
    assert.equal(after.balance, before.balance + tradeAmount + rewards)
    return rewards
  }
  const trade = async (id, side, quantity, companyId = 'faxe-kondi') => {
    const quote = await call('quote', { body: { companyId, side, quantity } })
    const body = { id, side, quantity, companyId, price: quote.price, quoteAt: quote.quoteAt }
    return { quote, body, result: await call('trade', { body }) }
  }
  await assert.rejects(
    () => call('admin', { body: {} }),
    (e) => e.statusCode === 401,
  )
  const config = await call('admin', {
    admin: true,
    body: { revision: 0, opensAt: new Date(OPEN).toISOString(), companies: h.catalogue },
  })
  assert.equal(config.companies.length, 24)
  assert.equal(config.pushStatus, 'scheduled')
  assert.equal(h.requests.filter((r) => r.url.includes('/v2/publish/')).length, 4)
  assert.equal(h.pushes.length, 1)
  assert.deepEqual(h.pushes[0].endpoints.sort(), ['test:anna', 'test:mathias'])
  step(
    'Admin schedules 24 firms at 08:00 Copenhagen; announcement and four delayed jobs respect push preferences',
  )

  h.time(OPEN - 48 * HOUR)
  await h.launch('preview')
  assert.match(h.pushes.at(-1).message.title, /smugkig/)
  h.time(OPEN - 24 * HOUR)
  await h.launch('day-before')
  h.time(OPEN - HOUR)
  await h.launch('hour-before')
  h.time(OPEN - 1)
  assert.equal((await call('market')).tradingEnabled, false)
  assert.equal(await h.engine.readMarketEngine(), null)
  await assert.rejects(
    () =>
      call('trade', {
        body: { id: 'integration-before-open', companyId: 'faxe-kondi', side: 'buy', quantity: 1 },
      }),
    (e) => e.statusCode === 409,
  )
  step('24-hour and one-hour reminders; new trading blocked before the exact opening')

  h.time(OPEN)
  const seeded = a.createMarketEngine(h.catalogue, config.opensAt, 'integrated-market-3.0-v1')
  h.kv.set('market:engine:v1', JSON.stringify(seeded))
  const expectedDay = a.advanceMarketEngine(structuredClone(seeded), 720)
  const opened = await call('market')
  assert.equal(opened.tradingEnabled, true)
  assert.equal(opened.quoteAt, config.opensAt)
  for (const company of h.catalogue)
    assert.ok(Math.abs(opened.prices[company.id] - company.initialPrice) < 1e-9)
  await h.launch('opened')
  await h.launch('opened')
  assert.equal(h.pushes.filter((p) => p.message.tag.includes('opened')).length, 1)
  assert.equal(JSON.stringify(opened).includes('openingSeed'), false)
  step(
    '08:00 opening publishes all 24 start prices; opening push is once-only; RNG state stays private',
  )

  await a.mutateEconomy('Anna', (wallet) => {
    wallet.balance = 10000
    wallet.peakBalance = 10000
    wallet.claims.welcome = true
  })
  await a.syncEconomy('Anna', EMPTY)
  let before = structuredClone(await a.readEconomy('Anna'))
  const preview = await call('quote', {
    body: { companyId: 'faxe-kondi', side: 'buy', quantity: 10 },
  })
  assert.equal(preview.total, 200)
  assert.equal(preview.canAfford, true)
  const unaffordable = await call('quote', {
    body: { companyId: 'faxe-kondi', side: 'buy', quantity: 1000000 },
  })
  assert.equal(unaffordable.canAfford, false)
  await assert.rejects(
    () =>
      call('trade', {
        body: {
          id: 'integration-no-funds',
          companyId: 'faxe-kondi',
          side: 'buy',
          quantity: 1000000,
          price: unaffordable.price,
          quoteAt: unaffordable.quoteAt,
        },
      }),
    (e) => e.statusCode === 400,
  )
  assert.equal(JSON.stringify(await a.readEconomy('Anna')), JSON.stringify(before))
  const buy = await trade('integration-first-buy', 'buy', 10)
  let after = await a.readEconomy('Anna')
  assert.equal(buy.quote.total, 200)
  assert.equal(after.market.holdings[0].quantity, 10)
  assert.equal(moneyDelta(before, after, -200), 25)
  assert.equal(after.claims['badge:market-buy'], true)
  await Promise.all(Array.from({ length: 5 }, () => call('trade', { body: buy.body })))
  assert.equal((await a.readEconomy('Anna')).market.ledger.length, 1)
  assert.equal((await a.readEconomy('Anna')).balance, after.balance)
  step(
    'Quote preview is read-only; first buy costs 200; Aktionær pays 25 once; five retries cannot spend twice',
  )

  const beforeFlow = await call('performance', { query: { range: '1h' } })
  before = structuredClone(after)
  const additional = await trade('integration-buy-3000', 'buy', 150)
  after = await a.readEconomy('Anna')
  assert.equal(additional.quote.total, 3000)
  moneyDelta(before, after, -3000)
  const afterFlow = await call('performance', { query: { range: '1h' } })
  assert.ok(Math.abs(afterFlow.totalReturn - beforeFlow.totalReturn) < 1e-9)
  assert.ok(afterFlow.series[0].points.every((point) => Math.abs(point.value - 100) < 1e-9))
  const { marketPercent } = h.load('app/utils/marketFormat.ts')
  assert.equal(marketPercent(afterFlow.totalReturn), '0 %')
  assert.equal(marketPercent(1e-12), '0 %')
  assert.equal(marketPercent(-1e-12), '0 %')
  assert.equal(marketPercent(-0.01), '-0,01 %')
  assert.equal(marketPercent(0.01), '+0,01 %')
  step('A further 3000-banana investment does not move the return graph', {
    returnPercent: afterFlow.totalReturn,
    displayedReturn: marketPercent(afterFlow.totalReturn),
  })

  before = structuredClone(after)
  const partial = await trade('integration-partial-sell', 'sell', 10)
  after = await a.readEconomy('Anna')
  assert.equal(partial.quote.total, 200)
  assert.equal(partial.quote.fee, 0)
  assert.equal(after.market.holdings[0].quantity, 150)
  assert.equal(moneyDelta(before, after, 200), 50)
  assert.equal(after.claims['badge:market-sell'], true)
  assert.equal(after.claims['badge:market-paper-hands'], true)
  step(
    'Partial sale preserves 150 shares; FIFO and zero-profit fee are correct; Solgt!/Papirhænder pay once',
  )
  const beforeOversell = JSON.stringify(after)
  await assert.rejects(
    () =>
      call('trade', {
        body: {
          ...partial.body,
          id: 'integration-oversell',
          quantity: 151,
        },
      }),
    (e) => e.statusCode === 400,
  )
  assert.equal(JSON.stringify(await a.readEconomy('Anna')), beforeOversell)
  step('Insufficient funds and overselling are rejected atomically without wallet or badge changes')

  const publicList = await call('portfolios')
  assert.equal(publicList.length, 1)
  assert.equal(publicList[0].name, 'Anna')
  assert.equal((await call('account')).ledger, undefined)
  h.actor('Mathias')
  const otherGraph = await call('performance', { query: { name: 'Anna', range: '1h' } })
  assert.equal(otherGraph.totalReturn, afterFlow.totalReturn)
  assert.ok(!(await a.readEconomy('Mathias')))
  h.actor('Anna')
  step(
    'Public portfolio and cash-flow-neutral graph work for another user without changing their wallet or exposing the ledger',
  )
  // Select a profitable position from the fixed real trajectory to exercise a nonzero FIFO fee.
  const gainCompany = h.catalogue.find(
    (c) => c.id !== 'faxe-kondi' && expectedDay[359].prices[c.id] > c.initialPrice * 1.005,
  )
  assert.ok(gainCompany, 'The deterministic test trajectory must contain a profitable firm')
  before = structuredClone(await a.readEconomy('Anna'))
  const gainBuy = await trade('integration-gain-buy', 'buy', 10, gainCompany.id)
  moneyDelta(
    before,
    await a.readEconomy('Anna'),
    -(gainBuy.result.trade.total + gainBuy.result.trade.rounding),
  )

  const firstCross = (direction) => {
    for (const company of h.catalogue) {
      const initial = company.initialPrice
      const values = expectedDay.map((tick) => tick.prices[company.id])
      const edge = direction === 'above' ? Math.max(...values) : Math.min(...values)
      const target = Math.round(((initial + edge) / 2) * 100) / 100
      if (
        direction === 'above'
          ? target > initial && target <= edge
          : target < initial && target >= edge
      )
        return {
          company,
          target,
          expected: expectedDay.find((tick) =>
            direction === 'above'
              ? tick.prices[company.id] >= target
              : tick.prices[company.id] <= target,
          ),
        }
    }
    throw Error('The fixed test trajectory has no crossing')
  }
  const alarmCases = []
  for (const direction of ['above', 'below']) {
    const chosen = firstCross(direction)
    const alarm = await call('createAlarm', {
      body: { companyId: chosen.company.id, target: chosen.target, direction: 'ignored' },
    })
    assert.equal(alarm.direction, direction)
    alarmCases.push({ ...chosen, alarm })
  }
  for (let minute = 15; minute <= 360; minute += 15) {
    h.time(OPEN + minute * MINUTE)
    await h.cron()
  }
  const midday = await call('market')
  await assert.rejects(
    () => call('trade', { body: { ...buy.body, id: 'integration-stale-quote' } }),
    (e) => e.statusCode === 409,
  )
  const marked = await call('performance', { query: { range: '7d' } })
  const record = await a.readEconomy('Anna')
  const nav =
    record.market.holdings.reduce(
      (sum, holding) => sum + holding.quantity * midday.prices[holding.companyId],
      0,
    ) / record.market.performance.units
  assert.ok(Math.abs(marked.totalReturn - (nav - 100)) < 1e-8)
  step(
    '15-minute cron advances real prices/history; stale confirmation is rejected; graph matches current unit-accounted holdings',
    { middayPrice: midday.prices['faxe-kondi'], returnPercent: marked.totalReturn },
  )

  before = structuredClone(record)
  const gainSell = await trade('integration-gain-sell', 'sell', 10, gainCompany.id)
  after = await a.readEconomy('Anna')
  assert.ok(gainSell.quote.fee > 0)
  const feeOnGain = (10 * gainSell.quote.price - gainBuy.quote.total) * 0.05
  assert.ok(Math.abs(gainSell.quote.fee - feeOnGain) < 1e-8)
  assert.equal(gainSell.quote.total, Math.floor(10 * gainSell.quote.price - feeOnGain + 1e-9))
  moneyDelta(before, after, gainSell.quote.total)
  step(
    'A profitable sale charges exactly 5 percent of FIFO profit and rounds the net payout down',
    {
      ticker: gainCompany.ticker,
      purchase: gainBuy.quote.total,
      salePrice: gainSell.quote.price,
      fee: gainSell.quote.fee,
      payout: gainSell.quote.total,
    },
  )
  before = structuredClone(after)
  const exit = await trade('integration-sell-all', 'sell', 150)
  after = await a.readEconomy('Anna')
  const expectedFee = Math.max(0, 150 * exit.quote.price - exit.quote.basis) * 0.05
  assert.ok(Math.abs(exit.quote.fee - expectedFee) < 1e-8)
  assert.equal(exit.quote.total, Math.floor(150 * exit.quote.price - expectedFee + 1e-9))
  assert.equal(after.market.holdings.length, 0)
  moneyDelta(before, after, exit.quote.total)
  const noHoldings = await call('performance', { query: { range: '7d' } })
  assert.ok(Number.isFinite(noHoldings.totalReturn))
  assert.equal((await call('portfolios')).length, 0)
  await a.syncEconomy('Anna', EMPTY)
  assert.equal((await a.readEconomy('Anna')).balance, after.balance)
  step(
    'Full liquidation uses correct fee/rounding, removes holdings, retains return history, and cannot duplicate badge payouts',
    {
      salePrice: exit.quote.price,
      fee: exit.quote.fee,
      payout: exit.quote.total,
      wallet: after.balance,
    },
  )

  for (let minute = 375; minute <= 720; minute += 15) {
    h.time(OPEN + minute * MINUTE)
    await h.cron()
  }
  const closed = await call('market')
  assert.equal(closed.tradingEnabled, false)
  assert.equal(closed.quoteAt, new Date(OPEN + 12 * HOUR).toISOString())
  assert.equal((await call('alarms')).length, 0)
  for (const c of alarmCases) {
    const notification = h.pushes.find((push) => push.message.tag === 'market-alert-' + c.alarm.id)
    assert.ok(notification)
    assert.deepEqual(notification.endpoints, ['test:anna'])
    assert.equal(notification.message.url, '/marked/firma/' + c.company.id)
    assert.equal(h.pushes.filter((p) => p.message.tag === notification.message.tag).length, 1)
  }
  step(
    'Above/below alerts are driven by the real intraday prices, notify only the owner, and are deleted after successful send',
    {
      alarms: alarmCases.map((c) => ({
        ticker: c.company.ticker,
        direction: c.alarm.direction,
        target: c.target,
      })),
    },
  )

  const nightWallet = JSON.stringify(await a.readEconomy('Anna'))
  const frozen = JSON.stringify(await h.engine.readMarketEngine())
  h.time(OPEN + 20 * HOUR)
  await h.cron()
  const overnight = await call('market')
  assert.equal(JSON.stringify(overnight.prices), JSON.stringify(closed.prices))
  assert.equal(JSON.stringify(await h.engine.readMarketEngine()), frozen)
  for (const side of ['buy', 'sell'])
    await assert.rejects(
      () => call('trade', { body: { ...buy.body, id: 'integration-night-' + side, side } }),
      (e) => e.statusCode === 409,
    )
  assert.equal(JSON.stringify(await a.readEconomy('Anna')), nightWallet)
  step(
    'Night closure freezes prices/RNG and rejects both buys and sells without changing the wallet',
  )

  const expected = structuredClone(await h.engine.readMarketEngine())
  const expectedOpening = a.advanceMarketEngine(expected, 1440).at(-1)
  h.time(OPEN + 24 * HOUR)
  await h.cron()
  const reopened = await call('market')
  assert.equal(reopened.tradingEnabled, true)
  assert.equal(JSON.stringify(reopened.prices), JSON.stringify(expectedOpening.prices))
  const sameOpening = JSON.stringify(await h.engine.readMarketEngine())
  await h.cron()
  assert.equal(JSON.stringify(await h.engine.readMarketEngine()), sameOpening)
  assert.equal(h.pushes.filter((push) => push.message.tag.includes('market-launch-')).length, 5)
  step('Next 08:00 reopening applies the real opening algorithm once; no repeat of launch pushes')

  const backup = await h.engine.marketBackupSnapshot()
  const notificationBackup = await a.readMarketNotifications()
  const restored = integratedMarket()
  restored.time(OPEN + 24 * HOUR + 15 * MINUTE)
  restored.kv.set('market:config', JSON.stringify(backup.config))
  restored.kv.set('market:engine:v1', JSON.stringify(backup.engine))
  for (const [key, value] of Object.entries(backup.history)) restored.kv.set(key, value)
  restored.kv.set('market:notifications:v1', JSON.stringify(notificationBackup))
  for (const [key, hash] of h.hashes) restored.hashes.set(key, new Map(hash))
  const expectedResume = a.advanceMarketEngine(structuredClone(backup.engine), 1455).at(-1).prices
  const resumed = await restored.call('market')
  assert.equal(JSON.stringify(resumed.prices), JSON.stringify(expectedResume))
  assert.equal(JSON.stringify(await restored.a.readEconomy('Anna')), nightWallet)
  assert.equal(
    JSON.stringify(await restored.a.readMarketNotifications()),
    JSON.stringify(notificationBackup),
  )
  step(
    'Fresh server instance resumes from real backup blocks with identical courses, wallet and notification receipts',
  )
  report.badges = a
    .badgesFor('Anna', [], {}, { economy: { anna: a.publicEconomy(await a.readEconomy('Anna')) } })
    .filter((b) => b.earned && b.id.startsWith('market-'))
    .map((b) => ({ id: b.id, name: b.name, points: b.points }))
  report.finalWallet = (await a.readEconomy('Anna')).balance
  report.pushCount = h.pushes.length
  if (process.env.MARKET_INTEGRATION_REPORT)
    writeFileSync(process.env.MARKET_INTEGRATION_REPORT, JSON.stringify(report, null, 2) + '\n')
})
