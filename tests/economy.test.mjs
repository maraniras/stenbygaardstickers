import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'
import ts from 'typescript'

import { setup } from './helpers/economy-harness.mjs'
const empty = { stickers: [], ratings: {}, comments: {} }
const at = (day) => new Date(`${day}T12:00:00Z`)

for (const remote of [false, true])
  test(`holiday bonus spin is idempotent and only counts one streak day (${remote ? 'Redis' : 'local'})`, async () => {
    const { api: a } = setup(remote)
    const name = 'Holiday'
    for (const day of ['2026-12-24', '2026-12-31']) {
      const previous = a.previousGameDay(day)
      await a.mutateEconomy(name, (r) =>
        a.applyWheelSpin(r, previous, name, empty, at(previous), () => 0),
      )
      const before = (await a.readEconomy(name)).stats.wheelSpins
      for (const index of [0, 1]) {
        await Promise.all(
          Array.from({ length: 8 }, () =>
            a.mutateEconomy(name, (r) =>
              a.applyWheelSpin(r, day, name, empty, at(day), () => 3500, 500, index),
            ),
          ),
        )
        const r = await a.readEconomy(name)
        assert.equal(r.stats.wheelStreak, 2)
        assert.equal(r.stats.wheelSpins, before + index + 1)
        assert.equal(r.days[day].wheelRuns.length, index + 1)
      }
      const r = await a.readEconomy(name)
      const balance = r.balance
      a.applyWheelSpin(r, day, name, empty, at(day), () => 9999, 500, 2)
      assert.equal(r.balance, balance)
      assert.equal(r.days[day].wheelRuns.length, 2)
      assert.equal(r.history.filter((t) => t.id.startsWith(`wheel:${day}`)).length, 2)
    }
  })

test('ordinary days retain one spin and legacy holiday results leave exactly one bonus spin', () => {
  const { api: a } = setup()
  const r = a.freshEconomy()
  const day = '2026-12-25'
  a.applyWheelSpin(r, day, 'Test', empty, at(day), () => 3500)
  a.applyWheelSpin(r, day, 'Test', empty, at(day), () => 9999, 500, 1)
  assert.equal(r.stats.wheelSpins, 1)
  const holiday = '2027-12-24'
  r.days[holiday] = { wheel: { prize: 1 } }
  r.stats.lastWheelDay = holiday
  r.stats.wheelStreak = 4
  a.applyWheelSpin(r, holiday, 'Test', empty, at(holiday), () => 3500, 500, 1)
  assert.equal(r.days[holiday].wheelRuns.length, 2)
  assert.equal(r.days[holiday].wheelRuns[0].prize, 1)
  assert.equal(r.stats.wheelStreak, 4)
  assert.throws(
    () => a.applyWheelSpin(r, '2027-12-31', 'Test', empty, at('2027-12-31'), () => 0, 500, 1),
    (e) => e.statusCode === 409,
  )
})

