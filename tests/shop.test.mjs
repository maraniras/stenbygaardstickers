import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'

const OPEN = Date.parse('2026-12-20T03:00:00.000Z')
const END = Date.parse('2026-12-31T23:00:00.000Z')
function harness(redis = false) {
  let now = OPEN
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]))
    }
    static now() {
      return now
    }
  }
  const h = setup(redis, ['server/domains/economy/shop.ts'], Clock),
    a = h.api
  const user = { name: 'Anna', devices: { test: {} }, ownedFrames: [], ownedBanners: [] }
  a.updateUser = async (_key, fn) => {
    fn(user)
    return user
  }
  return {
    ...h,
    user,
    time: (n) => {
      now = n
    },
  }
}
test('three exact price tiers exclude exclusive prizes and preserve the requested assignments', () => {
  const { api: a } = harness()
  const price = (key) => a.SHOP_ITEMS.find((i) => i.key === key).basePrice
  for (const key of ['boersbaron', 'bananjack']) assert.equal(price('frames:' + key), 2000)
  for (const key of ['casino-royal', 'kursstorm']) assert.equal(price('frames:' + key), 1500)
  assert.equal(price('frames:frostklar'), 1000)
  for (const key of ['bananboersen', 'hvor-er-emil']) assert.equal(price('banners:' + key), 1250)
  for (const key of ['sticker-samling', 'bananjack-bord'])
    assert.equal(price('banners:' + key), 1000)
  assert.equal(price('banners:dybhav'), 750)
  assert.equal(
    a.SHOP_ITEMS.some((i) => i.key.includes('winner') || i.id === 'parcel-2026'),
    false,
  )
})
test('opening sale is hidden before 04:00 Copenhagen, active through Dec 31 and expires at New Year', async () => {
  const { api: a } = harness()
  const before = await a.shopView(undefined, OPEN - 1)
  assert.equal(before.open, false)
  assert.equal(before.sales.length, 0)
  assert.ok(before.items.every((i) => i.discount === 0))
  const opened = await a.shopView(undefined, OPEN)
  assert.equal(opened.open, true)
  assert.equal(opened.sales[0].name, 'Åbningsudsalg')
  assert.ok(opened.items.every((i) => i.discount === 15))
  assert.equal(opened.items.find((i) => i.id === 'dybhav').price, 638)
  assert.ok((await a.shopView(undefined, END - 1)).items.every((i) => i.discount === 15))
  assert.equal((await a.shopView(undefined, END)).sales.length, 0)
  assert.ok(opened.items.every((i) => !i.featuredOffer))
  const after = await a.shopView(undefined, END)
  assert.deepEqual(
    Array.from(
      after.items
        .filter((i) => i.discount)
        .map((i) => i.discount)
        .sort(),
    ),
    [5, 7.5],
  )
})
test('daily and weekly selections roll at Copenhagen 04:00 and use the same price at checkout', async () => {
  const h = harness()
  const a = h.api
  const monday = Date.parse('2027-03-29T02:00:00Z')
  const friday = Date.parse('2027-03-26T03:00:00Z')
  const first = await a.shopView(undefined, friday)
  const next = await a.shopView(undefined, friday + 86400000)
  const before = await a.shopView(undefined, monday - 1)
  const after = await a.shopView(undefined, monday)
  const pick = (view, kind) => view.items.find((item) => item.featuredOffer === kind)
  assert.notEqual(pick(first, 'daily').key, pick(next, 'daily').key)
  assert.equal(pick(first, 'weekly').key, pick(before, 'weekly').key)
  assert.equal(pick(first, 'weekly').offerEndsAt, new Date(monday).toISOString())
  assert.equal(before.nextChangeAt, new Date(monday).toISOString())
  assert.notEqual(pick(before, 'weekly').key, pick(after, 'weekly').key)
  const item = pick(after, 'weekly')
  assert.notEqual(item.key, pick(after, 'daily').key)
  assert.equal(item.discount, 7.5)
  assert.equal(item.price, Math.ceil(item.basePrice * 0.925))
  h.time(monday)
  await a.mutateEconomy('Anna', (record) => {
    record.balance = 5000
  })
  const { purchase } = await a.buyShopItem(h.user, {
    key: item.key,
    price: item.price,
    requestId: 'weekly-offer-123456',
  })
  assert.equal(purchase.price, item.price)
  assert.equal((await a.shopView(h.user)).items.find((i) => i.key === item.key).owned, true)
})
test('category, tier and item targets combine correctly; best active discount wins without stacking', () => {
  const { api: a } = harness(),
    c = a.defaultShopConfig(),
    item = a.SHOP_ITEMS.find((i) => i.key === 'frames:casino-royal')
  const add = (id, percent, targets, changes = {}) =>
    c.offers.push({
      id,
      name: id,
      percent,
      targets,
      saleId: null,
      startsAt: c.opensAt,
      endsAt: c.sales[0].endsAt,
      ...changes,
    })
  add('tier', 20, [{ kind: 'tier', category: 'frames', prices: [1000, 1500] }])
  add('item', 30, [{ kind: 'item', key: item.key }])
  add('future', 90, [{ kind: 'category', category: 'frames' }], {
    startsAt: new Date(OPEN + 60000).toISOString(),
  })
  assert.equal(a.shopItemPrice(item, c, OPEN).price, 1050)
  assert.equal(
    a.shopItemPrice(
      a.SHOP_ITEMS.find((i) => i.id === 'boersbaron'),
      c,
      OPEN,
    ).discount,
    15,
  )
  assert.equal(
    a.shopItemPrice(
      a.SHOP_ITEMS.find((i) => i.id === 'frostklar'),
      c,
      OPEN,
    ).discount,
    20,
  )
  assert.equal(
    a.shopItemPrice(
      a.SHOP_ITEMS.find((i) => i.id === 'dybhav'),
      c,
      OPEN,
    ).discount,
    15,
  )
  c.sales[0].startsAt = new Date(OPEN + 120000).toISOString()
  assert.equal(
    a.shopItemPrice(
      a.SHOP_ITEMS.find((i) => i.id === 'dybhav'),
      c,
      OPEN,
    ).discount,
    0,
  )
})
test('countdowns switch days/hours/minutes at exact thresholds; sorting is descending without mutating input', () => {
  const { api: a } = harness()
  for (const [ms, label] of [
    [24 * 86400000, '24 dage'],
    [48 * 3600000, '2 dage'],
    [48 * 3600000 - 1, '48 timer'],
    [3600000, '1 timer'],
    [3599999, '60 min.'],
    [1, '1 min.'],
    [0, ''],
  ])
    assert.equal(a.shopCountdown(new Date(OPEN + ms).toISOString(), OPEN), label)
  const items = [
    { name: 'B', price: 1000, basePrice: 1000 },
    { name: 'A', price: 2000, basePrice: 2000 },
  ]
  assert.equal(a.sortShopItems(items)[0].name, 'A')
  assert.equal(items[0].name, 'B')
})
test('admin validation inherits sale dates, rejects invalid targets and prevents stale saves', async () => {
  const { api: a } = harness(),
    config = a.defaultShopConfig()
  const cleaned = a.cleanShopConfig(
    { ...config, offers: [{ ...config.offers[0], startsAt: 'invalid', endsAt: 'invalid' }] },
    1,
  )
  assert.equal(cleaned.offers[0].startsAt, config.sales[0].startsAt)
  for (const patch of [
    { percent: 0 },
    { percent: 100 },
    { percent: 15.5 },
    { saleId: 'missing' },
    { targets: [] },
    { targets: [{ kind: 'item', key: 'frames:doomsday-winner' }] },
    { targets: [{ kind: 'tier', category: 'frames', prices: [750] }] },
  ])
    assert.throws(() =>
      a.cleanShopConfig({ ...config, offers: [{ ...config.offers[0], ...patch }] }, 1),
    )
  const first = await a.saveShopConfig(config)
  assert.equal(first.revision, 1)
  await assert.rejects(a.saveShopConfig(config), (e) => e.statusCode === 409)
})
for (const redis of [false, true]) {
  test(`purchase debits once across retries/concurrency, grants ownership and persists privately (${redis ? 'Redis CAS' : 'local'})`, async () => {
    const h = harness(redis),
      a = h.api
    await a.mutateEconomy('Anna', (r) => {
      r.balance = 5000
    })
    const body = { key: 'frames:boersbaron', price: 1700, requestId: 'shop-request-123456' }
    const results = await Promise.all([a.buyShopItem(h.user, body), a.buyShopItem(h.user, body)])
    assert.equal(results.filter((r) => !r.repeated).length, 1)
    let wallet = await a.readEconomy('Anna')
    assert.equal(wallet.balance, 3300)
    assert.equal(wallet.history.filter((t) => t.id === 'shop:frames:boersbaron').length, 1)
    assert.ok(h.user.ownedFrames.includes('boersbaron'))
    assert.ok((await a.shopView(h.user)).items.find((i) => i.key === body.key).owned)
    assert.equal('shopPurchases' in a.publicEconomy(wallet), false)
    h.time(END + 1)
    assert.equal((await a.buyShopItem(h.user, body, END + 1)).repeated, true)
    wallet = await a.readEconomy('Anna')
    assert.equal(wallet.balance, 3300)
  })
  test(`rejected early, stale-price, forged-prize and unaffordable purchases leave balance intact (${redis ? 'Redis CAS' : 'local'})`, async () => {
    const h = harness(redis),
      a = h.api
    await a.mutateEconomy('Anna', (r) => {
      r.balance = 500
    })
    const body = { key: 'banners:dybhav', price: 638, requestId: 'shop-request-123456' }
    await assert.rejects(a.buyShopItem(h.user, body, OPEN - 1), (e) => e.statusCode === 409)
    await assert.rejects(a.buyShopItem(h.user, { ...body, price: 0 }), (e) => e.statusCode === 409)
    await assert.rejects(
      a.buyShopItem(h.user, { ...body, key: 'frames:original-winner' }),
      (e) => e.statusCode === 400,
    )
    await assert.rejects(a.buyShopItem(h.user, body), (e) => e.statusCode === 400)
    assert.equal((await a.readEconomy('Anna')).balance, 500)
  })
}
test('an interrupted profile grant is recovered from the paid wallet receipt without a second debit', async () => {
  const h = harness(),
    a = h.api
  await a.mutateEconomy('Anna', (r) => {
    r.balance = 2000
  })
  const update = a.updateUser
  a.updateUser = async () => {
    throw Error('profile unavailable')
  }
  const body = { key: 'banners:dybhav', price: 638, requestId: 'shop-recovery-12345' }
  await assert.rejects(a.buyShopItem(h.user, body))
  assert.equal((await a.readEconomy('Anna')).balance, 1362)
  a.updateUser = update
  await a.syncShopPurchases('Anna')
  assert.ok(h.user.ownedBanners.includes('dybhav'))
  assert.equal((await a.buyShopItem(h.user, body)).repeated, true)
  assert.equal((await a.readEconomy('Anna')).balance, 1362)
})
