import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { setup } from './helpers/economy-harness.mjs'
import { ref, watch, computed } from 'vue'

for (const remote of [false, true]) {
  test(`legacy wallets migrate without losing games or the oldest receipt; journal survives the recent-history cap (${remote ? 'Redis' : 'local'})`, async () => {
    const h = setup(remote),
      a = h.api
    const original = {
      ...a.freshEconomy(),
      balance: 250,
      history: Array.from({ length: 250 }, (_, i) => ({
        id: `old-${i}`,
        amount: 1,
        label: 'Old',
        at: new Date(1700000000000 + i).toISOString(),
      })),
      days: { '2026-11-26': { city: { guesses: ['a'], finished: false, won: false, reward: 0 } } },
      market: { favorites: ['x'], holdings: [], history: [] },
    }
    if (remote) h.hashes.set('economy', new Map([['test', JSON.stringify(original)]]))
    else h.storage.set('economy:test', JSON.stringify(original))
    await a.mutateEconomy('Test', (r) => a.creditBananas(r, 'new', 1, 'New'))
    let saved = await a.readEconomy('Test')
    assert.equal(saved.market.favorites[0], 'x')
    assert.equal(saved.days['2026-11-26'].city.guesses.length, 1)
    assert.equal(saved.history.length, 250)
    assert.equal((await a.economyJournal('Test')).length, 251)
    assert.ok((await a.economyJournal('Test')).some((t) => t.id === 'old-249'))
    const raw = remote
      ? JSON.parse(h.hashes.get('economy').get('test'))
      : JSON.parse(h.storage.get('economy:test'))
    assert.equal(raw.storageVersion, 2)
    assert.equal(raw.days, undefined)
    assert.equal(raw.market, undefined)
    if (remote) assert.ok(h.hashes.get('economy-games').get('test').includes('favorites'))
    await Promise.all(
      Array.from({ length: 10 }, () =>
        a.mutateEconomy('Test', (r) => a.creditBananas(r, 'only-once', 50, 'Test')),
      ),
    )
    saved = await a.readEconomy('Test')
    assert.equal(saved.balance, 301)
    assert.equal((await a.economyJournal('Test')).filter((t) => t.id === 'only-once').length, 1)
    await assert.rejects(
      a.mutateEconomy('Test', (r) => {
        a.creditBananas(r, 'rollback', 500, 'Never')
        throw Error('stop')
      }),
    )
    assert.equal(
      (await a.economyJournal('Test')).some((t) => t.id === 'rollback'),
      false,
    )
  })
  test(`admin grants validate amounts and credit once under concurrency (${remote ? 'Redis' : 'local'})`, async () => {
    const { api: a } = setup(remote, ['server/domains/economy/admin-grants.ts'])
    for (const amount of [0, -1, 1.5, NaN, Infinity, '50'])
      assert.throws(() =>
        a.validateBananaGrant({ id: 'grant-request-1234', amount, reason: 'Test' }),
      )
    assert.throws(() =>
      a.validateBananaGrant({ id: 'grant-request-1234', amount: 50, reason: ' ' }),
    )
    const grant = a.validateBananaGrant({
      id: 'grant-request-1234',
      amount: 500,
      reason: '  Tak for hjælpen  ',
    })
    await Promise.all(
      Array.from({ length: 10 }, () =>
        a.mutateEconomy('Anna', (r) => a.applyBananaGrant(r, grant)),
      ),
    )
    const record = await a.readEconomy('Anna')
    assert.equal(record.balance, 500)
    assert.equal(record.history[0].label, 'Admin · Tak for hjælpen')
    assert.equal((await a.economyJournal('Anna')).length, 1)
  })
}
test('admin grant API authenticates before reading body or user', async () => {
  const exports = {}
  let reads = 0
  vm.runInNewContext(
    ts.transpileModule(readFileSync('server/api/admin/users/[name]/bananas.post.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      exports,
      require: () => ({}),
      defineEventHandler: (f) => f,
      requireAdmin: () => {
        throw Object.assign(Error('no'), { statusCode: 401 })
      },
      readBody: () => {
        reads++
        return {}
      },
      findUser: () => {
        reads++
      },
    },
  )
  await assert.rejects(exports.default({}), { statusCode: 401 })
  assert.equal(reads, 0)
})
test('feature status preserves existing gates and scheduled openings change at the exact instant', async () => {
  const { api: a } = setup(false, [
    'shared/utils/features.ts',
    'server/domains/platform/features.ts',
  ])
  const current = await a.readFeatureConfig()
  assert.equal(a.featureState(current, 'casino').open, true)
  assert.equal(a.featureState(current, 'sport').visible, false)
  const opensAt = '2026-12-01T12:00:00Z'
  const next = await a.saveFeatureConfig({
    revision: 0,
    rules: { casino: { mode: 'scheduled', opensAt } },
  })
  assert.equal(a.featureState(next, 'casino', Date.parse(opensAt) - 1).open, false)
  assert.equal(a.featureState(next, 'casino', Date.parse(opensAt)).open, true)
  assert.equal(a.featureForPath('/api/games/roulette'), 'casino')
  assert.equal(a.featureForPath('/spil/krydsord'), 'crosswords')
  assert.equal(a.featureForPath('/admin'), undefined)
  await assert.rejects(a.saveFeatureConfig({ revision: 0, rules: {} }), (e) => e.statusCode === 409)
  await assert.rejects(
    a.saveFeatureConfig({ revision: 1, rules: { sport: { mode: 'scheduled', opensAt: null } } }),
    (e) => e.statusCode === 400,
  )
  await assert.rejects(
    a.saveFeatureConfig({ revision: 1, rules: { sport: { mode: 'toString', opensAt: null } } }),
    (e) => e.statusCode === 400,
  )
})
test('job monitor detects a callback that never ran and records a successful retry', async () => {
  const { api: a } = setup(false, ['server/domains/platform/jobs.ts'])
  const old = new Date(Date.now() - 3600000).toISOString()
  await a.expectJob('test', 'Testopgave', old)
  let job = (await a.jobHealth())[0]
  assert.equal(a.evaluateJob(job), 'overdue')
  await assert.rejects(
    a.trackJob('test', 'Testopgave', async () => {
      throw Error('failed')
    }),
  )
  job = (await a.jobHealth())[0]
  assert.equal(a.evaluateJob(job), 'failed')
  await a.trackJob('test', 'Testopgave', async () => true)
  job = (await a.jobHealth())[0]
  assert.equal(a.evaluateJob(job), 'ok')
})
test('wallet response does not prepare daily questions or expose guesses', async () => {
  const { api: a } = setup(false, ['server/domains/economy/wallet-view.ts'])
  a.dailyChallenge = () => {
    throw Error('must not prepare city')
  }
  a.dailyWordleAnswer = () => {
    throw Error('must not prepare wordle')
  }
  const record = a.freshEconomy()
  record.balance = 500
  const view = a.walletResponse(record)
  assert.equal(view.wallet.balance, 500)
  assert.equal(view.city, undefined)
  assert.equal(view.wordle, undefined)
  assert.equal(view.availability.city, true)
  assert.equal(view.availability.wordle, true)
})

test('feature middleware blocks preview and paused gameplay before any business action', async () => {
  const { api: a } = setup(false, ['shared/utils/features.ts'])
  const exports = {}
  let mode = 'preview'
  vm.runInNewContext(
    ts.transpileModule(readFileSync('server/middleware/features.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      exports,
      defineEventHandler: (f) => f,
      createError: (e) => Object.assign(Error(e.statusMessage), e),
      require: () => ({
        ...a,
        readFeatureConfig: async () => ({
          revision: 1,
          rules: { casino: { mode, opensAt: null } },
        }),
      }),
    },
  )
  for (mode of ['preview', 'paused', 'hidden', 'scheduled'])
    await assert.rejects(
      exports.default({ path: '/api/games/roulette' }),
      (e) => e.statusCode === 403,
    )
  mode = 'existing'
  await exports.default({ path: '/api/games/roulette' })
  await exports.default({ path: '/api/admin/features' })
})

test('ordinary navigation loads only wallet data; daily pages opt in and release that subscription on exit', async () => {
  const states = new Map(),
    calls = [],
    mounts = [],
    disposals = []
  const name = ref('Test'),
    ready = ref(true),
    availability = ref(null)
  const wallet = {
    wallet: { balance: 500 },
    history: [],
    day: '2026-11-26',
    nextResetAt: new Date(Date.now() + 3600000).toISOString(),
    availability: { city: true, wheel: true, boxes: false, wordle: true },
  }
  const daily = {
    ...wallet,
    city: { finished: false },
    wheel: null,
    boxesActive: false,
    boxes: null,
    wordle: { finished: false },
  }
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(
      readFileSync('app/composables/useEconomy.ts', 'utf8').replaceAll(
        'import.meta.client',
        'true',
      ),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
    ).outputText,
    {
      exports,
      ref,
      computed,
      watch,
      Date,
      console,
      Promise,
      queueMicrotask,
      require: (id) =>
        id.includes('requests')
          ? { singleFlight: (_key, run) => run() }
          : { registerRefresh: () => {} },
      useState: (key, init) => {
        if (!states.has(key)) states.set(key, ref(init()))
        return states.get(key)
      },
      useUser: () => ({ name, ready }),
      useDailyAvailability: () => ({ availability }),
      userToken: () => 'test-token',
      onMounted: (fn) => mounts.push(fn),
      onScopeDispose: (fn) => disposals.push(fn),
      setTimeout: () => 1,
      clearTimeout: () => {},
      $fetch: async (path) => {
        calls.push(path)
        return path.endsWith('/public') ? {} : path.endsWith('/wallet') ? wallet : daily
      },
    },
  )
  const plain = exports.useEconomy()
  await plain.reload()
  assert.ok(calls.includes('/api/economy/wallet'))
  assert.equal(calls.includes('/api/economy/me'), false)
  assert.equal(plain.walletState.value.wallet.balance, 500)
  assert.equal(plain.state.value, null)
  states.get('crossword-animation').value = true
  wallet.wallet = { balance: 750 }
  await plain.reload()
  await plain.reloadPeople()
  assert.equal(plain.walletState.value.wallet.balance, 500)
  assert.equal(plain.people.value.test.balance, 500)
  states.get('crossword-animation').value = false
  assert.equal(plain.walletState.value.wallet.balance, 750)
  states.get('banansplit-animation').value = true
  wallet.wallet = { balance: 900 }
  await plain.reload()
  assert.equal(plain.walletState.value.wallet.balance, 750)
  states.get('banansplit-animation').value = false
  assert.equal(plain.walletState.value.wallet.balance, 900)
  exports.useEconomy({ daily: true })
  await mounts[0]()
  assert.ok(calls.includes('/api/economy/me'))
  disposals[0]()
  calls.length = 0
  await plain.reload()
  assert.deepEqual(calls, ['/api/economy/wallet'])
})