test('Danish 04:00 boundary includes 23/25-hour DST days', () => {
  const { api: a } = setup()
  for (const [time, day, reset] of [
    ['2026-10-29T02:59:59Z', '2026-10-28', '2026-10-29T03:00:00.000Z'],
    ['2026-10-29T03:00:00Z', '2026-10-29', '2026-10-30T03:00:00.000Z'],
    ['2026-03-28T03:00:00Z', '2026-03-28', '2026-03-29T02:00:00.000Z'],
    ['2026-10-24T02:00:00Z', '2026-10-24', '2026-10-25T03:00:00.000Z'],
  ]) {
    assert.equal(a.gameDay(new Date(time)), day)
    assert.equal(a.nextGameReset(new Date(time)), reset)
  }
})
test('sticker curve, exact wheel probabilities and expected value', () => {
  const { api: a } = setup()
  assert.equal(a.stickerBananas('DK', 18000), 250)
  for (const [km, value] of [
    [0, 500],
    [1000, 750],
    [2000, 1250],
    [3000, 1900],
    [4000, 2500],
    [6000, 3750],
    [8000, 5000],
    [20000, 5000],
  ])
    assert.equal(a.stickerBananas('IT', km), value)
  const counts = new Map()
  let sum = 0
  for (let i = 0; i < 10000; i++) {
    const p = a.wheelPrizeFor(i)
    counts.set(p, (counts.get(p) ?? 0) + 1)
    sum += p
  }
  assert.deepEqual([...counts.values()], [3500, 1000, 3000, 1800, 500, 150, 50])
  assert.equal(sum / 10000, 14.1)
  assert.throws(() => a.wheelPrizeFor(10000))
})
test('welcome, old badge tiers, pioneers and approved stickers settle once per person', () => {
  const { api: a } = setup()
  const r = a.freshEconomy()
  a.settleEconomy(r, 'Mathias', empty, at('2026-10-29'))
  assert.equal(r.balance, 250)
  const sticker = {
    id: 'one',
    title: 'Rom',
    date: '2026-10-19',
    lat: 41.89,
    lng: 12.49,
    city: 'Rom',
    country: 'Italien',
    countryCode: 'IT',
    placedBy: ['Mathias', 'Nicole'],
    description: 'Emil',
    media: [],
    distanceKm: 3000,
  }
  const ctx = { ...empty, stickers: [sticker] }
  a.settleEconomy(r, 'Mathias', ctx, at('2026-10-29'))
  const total = r.balance,
    count = r.history.length
  assert.equal(r.history.find((x) => x.id === 'sticker:one').amount, 1900)
  assert.equal(r.history.find((x) => x.id === 'pioneer:IT').amount, 60)
  assert.ok(
    !r.history.some((x) =>
      [
        'badge:farthest',
        'badge:north',
        'badge:south',
        'badge:favorite',
        'badge:year-2026',
      ].includes(x.id),
    ),
  )
  a.settleEconomy(r, 'Mathias', ctx, at('2026-10-30'))
  assert.equal(r.balance, total)
  assert.equal(r.history.length, count)
  const other = a.freshEconomy()
  a.settleEconomy(other, 'Nicole', ctx, at('2026-10-29'))
  assert.equal(other.history.find((x) => x.id === 'sticker:one').amount, 1900)
  a.settleEconomy(r, 'Mathias', ctx, new Date('2026-12-31T23:00:00Z'))
  assert.equal(r.history.find((x) => x.id === 'badge:year-2026').amount, 200)
  const prior = r.balance
  a.settleEconomy(r, 'Mathias', ctx, at('2027-01-02'))
  assert.equal(r.balance, prior)
})
for (const remote of [false, true])
  test(`concurrent credits and game submissions commit once (${remote ? 'Redis CAS' : 'local queue'})`, async () => {
    const { api: a } = setup(remote),
      day = '2026-10-29',
      now = at(day)
    await Promise.all(
      Array.from({ length: 8 }, () =>
        a.mutateEconomy('Test', (r) => a.settleEconomy(r, 'Test', empty, now)),
      ),
    )
    assert.equal((await a.readEconomy('test')).balance, 250)
    await Promise.all(
      Array.from({ length: 8 }, () =>
        a.mutateEconomy('Test', (r) => a.applyWheelSpin(r, day, 'Test', empty, now, () => 9999)),
      ),
    )
    let r = await a.readEconomy('test')
    assert.equal(r.balance, 1025)
    assert.equal(r.stats.wheelSpins, 1)
    assert.equal(r.stats.wheelJackpots, 1)
    assert.equal(r.history.filter((t) => t.id === `wheel:${day}`).length, 1)
    await Promise.all(
      Array.from({ length: 8 }, () =>
        a.mutateEconomy('Test', (r) =>
          a.applyCityGuess(r, day, 'correct', 'correct', 'Test', empty, now),
        ),
      ),
    )
    r = await a.readEconomy('test')
    assert.equal(r.stats.cityWins, 1)
    assert.equal(r.stats.cityFirstWins, 1)
    assert.equal(r.days[day].city.guesses.length, 1)
    assert.equal(r.balance, 1110) // 50 base + first-win 15 + first-guess 20
    assert.equal(Object.keys(await a.allEconomyRecords()).length, 1)
    const publicData = a.publicEconomy(r)
    assert.equal(publicData.history, undefined)
    assert.equal(publicData.claims, undefined)
    assert.equal(publicData.days, undefined)
  })
