import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { setup } from './helpers/economy-harness.mjs'

function fixture(redis = false) {
  const { api } = setup(redis, [
    'server/domains/christmas/advent-draw.ts',
    'server/domains/christmas/advent-admin.ts',
  ])
  api.structuredClone = structuredClone
  const draw = api.createAdventDraw(
    [{ name: 'Norsk', createdAt: '2026-11-01T00:00:00Z' }],
    'admin-test',
    new Date('2026-12-01T03:00:00Z'),
  )
  return { api, draw }
}

test('admin user calendars preserve saved plans and openings without writing or drawing again', () => {
  const { api, draw } = fixture()
  const wallet = api.freshEconomy()
  const planned = draw.plans.norsk[0].prize
  wallet.advent = {
    2026: {
      1: {
        day: 1,
        prize: draw.catalog['banana-single'],
        amount: 25,
        openedAt: '2026-12-01T04:30:00Z',
      },
    },
  }
  const before = JSON.stringify({ draw, wallet })
  const calendar = api.adventAdminCalendar('Norsk', draw, wallet)
  assert.equal(calendar.days.length, 24)
  assert.equal(calendar.days[0].opening.openedAt, wallet.advent[2026][1].openedAt)
  assert.equal(calendar.days[0].prize.title, wallet.advent[2026][1].prize.title)
  assert.equal(calendar.days[1].prize.title, draw.plans.norsk[1].prize.title)
  assert.equal(calendar.days[1].opening, null)
  assert.ok(planned)
  const late = api.adventAdminCalendar('Sen bruger', draw, null)
  const repeated = api.adventAdminCalendar('Sen bruger', draw, null)
  assert.equal(JSON.stringify(late), JSON.stringify(repeated))
  assert.equal(late.days.length, 24)
  assert.ok(late.days.every((day) => day.prize && !day.opening))
  assert.equal(JSON.stringify({ draw, wallet }), before)
  assert.equal(
    api.adventAdminCalendar('Norsk', undefined).days.filter((day) => day.prize).length,
    0,
  )
  const users = api.adventAdminUsers(draw, { norsk: wallet }, [
    { name: 'Norsk' },
    { name: 'Anna', deactivatedAt: '2026-11-30' },
  ])
  assert.equal(users.find((u) => u.name === 'Norsk').opened, 1)
  assert.equal(users.at(-1).name, 'Anna')
})

test('calendar totals count actual payouts, pending bonuses and losses but exclude gifts for friends', () => {
  const { api, draw } = fixture()
  assert.equal(draw.catalog.santa.amount, 1000)
  const rewards = ['elf', 'santa', 'mix-max', 'friend-gift', 'banana-single']
  draw.plans.norsk = rewards.map((reward, i) => ({
    day: i + 1,
    published: true,
    prize: draw.catalog[reward],
    ...(i === 4 ? { extras: [draw.catalog['banana-single']] } : {}),
  }))
  const wallet = api.freshEconomy()
  wallet.advent = {
    2026: {
      1: {
        day: 1,
        prize: draw.catalog.elf,
        amount: -10,
        openedAt: '2026-12-01T04:30:00Z',
      },
    },
  }
  const before = JSON.stringify({ draw, wallet })
  const calendar = api.adventAdminCalendar('Norsk', draw, wallet)
  assert.equal(calendar.bananas.received, -10)
  assert.equal(calendar.bananas.remaining, 1300)
  assert.equal(calendar.bananas.total, 1290)
  assert.equal(calendar.days[4].extras.length, 1)
  assert.equal(JSON.stringify({ draw, wallet }), before)
  assert.equal(api.adventAdminCalendar('Norsk', undefined).bananas.total, 0)
})

