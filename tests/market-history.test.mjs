import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import ts from 'typescript'
const require = createRequire(import.meta.url)
const DAY = 86400000,
  MINUTE = 60000
const now = Date.parse('2026-11-25T12:00:00Z')
function compile(path, context) {
  const exports = {}
  const code = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  vm.runInNewContext(`(function(exports,require){${code}\n})`, context)(exports, (id) =>
    id.includes('shared/utils/market-history')
      ? context.rules
      : id.includes('market-hours')
        ? compile('shared/utils/market-hours.ts', context)
        : id.includes('market-engine')
          ? {
              ensureMarketEngine: async () => {},
              marketHasOpened: (c, n) =>
                !!c.opensAt && Date.parse(c.opensAt) <= n && c.companies.length > 0,
            }
          : id.includes('shared/utils/market')
            ? context.marketRules
            : require(id),
  )
  return exports
}
function harness(redisEnabled = false) {
  const storage = new Map(),
    expires = new Map()
  let clock = now,
    writes = 0,
    reads = 0,
    conflicts = 0
  const live = (key) => {
    if ((expires.get(key) ?? Infinity) <= clock) {
      storage.delete(key)
      expires.delete(key)
    }
    return storage.get(key) ?? null
  }
  const context = {
    Buffer,
    redisEnabled,
    useStorage: () => ({
      getItem: async (key) => storage.get(key) ?? null,
      setItem: async (key, value) => {
        storage.set(key, value)
        writes++
      },
      getKeys: async (prefix) => [...storage.keys()].filter((key) => key.startsWith(prefix)),
      removeItem: async (key) => storage.delete(key),
    }),
    redisEval: async (script, keys, args) => {
      if (script.includes('MGET')) {
        reads++
        return keys.map((key) => live(key) ?? false)
      }
      // Redis executes this entire compare-and-set without another writer interleaving.
      if (keys.some((key, i) => (live(key) ?? '') !== args[i * 3])) {
        conflicts++
        return 0
      }
      keys.forEach((key, i) => {
        storage.set(key, args[i * 3 + 1])
        expires.set(key, Number(args[i * 3 + 2]) * 1000)
        writes++
      })
      return 1
    },
  }
  const rules = compile('shared/utils/market-history.ts', context)
  context.marketRules = compile('shared/utils/market.ts', context)
  context.rules = rules
  return {
    api: compile('server/domains/market/market-history.ts', context),
    rules,
    storage,
    expires,
    advance: (time) => {
      clock = time
    },
    counts: () => ({ writes, reads, conflicts }),
  }
}
const tick = (at, a, b) => ({ at, prices: { a, ...(b ? { b } : {}) } })