test('five attempts, duplicate guesses, retry, streak gaps, one banana is not a nit', () => {
  const { api: a } = setup()
  const r = a.freshEconomy(),
    day = '2026-10-29',
    now = at(day)
  for (const choice of ['a', 'a', 'b', 'c', 'd', 'correct'])
    a.applyCityGuess(r, day, choice, 'correct', 'Test', empty, now)
  assert.equal(r.days[day].city.guesses.length, 5)
  assert.equal(r.days[day].city.reward, 10)
  assert.equal(r.stats.cityLastWins, 1)
  a.applyCityGuess(r, day, 'extra', 'correct', 'Test', empty, now)
  assert.equal(r.days[day].city.guesses.length, 5)
  assert.throws(
    () => a.applyWheelSpin(r, day, 'Test', empty, at('2026-10-30')),
    (e) => e.statusCode === 409,
  )
  for (const d of ['2026-10-29', '2026-10-30', '2026-10-31'])
    a.applyWheelSpin(r, d, 'Test', empty, at(d), () => 0)
  assert.equal(r.stats.wheelStreak, 3)
  assert.equal(r.stats.bestNitStreak, 3)
  assert.ok(r.claims['badge:wheel-nits'])
  a.applyWheelSpin(r, '2026-11-02', 'Test', empty, at('2026-11-02'), () => 3500)
  assert.equal(r.stats.wheelStreak, 1)
  assert.equal(r.stats.nitStreak, 0)
  assert.equal(r.stats.bestWheelStreak, 3)
})
test('shared daily challenge: all six options avoid previous 20 days; answers hidden until finish', async () => {
  const { api: a } = setup()
  const days = []
  for (let i = 0; i < 65; i++) {
    const day = new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10)
    const challenge = await a.dailyChallenge(day)
    assert.equal(challenge.options.length, 6)
    const ids = challenge.options.map((c) => c.id)
    assert.equal(new Set(ids).size, 6)
    for (const previous of days.slice(-20)) assert.ok(!previous.some((id) => ids.includes(id)))
    days.push(ids)
    assert.equal((await a.dailyChallenge(day)).answer.id, challenge.answer.id)
  }
  const day = a.gameDay(),
    r = a.freshEconomy()
  let response = await a.dailyResponse(r, day)
  assert.equal(response.city.answer, undefined)
  assert.equal(response.city.options[0].lat, undefined)
  a.applyCityGuess(
    r,
    day,
    response.city.options[0].id,
    (await a.dailyChallenge(day)).answer.id,
    'Test',
    empty,
  )
  response = await a.dailyResponse(r, day)
  assert.equal(!!response.city.answer, response.city.finished)
})