test('individual calendar API authenticates before reads and exposes no random seed or other calendars', async () => {
  const { api, draw } = fixture()
  let allowed = false,
    reads = 0
  const headers = {},
    exports = {}
  vm.runInNewContext(
    ts.transpileModule(readFileSync('server/api/admin/advent/user.get.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      ...api,
      exports,
      defineEventHandler: (fn) => fn,
      requireAdmin() {
        if (!allowed) throw Object.assign(Error('Admin'), { statusCode: 401 })
      },
      setHeader: (_event, key, value) => {
        headers[key] = value
      },
      getQuery: (event) => event.query,
      listUsers: async () => {
        reads++
        return [{ name: 'Norsk' }]
      },
      readAdventDraw: async () => {
        reads++
        return draw
      },
      readEconomy: async (name) => {
        reads++
        assert.equal(name, 'Norsk')
        return api.freshEconomy()
      },
    },
  )
  await assert.rejects(() => exports.default({ query: { name: 'Norsk' } }), { statusCode: 401 })
  assert.equal(reads, 0)
  allowed = true
  await assert.rejects(() => exports.default({ query: { name: [] } }), { statusCode: 400 })
  assert.equal(reads, 0)
  const result = await exports.default({ query: { name: 'norsk' } })
  assert.equal(result.name, 'Norsk')
  assert.equal(result.days.length, 24)
  assert.equal(result.seed, undefined)
  assert.equal(result.plans, undefined)
  assert.equal(headers['Cache-Control'], 'no-store')
})

test('admin physical overview preserves legacy bundled finds, including all fourteen prizes', () => {
  const { api, draw } = fixture()
  // Legacy stored draws remain readable even though new draws never bundle prizes.
  draw.awards = [
    ...Array(5).fill('mix-max'),
    'red-wine',
    'white-wine',
    'cycling-bottle',
    'cycling-bottle',
    'faxe-kondi',
    'faxe-kondi',
    'vampiri',
    'juleskum',
    'rta-mug',
  ].map((reward) => ({ reward, winner: 'Norsk', day: 24 }))
  const physical = draw.awards.filter((a) => draw.catalog[a.reward].kind === 'physical')
  const opening = {
    day: 24,
    openedAt: '2026-12-24T03:01:00Z',
    amount: 0,
    prize: draw.catalog['banana-single'],
    extras: physical.map((award) => draw.catalog[award.reward]),
  }
  const wallets = { norsk: { advent: { 2026: { 24: opening } } } }
  const before = JSON.stringify({ draw, wallets })
  const entries = api.adventPhysicalWinners(draw, wallets)
  assert.equal(entries.length, 14)
  assert.equal(new Set(entries.map((entry) => entry.id)).size, 14)
  assert.ok(entries.every((entry) => entry.winner === 'Norsk' && entry.day === 24))
  assert.ok(entries.every((entry) => entry.openedAt === opening.openedAt))
  assert.equal(entries.filter((entry) => entry.prize.reward === 'mix-max').length, 5)
  assert.equal(entries.filter((entry) => entry.prize.reward === 'cycling-bottle').length, 2)
  assert.equal(entries.filter((entry) => entry.prize.reward === 'faxe-kondi').length, 2)
  assert.equal(entries.filter((entry) => entry.prize.reward === 'vampiri').length, 1)
  assert.equal(entries.filter((entry) => entry.prize.reward === 'juleskum').length, 1)
  assert.equal(entries.filter((entry) => entry.prize.reward === 'rta-mug').length, 1)
  assert.equal(JSON.stringify({ draw, wallets }), before)
})

for (const redis of [false, true])
  test(`individual prize deliveries survive concurrent edits and can be corrected (${redis ? 'Redis' : 'local'})`, async () => {
    const { api: a, draw } = fixture(redis)
    for (const award of draw.awards) award.day = 24
    const physical = a.adventPhysicalWinners(draw, {})
    await a.mutateEconomy('Norsk', (wallet) => {
      wallet.advent = {
        2026: {
          24: {
            day: 24,
            openedAt: '2026-12-24T03:00:00Z',
            amount: 0,
            prize: draw.catalog['banana-single'],
            extras: physical.map((row) => row.prize),
            fulfilment: 'pending',
          },
        },
      }
    })
    const before = await a.readEconomy('Norsk')
    const stamp = new Date('2026-12-24T10:00:00Z')
    await Promise.all(
      physical
        .slice(0, 2)
        .map((row) =>
          a.mutateEconomy('Norsk', (wallet) =>
            a.setAdventPrizeDelivery(wallet, draw, row.id, true, stamp),
          ),
        ),
    )
    let wallet = await a.readEconomy('Norsk')
    assert.equal(Object.keys(wallet.advent[2026][24].deliveries).length, 2)
    assert.equal(wallet.advent[2026][24].fulfilment, 'pending')
    await a.mutateEconomy('Norsk', (wallet) =>
      a.setAdventPrizeDelivery(wallet, draw, physical[0].id, true, new Date('2026-12-25')),
    )
    wallet = await a.readEconomy('Norsk')
    assert.equal(wallet.advent[2026][24].deliveries[physical[0].id], stamp.toISOString())
    await Promise.all(
      physical
        .slice(2)
        .map((row) =>
          a.mutateEconomy('Norsk', (wallet) =>
            a.setAdventPrizeDelivery(wallet, draw, row.id, true, stamp),
          ),
        ),
    )
    wallet = await a.readEconomy('Norsk')
    assert.equal(wallet.advent[2026][24].fulfilment, 'delivered')
    await a.mutateEconomy('Norsk', (wallet) =>
      a.setAdventPrizeDelivery(wallet, draw, physical[0].id, false, stamp),
    )
    wallet = await a.readEconomy('Norsk')
    const rows = a.adventPhysicalWinners(draw, { norsk: wallet })
    assert.equal(rows.filter((row) => row.deliveredAt).length, physical.length - 1)
    assert.equal(wallet.advent[2026][24].fulfilment, 'pending')
    assert.equal(wallet.balance, before.balance)
    assert.equal(JSON.stringify(wallet.history), JSON.stringify(before.history))
    assert.throws(() => a.setAdventPrizeDelivery(wallet, draw, '2026:999', true), {
      statusCode: 404,
    })
    assert.throws(() => a.setAdventPrizeDelivery({ advent: {} }, draw, physical[0].id, true), {
      statusCode: 409,
    })
  })

test('delivery endpoint authenticates first, validates input and derives the winner from the private draw', async () => {
  const { api, draw } = fixture()
  const prize = api.adventPhysicalWinners(draw, {})[0]
  const wallet = {
    advent: {
      2026: {
        [prize.day]: { day: prize.day, openedAt: '2026-12-24T03:00:00Z', prize: prize.prize },
      },
    },
  }
  let allowed = false,
    body = { id: prize.id, delivered: true, winner: 'Mathias' },
    reads = 0,
    owner,
    writes = 0
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(readFileSync('server/api/admin/advent/delivery.post.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      exports,
      ...api,
      defineEventHandler: (fn) => fn,
      requireAdmin() {
        if (!allowed) throw Object.assign(Error('Admin'), { statusCode: 401 })
      },
      setHeader() {},
      readBody: async () => {
        reads++
        return body
      },
      readAdventDraw: async () => draw,
      mutateEconomy: async (name, fn) => {
        owner = name
        fn(wallet)
        writes++
        return { record: wallet }
      },
    },
  )
  await assert.rejects(() => exports.default({}), { statusCode: 401 })
  assert.equal(reads, 0)
  allowed = true
  body.delivered = 'yes'
  await assert.rejects(() => exports.default({}), { statusCode: 400 })
  assert.equal(writes, 0)
  body.delivered = true
  const result = await exports.default({})
  assert.equal(owner, 'Norsk')
  assert.ok(result.deliveredAt)
  assert.equal(writes, 1)
})

test('admin distinguishes assigned prizes from found prizes and never invents winners before the draw', () => {
  const { api, draw } = fixture()
  assert.equal(api.adventPhysicalWinners(undefined, {}).length, 0)
  const unopened = api.adventPhysicalWinners(draw, {})
  assert.equal(unopened.length, 11)
  assert.ok(unopened.every((entry) => entry.openedAt === null))
  const wallets = {
    norsk: {
      advent: {
        2026: Object.fromEntries(
          Array.from({ length: 24 }, (_, i) => [
            i + 1,
            {
              prize: draw.catalog['banana-single'],
              openedAt: '2026-12-24T03:00:00Z',
            },
          ]),
        ),
      },
    },
  }
  assert.ok(api.adventPhysicalWinners(draw, wallets).every((entry) => entry.openedAt === null))
})

test('admin API authenticates before reading wallets or the draw, is uncached and omits private plans/seed', async () => {
  const { api, draw } = fixture()
  let allowed = false,
    reads = 0
  const headers = {}
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(readFileSync('server/api/admin/advent.get.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      exports,
      require: () => api,
      ...api,
      defineEventHandler: (fn) => fn,
      requireAdmin() {
        if (!allowed) throw Object.assign(Error('Admin required'), { statusCode: 401 })
      },
      setHeader: (_event, key, value) => {
        headers[key] = value
      },
      allEconomyRecords: async () => {
        reads++
        return {}
      },
      listUsers: async () => [],
      readAdventDraw: async () => {
        reads++
        return draw
      },
    },
  )
  await assert.rejects(() => exports.default({}), { statusCode: 401 })
  assert.equal(reads, 0)
  allowed = true
  const response = await exports.default({})
  assert.equal(response.physicalWinners.length, 11)
  assert.equal(headers['Cache-Control'], 'no-store')
  assert.equal(response.draw.seed, undefined)
  assert.equal(response.draw.plans, undefined)
  assert.equal(reads, 2)
})