test('price history retains all 24 companies in a market tick', async () => {
  const h = harness()
  const prices = Object.fromEntries(Array.from({ length: 24 }, (_, i) => ['firm-' + i, i + 1]))
  await h.api.appendMarketPrices([{ at: now - MINUTE, prices }], now)
  const result = await h.api.readMarketPriceHistory(now - 2 * MINUTE, now)
  assert.equal(result.length, 24)
  for (const company of result) assert.equal(company.points[0].value, prices[company.id])
})
test('backup preserves every stored price rather than the sampled chart response', async () => {
  const h = harness(),
    start = now - 1000 * MINUTE
  await h.api.appendMarketPrices(
    Array.from({ length: 1000 }, (_, i) => tick(start + i * MINUTE, 10 + i)),
    now,
  )
  const backup = await h.api.marketHistoryBackup(now)
  const destination = harness()
  for (const [key, value] of Object.entries(backup)) destination.storage.set(key, value)
  const restored = await destination.api.readMarketPriceHistory(start, now, 2000)
  assert.equal(restored[0].points.length, 1000)
  assert.equal(restored[0].points[999].value, 1009)
})
for (const redis of [false, true]) {
  test(`history stores compressed daily blocks, retries idempotently, and retains the latest bucket close (${redis ? 'Redis' : 'local'})`, async () => {
    const h = harness(redis)
    const at = now - DAY
    await h.api.appendMarketPrices([tick(at, 10, 20), tick(at + MINUTE, 12, 21)], now)
    assert.equal(h.storage.size, 3)
    const minuteKey = h.rules.marketHistoryRef(h.rules.MARKET_HISTORY_LEVELS[0], at).key
    assert.ok(!h.storage.get(minuteKey).includes('companies'))
    let result = await h.api.readMarketPriceHistory(now - 2 * DAY, now)
    assert.equal(result.length, 2)
    assert.deepEqual(
      Array.from(result[0].points, (p) => p.value),
      [10, 12],
    )
    const before = h.counts().writes
    await h.api.appendMarketPrices([tick(at, 10, 20), tick(at + MINUTE, 12, 21)], now)
    assert.equal(h.counts().writes, before)
    // Age the same block into 15-minute resolution, then hourly resolution.
    h.advance(now + 8 * DAY)
    result = await h.api.readMarketPriceHistory(at - DAY, now + 8 * DAY)
    assert.deepEqual(
      Array.from(result[0].points, (p) => p.value),
      [12],
    )
    assert.equal(result[0].points[0].at, at + MINUTE)
    h.advance(now + 31 * DAY)
    result = await h.api.readMarketPriceHistory(at - DAY, now + 31 * DAY)
    assert.deepEqual(
      Array.from(result[0].points, (p) => p.value),
      [12],
    )
    h.advance(now + 366 * DAY)
    assert.equal((await h.api.readMarketPriceHistory(at - DAY, now + 366 * DAY)).length, 0)
    if (!redis) assert.equal(h.storage.size, 0)
    else assert.ok([...h.expires.values()].every((expiry) => expiry <= now + 366 * DAY))
  })
  test(`simultaneous out-of-order history writes preserve every minute (${redis ? 'Redis CAS' : 'local queue'})`, async () => {
    const h = harness(redis)
    const at = now - 60 * MINUTE
    await Promise.all(
      [2, 0, 1].map((i) => h.api.appendMarketPrices([tick(at + i * MINUTE, 10 + i)], now)),
    )
    const result = await h.api.readMarketPriceHistory(now - DAY, now)
    assert.deepEqual(
      Array.from(result[0].points, (p) => p.value),
      [10, 11, 12],
    )
    if (redis) assert.ok(h.counts().conflicts > 0)
    const values = [...h.storage]
    await assert.rejects(() => h.api.appendMarketPrices([tick(at, 999)], now), /Modstridende/)
    assert.deepEqual([...h.storage], values)
  })
}
test('history validates the entire batch before writing and never stores expired data', async () => {
  const h = harness()
  for (const bad of [
    tick(now + MINUTE, 1),
    tick(now + 1, 1),
    tick(now, 0),
    tick(now, NaN),
    { at: now, prices: {} },
    { at: now, prices: { 'bad id': 2 } },
  ]) {
    await assert.rejects(() => h.api.appendMarketPrices([tick(now - MINUTE, 5), bad], now))
    assert.equal(h.storage.size, 0)
  }
  await h.api.appendMarketPrices([tick(now - 366 * DAY, 5)], now)
  assert.equal(h.storage.size, 0)
  await assert.rejects(() => h.api.appendMarketPrices([tick(now - 2 * DAY, 1), tick(now, 2)], now))
})
test('rolling reads select each resolution at 7/30/365 days without duplicates', async () => {
  const h = harness()
  const times = [
    now - MINUTE,
    now - 7 * DAY,
    now - 7 * DAY - MINUTE,
    now - 30 * DAY,
    now - 30 * DAY - MINUTE,
    now - 365 * DAY,
    now - 365 * DAY - MINUTE,
  ]
  for (let i = 0; i < times.length; i++)
    await h.api.appendMarketPrices([tick(times[i], i + 1)], times[i])
  const result = await h.api.readMarketPriceHistory(now - 366 * DAY, now)
  assert.equal(result[0].points.length, 6)
  assert.equal(new Set(result[0].points.map((p) => p.at)).size, 6)
  assert.deepEqual(
    Array.from(result[0].points, (p) => p.value),
    [6, 5, 4, 3, 2, 1],
  )
})
test('chart transport keeps endpoints and spikes while limiting response size; block reads use one MGET', async () => {
  const h = harness(true)
  const points = Array.from({ length: 10000 }, (_, i) => ({
    at: i * MINUTE,
    value: i === 5000 ? 9999 : 100 + (i % 13),
  }))
  const compact = h.rules.compactMarketChart(points, 720)
  assert.ok(compact.length <= 720)
  assert.equal(compact[0].at, points[0].at)
  assert.equal(compact.at(-1).at, points.at(-1).at)
  assert.ok(compact.some((p) => p.value === 9999))
  assert.ok(compact.every((p, i) => i === 0 || p.at > compact[i - 1].at))
  await h.api.readMarketPriceHistory(now - 365 * DAY, now)
  assert.equal(h.counts().reads, 1)
  assert.ok(h.rules.marketHistoryRefs(now - 365 * DAY, now).length < 410)
})
test('history API hides unreleased data, gates periods, filters companies and shares cached reads', async () => {
  let calls = 0
  let config = {
    revision: 1,
    opensAt: new Date(now + DAY).toISOString(),
    companies: [{ id: 'a', ticker: 'AAA' }],
  }
  const context = {
    Date: class extends Date {
      static now() {
        return now
      }
    },
    defineEventHandler: (handler) => handler,
    setHeader: () => {},
    getQuery: (event) => event.query ?? {},
    createError: (input) => Object.assign(new Error(input.statusMessage), input),
    readMarketConfig: async () => config,
    readMarketPriceHistory: async () => {
      calls++
      return [
        { id: 'a', name: 'a', points: [{ at: now - MINUTE, value: 5 }] },
        { id: 'removed', name: 'removed', points: [] },
      ]
    },
  }
  context.marketRules = compile('shared/utils/market.ts', context)
  const handler = compile('server/api/market/history.get.ts', context).default
  assert.equal((await handler({})).length, 0)
  assert.equal(calls, 0)
  config = { ...config, opensAt: new Date(now - 2 * DAY).toISOString() }
  await assert.rejects(
    () => handler({ query: { range: '1y' } }),
    (error) => error.statusCode === 400,
  )
  const [a, b] = await Promise.all([handler({}), handler({})])
  assert.equal(calls, 1)
  assert.equal(a.length, 1)
  assert.equal(a[0].name, 'AAA')
  assert.equal(b[0].id, 'a')
  await handler({})
  assert.equal(calls, 1)
  config = { ...config, revision: 2, companies: [{ id: 'a', ticker: 'NEW' }] }
  assert.equal((await handler({}))[0].name, 'NEW')
  assert.equal(calls, 2)
})
