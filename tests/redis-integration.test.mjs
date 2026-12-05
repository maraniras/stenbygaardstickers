import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setup } from './helpers/economy-harness.mjs'
import { startTestRedis, connectRedis } from './helpers/real-redis.mjs'

test('real Redis executes account Lua, concurrent credits, deadline guards, journal pages and encrypted archives', async (t) => {
  const server = await startTestRedis()
  if (!server) {
    t.skip('Set REDIS_TEST_SERVER on Windows; CI requires real Redis')
    return
  }
  const client = await connectRedis(server.port),
    prefix = `test:${randomUUID()}:`
  t.after(async () => {
    const keys = await client.command(['KEYS', `${prefix}*`])
    if (keys.length) await client.command(['DEL', ...keys])
    client.close()
    await server.stop()
  })
  function harness() {
    const h = setup(true, [
      'server/domains/economy/admin-grants.ts',
      'server/domains/casino/roulette.ts',
      'server/domains/economy/journal.ts',
      'server/utils/users.ts',
      'server/domains/platform/notification-outbox.ts',
      'server/domains/economy/effects.ts',
      'server/domains/market/market-engine.ts',
    ])
    h.api.redis = async (commands) =>
      Promise.all(
        commands.map(([command, key, ...args]) => client.command([command, prefix + key, ...args])),
      )
    h.api.redisEval = (script, keys, args) =>
      client.command(['EVAL', script, keys.length, ...keys.map((k) => prefix + k), ...args])
    h.api.gameSecret = async () => 'isolated-test-secret'
    h.api.blobEnabled = false
    h.api.blobFolder = ''
    return h
  }
  const first = harness(),
    second = harness(),
    a = first.api,
    b = second.api
  const grant = a.validateBananaGrant({
    id: 'redis-integration-grant',
    amount: 500,
    reason: 'Test',
  })
  await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      (i % 2 ? a : b).mutateEconomy('Test', (r) => a.applyBananaGrant(r, grant)),
    ),
  )
  assert.equal((await a.readEconomy('Test')).balance, 500)
  assert.equal((await a.economyJournal('Test')).length, 1)
  await a.mutateEconomy('Test', (r) => {
    r.market = { favorites: [], holdings: [], history: [] }
    r.advent = { secret: {} }
  })
  const part = await a.readEconomySlice('Test', ['market', 'balance'])
  assert.ok(Array.isArray(part.market.holdings))
  assert.ok(Array.isArray(part.market.history))
  assert.equal(part.advent, undefined)
  const before = JSON.stringify(await a.readEconomy('Test'))
  await assert.rejects(
    a.mutateEconomy('Test', (r) => a.creditBananas(r, 'never', 999, 'No'), {
      before: Date.now() - 1,
    }),
    (e) => e.statusCode === 409,
  )
  assert.equal(JSON.stringify(await a.readEconomy('Test')), before)
  assert.equal(
    (await a.economyJournal('Test')).some((t) => t.id === 'never'),
    false,
  )
  const old = new Date(Date.now() - 120 * 86400000)
  for (let batch = 0; batch < 3; batch++)
    await a.mutateEconomy('Test', (r) => {
      for (let i = 0; i < 100; i++)
        a.creditBananas(
          r,
          `old-${batch}-${i}`,
          1,
          `Historik ${i}`,
          new Date(old.getTime() + batch * 100 + i),
        )
    })
  const page = await a.readJournalPage('Test', { limit: 100 })
  assert.equal(page.history.length, 100)
  assert.equal(page.total, 301)
  const page2 = await a.readJournalPage('Test', { limit: 100, cursor: page.nextCursor })
  assert.equal(
    page2.history.some((t) => page.history.some((p) => p.id === t.id)),
    false,
  )
  const result = await a.archiveJournal('Test', {})
  assert.equal(result.archived, 300)
  assert.equal((await a.economyJournal('Test')).length, 301)
  const archivedPage = await a.readJournalPage('Test', { limit: 100, cursor: page.nextCursor })
  assert.deepEqual(
    JSON.parse(JSON.stringify(archivedPage.history)),
    JSON.parse(JSON.stringify(page2.history)),
  )
  const envelope = await client.command(['HGET', prefix + 'economy', 'test'])
  assert.equal(
    JSON.parse(envelope).history.some((t) => t.id === 'old-0-0'),
    false,
    'old full rows leave the recent-history wallet',
  )
  const otherPrefix = `other:${randomUUID()}:`
  assert.equal(await client.command(['HGET', otherPrefix + 'economy', 'test']), null)
  await t.test(
    'badge balance migration and the next earned tier are atomic across real Redis writers',
    async () => {
      const legacy = a.freshEconomy()
      delete legacy.badgeBalance
      legacy.balance = legacy.peakBalance = 500
      legacy.claims.welcome = true
      legacy.jackStats = {
        ...a.emptyJackStats(),
        rounds: 499,
        countedSequence: 499,
        naturalStreak: 0,
      }
      await client.command(['HSET', prefix + 'economy', 'legacy-balance', JSON.stringify(legacy)])
      const context = { stickers: [], ratings: {}, comments: {} }
      await Promise.all(
        Array.from({ length: 8 }, (_, i) => {
          const writer = i % 2 ? a : b
          return writer.mutateEconomy('Legacy-Balance', (record) => {
            if (!record.claims['next-round']) {
              record.jackStats.rounds++
              record.claims['next-round'] = true
            }
            writer.settleEconomy(record, 'Legacy-Balance', context)
          })
        }),
      )
      const saved = await a.readEconomy('Legacy-Balance')
      assert.equal(saved.badgeBalance.bonus, 3)
      assert.equal(saved.balance, 650)
      assert.equal(saved.jackStats.rounds, 500)
      assert.equal(saved.history.filter((t) => t.id === 'badge:jack-rounds:5').length, 1)
      assert.equal(
        (await a.economyJournal('Legacy-Balance')).filter((t) => t.id === 'badge:jack-rounds:5')
          .length,
        1,
      )
      const projected = JSON.parse(
        await client.command(['HGET', prefix + 'economy-public', 'legacy-balance']),
      )
      assert.equal(projected.wallet.badgeBalance.bonus, 3)
    },
  )
  await t.test(
    'new achievement rewards and confirmed trades survive competing real Redis writers',
    async () => {
      const ctx = { stickers: [], ratings: {}, comments: {} }
      await a.mutateEconomy('New-Badges', (r) => {
        r.claims.welcome = true
        r.balance = r.peakBalance = 400
        r.claims['admin-grant:old'] = true
        for (let i = 0; i < 3; i++)
          a.recordCrosswordCompletion(r, String(i), new Date().toISOString())
      })
      await Promise.all(
        Array.from({ length: 8 }, (_, i) =>
          (i % 2 ? a : b).mutateEconomy('New-Badges', (r) => {
            a.applyConfirmedMarketTrade(r, {
              id: 'redis-confirmed-trade',
              companyId: 'a',
              side: 'buy',
              quantity: 1,
              price: 100,
            })
            a.settleEconomy(r, 'New-Badges', ctx)
          }),
        ),
      )
      const r = await a.readEconomy('New-Badges')
      assert.equal(r.balance, 450) // 400 - 100 buy + 25 Sugardaddy + 100 completions + 25 first buy.
      assert.equal(r.marketProgress.stats.buys, 1)
      assert.equal(r.crosswordCompletions['2'] !== undefined, true)
      for (const id of ['badge:admin-gift', 'badge:crossword-completions:1', 'badge:market-buy'])
        assert.equal((await a.economyJournal('New-Badges')).filter((t) => t.id === id).length, 1)
    },
  )
  await t.test(
    'competing real Redis market workers publish one deterministic price path and compressed history',
    async () => {
      // Eight actual trading hours, independent of the wall clock or overnight closure.
      const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
      const now = Date.parse(`${day}T15:00:00Z`)
      const config = {
        revision: 1,
        opensAt: new Date(now - 8 * 3600000).toISOString(),
        companies: [
          { id: 'a', name: 'Firma A', ticker: 'AAA', initialPrice: 10, risk: 'low', logo: null },
          { id: 'b', name: 'Firma B', ticker: 'BBB', initialPrice: 100, risk: 'high', logo: null },
        ],
      }
      await client.command(['SET', prefix + 'market:config', JSON.stringify(config)])
      const [one, two] = await Promise.all([
        a.marketSnapshot(config, now),
        b.marketSnapshot(config, now),
      ])
      assert.equal(JSON.stringify(one.prices), JSON.stringify(two.prices))
      const engine = await a.readMarketEngine()
      assert.equal(engine.minute, 480)
      const history = await a.readMarketPriceHistory(Date.parse(config.opensAt) - 1, now)
      assert.equal(history[0].points.length, 481)
      assert.equal(history[0].points.at(-1).value, one.prices[history[0].id])
      const backup = await a.marketBackupSnapshot()
      assert.ok(Object.keys(backup.history).length >= 3)
      assert.equal(backup.engine.minute, 480)
    },
  )
  await t.test(
    'accepted wagers and payouts commit exactly once across concurrent writers',
    async () => {
      const initial = (await a.readEconomy('Test')).balance,
        start = new Date((Math.floor(Date.now() / 30000) + 1) * 30000),
        round = a.rouletteRoundId(start)
      const request = a.cleanRouletteRequest({
        id: 'integration-roulette-once',
        round,
        revision: 0,
        bets: [{ spot: `n:${a.rouletteNumber(round, 'isolated-test-secret')}`, amount: 50 }],
      })
      await Promise.all(
        Array.from({ length: 8 }, () =>
          a.mutateEconomy('Test', (r) => a.placeRouletteBets(r, request, start), {
            before: a.rouletteLocksAt(round),
          }),
        ),
      )
      assert.equal((await a.readEconomy('Test')).balance, initial - 50)
      const NativeDate = a.Date,
        clock = start.getTime() + 26000
      a.Date = class extends Date {
        constructor(...args) {
          super(...(args.length ? args : [clock]))
        }
        static now() {
          return clock
        }
      }
      try {
        await Promise.all(Array.from({ length: 8 }, () => a.mutateEconomy('Test', () => {})))
      } finally {
        a.Date = NativeDate
      }
      const settled = await a.readEconomy('Test')
      assert.equal(settled.balance, initial + 1750)
      assert.equal(settled.rouletteGame.stats.rounds, 1)
      assert.equal(settled.rouletteGame.history.length, 1)
    },
  )
  await t.test(
    'user state and pending notification share the real user CAS; failures remain retryable',
    async () => {
      await client.command([
        'HSET',
        prefix + 'users',
        'test',
        JSON.stringify({
          name: 'Test',
          createdAt: new Date().toISOString(),
          devices: {},
          badgeKeys: [],
        }),
      ])
      const now = new Date(),
        message = { title: 'Ny badge', body: 'Test', url: '/praemier', tag: 'test-badge' }
      await a.updateUser('test', (user) => {
        user.badgeKeys = ['earned']
        a.queueUserNotifications(user, [{ type: 'badges', message }], now)
      })
      let user = JSON.parse(await client.command(['HGET', prefix + 'users', 'test']))
      assert.equal(user.badgeKeys[0], 'earned')
      assert.equal(Object.keys(user.pendingNotifications).length, 1)
      await a.drainUserNotifications(
        'test',
        async () => {
          throw Error('temporary network failure')
        },
        now,
      )
      user = JSON.parse(await client.command(['HGET', prefix + 'users', 'test']))
      assert.equal(Object.keys(user.pendingNotifications).length, 1)
      let deliveries = 0
      const later = new Date(now.getTime() + 61000)
      await Promise.all([
        a.drainUserNotifications(
          'test',
          async () => {
            deliveries++
          },
          later,
        ),
        b.drainUserNotifications(
          'test',
          async () => {
            deliveries++
          },
          later,
        ),
      ])
      assert.equal(deliveries, 1)
      user = JSON.parse(await client.command(['HGET', prefix + 'users', 'test']))
      assert.equal(Object.keys(user.pendingNotifications).length, 0)
      const pending = await a.pendingEconomyEffects(),
        revision = pending.test
      assert.ok(revision)
      await a.mutateEconomy('Test', (r) => a.creditBananas(r, 'new-effect', 1, 'New effect'))
      await a.acknowledgeEconomyEffect('test', revision)
      const latest = await a.pendingEconomyEffects()
      assert.notEqual(latest.test, revision)
      await a.acknowledgeEconomyEffect('test', latest.test)
      assert.equal((await a.pendingEconomyEffects()).test, undefined)
    },
  )
})