test('finished city games reveal Danish country and flag code for wins and losses only', async () => {
  const { api: a } = setup(),
    day = a.gameDay(),
    challenge = await a.dailyChallenge(day)
  for (const won of [true, false]) {
    const r = a.freshEconomy()
    assert.equal((await a.dailyResponse(r, day)).city.answer, undefined)
    const choices = won
      ? [challenge.answer.id]
      : challenge.options.filter((c) => c.id !== challenge.answer.id).map((c) => c.id)
    for (const choice of choices)
      a.applyCityGuess(r, day, choice, challenge.answer.id, 'Test', empty)
    const response = await a.dailyResponse(r, day)
    assert.equal(response.city.finished, true)
    assert.equal(response.city.won, won)
    assert.equal(response.city.answer.countryCode, challenge.answer.id)
    assert.equal(
      response.city.answer.country,
      new Intl.DisplayNames(['da'], { type: 'region' }).of(challenge.answer.id),
    )
    assert.equal(response.city.answer.lat, undefined)
  }
})
test('new game badges use explicit rewards, wealth gives no XP and higher tiers are incremental', () => {
  const { api: a } = setup(),
    r = a.freshEconomy()
  a.settleEconomy(r, 'Test', empty)
  r.stats.cityWins = 250
  r.stats.cityFirstWins = 50
  r.stats.bestCityStreak = 100
  r.stats.wheelSpins = 365
  r.stats.bestWheelStreak = 100
  r.stats.wheelJackpots = 1
  r.stats.cityLastWins = 1
  r.stats.bestNitStreak = 3
  a.settleEconomy(r, 'Test', empty)
  const before = r.balance
  a.settleEconomy(r, 'Test', empty)
  assert.equal(r.balance, before)
  const badges = a.badgesFor('Test', [], {}, { economy: { test: a.publicEconomy(r) } })
  assert.equal(badges.find((b) => b.id === 'banana-baron').points, 0)
  assert.equal(badges.find((b) => b.id === 'city-guide').points, 15)
  assert.equal(badges.find((b) => b.id === 'city-gps').name, 'Local Legend')
  assert.equal(r.history.find((t) => t.id === 'badge:city-guide:5').amount, 200)
})
test('Preview EVAL prefixes keys only and preserves Lua/arguments', async () => {
  let sent
  const exports = {}
  const context = vm.createContext({
    exports,
    require: () => ({ cloudServicesEnabled: true }),
    process: {
      env: {
        KV_REST_API_URL: 'https://test.invalid',
        KV_REST_API_TOKEN: 'test',
        VERCEL_ENV: 'preview',
      },
    },
    $fetch: async (_url, opts) => {
      sent = opts.body
      return [{ result: 1 }]
    },
  })
  const code = ts.transpileModule(readFileSync('server/utils/redis.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText
  vm.runInContext(code, context)
  assert.equal(await exports.redisEval('lua', ['economy'], ['user', 'old', 'new']), 1)
  assert.equal(
    JSON.stringify(sent),
    JSON.stringify([['EVAL', 'lua', 1, 'dev:economy', 'user', 'old', 'new']]),
  )
})
test('equal visual wheel slots always land on the server prize, including repeated Miv slots', () => {
  const exports = {}
  const { api: a } = setup()
  const context = vm.createContext({ exports, require: () => ({ WHEEL_PRIZES: a.WHEEL_PRIZES }) })
  const code = ts.transpileModule(readFileSync('app/utils/wheel.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  vm.runInContext(code, context)
  const slots = exports.WHEEL_SLOTS
  assert.equal(slots.length, 20)
  assert.equal(slots.filter((s) => s.value === 0).length, 7)
  assert.ok(slots.every((s, i) => s.end - s.start === 18 && s.start === i * 18))
  for (const prize of a.WHEEL_PRIZES) {
    const visited = new Set()
    for (let i = 0; i < 100; i++) {
      const angle = (360 - exports.wheelTarget(prize.value, i / 100)) % 360
      const slot = slots.find((s) => angle >= s.start && angle < s.end)
      assert.equal(slot.value, prize.value)
      visited.add(slot.index)
    }
    assert.equal(visited.size, slots.filter((s) => s.value === prize.value).length)
  }
  assert.equal(exports.WHEEL_SPIN_MS, 6500)
  for (const { value } of a.DAILY_JACKPOTS)
    assert.equal(exports.wheelTarget(value), exports.wheelTarget(500))
})

test('daily jackpot distribution is exact, peaks at 500 and preserves spin odds', () => {
  const { api: a } = setup()
  const amounts = new Map()
  let total = 0
  for (let i = 0; i < 10000; i++) {
    const v = a.dailyJackpotFor(i)
    amounts.set(v, (amounts.get(v) ?? 0) + 1)
    total += v
  }
  assert.deepEqual(
    [...amounts.keys()],
    [400, 450, 500, 550, 600, 650, 700, 750, 800, 850, 900, 1000],
  )
  assert.deepEqual(
    [...amounts.values()],
    [800, 1800, 3200, 2000, 1000, 500, 300, 150, 100, 70, 50, 30],
  )
  assert.equal(total / 10000, 529.2)
  assert.equal(
    [...amounts.values()].reduce((n, v) => n + v, 0),
    10000,
  )
  for (const { value } of a.DAILY_JACKPOTS) {
    let jackpots = 0
    for (let i = 0; i < 10000; i++) jackpots += Number(a.wheelPrizeFor(i, value) === value)
    assert.equal(jackpots, 50)
  }
  assert.throws(() => a.wheelPrizeFor(9999, 1000000))
})
for (const remote of [false, true])
  test(`daily jackpot persists and is shared across users (${remote ? 'Redis' : 'local'})`, async () => {
    const { api: a } = setup(remote),
      day = a.gameDay()
    const values = await Promise.all(Array.from({ length: 12 }, () => a.dailyWheelJackpot(day)))
    assert.equal(new Set(values).size, 1)
    assert.ok(a.DAILY_JACKPOTS.some((p) => p.value === values[0]))
    const alice = await a.dailyResponse(a.freshEconomy(), day),
      bob = await a.dailyResponse(a.freshEconomy(), day)
    assert.equal(alice.wheelJackpot, bob.wheelJackpot)
    assert.equal(alice.wheelJackpot, values[0])
    for (let i = 0; i < 50; i++) {
      const d = new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10)
      assert.equal(await a.dailyWheelJackpot(d), await a.dailyWheelJackpot(d))
    }
  })
test('variable jackpot credits and badge are atomic; past results never change with the next amount', () => {
  const { api: a } = setup(),
    r = a.freshEconomy(),
    day = '2026-10-30'
  a.settleEconomy(r, 'Test', empty, at(day))
  a.applyWheelSpin(r, day, 'Test', empty, at(day), () => 9999, 400)
  assert.equal(r.balance, 900)
  assert.equal(r.stats.wheelJackpots, 1)
  assert.equal(r.days[day].wheel.jackpot, true)
  assert.equal(r.days[day].wheel.jackpotAmount, 400)
  a.applyWheelSpin(r, day, 'Test', empty, at(day), () => 9999, 1000)
  assert.equal(r.balance, 900)
  assert.equal(r.days[day].wheel.prize, 400)
  a.applyWheelSpin(r, '2026-10-31', 'Test', empty, at('2026-10-31'), () => 9999, 1000)
  assert.equal(r.balance, 1925)
  assert.equal(r.stats.wheelJackpots, 2)
  assert.equal(r.history.filter((t) => t.id === 'badge:wheel-jackpot').length, 1)
  assert.equal(r.days[day].wheel.prize, 400)
})

test('neutral dealer badge keeps its reward and presents legacy ledger entries without altering stored history', async () => {
  const { api: a } = setup()
  const record = a.freshEconomy()
  record.history = [
    {
      id: 'badge:jack-dealer-bust',
      label: 'Badge · Emil gik over',
      amount: 25,
      at: new Date().toISOString(),
    },
    {
      id: 'city:example',
      label: 'Emil er faret vild · 2. gæt',
      amount: 40,
      at: new Date().toISOString(),
    },
  ]
  const response = await a.dailyResponse(record)
  assert.equal(response.history[0].label, 'Badge · Dealeren gik over')
  assert.equal(response.history[0].id, 'badge:jack-dealer-bust')
  assert.equal(response.history[0].amount, 25)
  assert.equal(record.history[0].label, 'Badge · Emil gik over')
  assert.equal(response.history[1].label, 'Emil er faret vild · 2. gæt')
  const badge = a.jackBadges().find((b) => b.id === 'jack-dealer-bust')
  assert.equal(badge.name, 'Dealeren gik over')
  assert.equal(a.bananaRewardFor(badge), 25)
})

test('renamed badge rewards retain their IDs, amounts and stored history', async () => {
  const { api: a } = setup()
  const record = a.freshEconomy()
  const names = [
    ['wheel-nits', 'Nitteekspert', 'Miv-ekspert'],
    ['continent-europa:2', 'Euro-Emil', 'Europafarer'],
    ['continent-asien:3', 'Østens Emil', 'Østens eventyrer'],
    ['continent-sydamerika:2', 'Samba-Emil', 'Sambakonge'],
    ['continent-oceanien:4', 'Crocodile Emil', 'Krokodillejæger'],
    ['birthday', 'Emils fødselsdag', 'Fødselsdagsfest'],
    ['city-guide:4', 'Emils rejseleder', 'Verdensrejsende'],
    ['city-streak:3', 'Kurs mod Emil', 'Sikker kurs'],
  ]
  record.history = names.map(([key, oldName], index) => ({
    id: `badge:${key}`,
    label: `Badge · ${oldName}`,
    amount: 20 + index,
    at: new Date().toISOString(),
  }))
  const stored = structuredClone(record.history)
  const response = await a.dailyResponse(record)
  response.history.forEach((entry, index) => {
    assert.equal(entry.label, `Badge · ${names[index][2]}`)
    assert.equal(entry.id, stored[index].id)
    assert.equal(entry.amount, stored[index].amount)
  })
  assert.deepEqual(record.history, stored)
})
