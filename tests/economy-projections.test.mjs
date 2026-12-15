import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import vm from 'node:vm'
import { setup } from './helpers/economy-harness.mjs'
const plain = (value) => JSON.parse(JSON.stringify(value))

for (const remote of [false, true]) {
  test(`public projections backfill old accounts once, exclude private fields and track atomic credits (${remote ? 'Redis' : 'local'})`, async () => {
    const h = setup(remote),
      a = h.api
    const record = {
      ...a.freshEconomy(),
      balance: 100,
      history: [{ id: 'private', amount: 100, label: 'SECRET', at: '2026-01-01' }],
      market: { favorites: ['secret'], holdings: [], history: [] },
    }
    if (remote) h.hashes.set('economy', new Map([['test', JSON.stringify(record)]]))
    else h.storage.set('economy:test', JSON.stringify(record))
    const commands = [],
      original = a.redis
    a.redis = async (batch) => {
      commands.push(...batch)
      return original(batch)
    }
    const first = await a.publicEconomies()
    assert.equal(first.test.balance, 100)
    assert.equal(first.test.history, undefined)
    assert.equal(first.test.market, undefined)
    commands.length = 0
    for (let i = 0; i < 3; i++) assert.equal((await a.publicEconomies()).test.balance, 100)
    if (remote) {
      assert.equal(
        commands.filter((c) => c[1] === 'economy').length,
        0,
        'warm public reads must not load private wallets',
      )
      assert.equal(
        commands.filter((c) => c[0] === 'HGETALL' && c[1] === 'economy-public').length,
        3,
      )
      assert.ok(!h.hashes.get('economy-public').get('test').includes('SECRET'))
    }
    await Promise.all(
      Array.from({ length: 12 }, () =>
        a.mutateEconomy('Test', (r) => a.creditBananas(r, 'once', 50, 'One credit')),
      ),
    )
    const wallet = await a.readEconomy('Test')
    assert.equal(wallet.balance, 150)
    assert.equal((await a.publicEconomies()).test.balance, 150)
    await assert.rejects(() =>
      a.mutateEconomy('Test', (r) => {
        r.balance = 999
        throw Error('Rejected')
      }),
    )
    assert.equal((await a.publicEconomies()).test.balance, 150)
  })
}

test('public Wordle streak expires at the Danish game-day boundary without loading private games', async () => {
  const h = setup(true),
    a = h.api
  const yesterday = a.previousGameDay(a.gameDay())
  await a.mutateEconomy('Test', (r) => {
    r.wordleStats = {
      played: 3,
      wins: 3,
      firstWins: 0,
      lastWins: 0,
      quickWins: 3,
      streak: 3,
      bestStreak: 3,
      lastWinDay: yesterday,
      winningGuesses: 6,
      distribution: [0, 3, 0, 0, 0, 0],
      bananas: 120,
      counted: {},
    }
  })
  const entry = (await a.readPublicEconomyEntries()).test
  assert.equal(a.publicEconomyFromEntry(entry).wordle.streak, 3)
  entry.wallet.wordle.lastWinDay = a.previousGameDay(yesterday)
  assert.equal(a.publicEconomyFromEntry(entry).wordle.streak, 0)
  assert.equal(entry.wallet.wordle.streak, 3, 'read must not mutate the stored projection')
})

test('reward context shares builds, reuses a persisted revision across workers and isolates returned values', async () => {
  const h = setup(true, ['server/domains/economy/reward-context-cache.ts']),
    a = h.api
  const read = a.createRewardContextRead()
  let builds = 0,
    commands = 0
  const original = a.redis
  a.redis = async (batch) => {
    commands += batch.length
    return original(batch)
  }
  const load = async () => {
    builds++
    return { comments: { test: { likes: 3 } } }
  }
  const batch = await Promise.all(Array.from({ length: 10 }, () => read(load)))
  assert.equal(builds, 1)
  batch[0].comments.test.likes = 999
  commands = 0
  assert.equal((await read(load)).comments.test.likes, 3)
  assert.equal(commands, 1, 'warm context only checks the source revision')
  assert.equal(builds, 1)
  const anotherWorker = a.createRewardContextRead()
  assert.equal((await anotherWorker(load)).comments.test.likes, 3)
  assert.equal(builds, 1, 'new worker reads the shared snapshot instead of all source data')
  await a.redis([['SET', 'reward-context:revision', '1']])
  assert.equal(
    (
      await read(async () => {
        builds++
        return { comments: { test: { likes: 4 } } }
      })
    ).comments.test.likes,
    4,
  )
  assert.equal(builds, 2)
})

test('an edit during a build cannot publish the old reward context under the new revision', async () => {
  const h = setup(true, ['server/domains/economy/reward-context-cache.ts']),
    a = h.api
  const read = a.createRewardContextRead()
  let calls = 0
  const value = await read(async () => {
    calls++
    if (calls === 1) await a.redis([['SET', 'reward-context:revision', '1']])
    return { value: calls }
  })
  assert.equal(value.value, 2)
  assert.equal(calls, 2)
  const other = a.createRewardContextRead()
  assert.equal((await other(() => assert.fail('must reuse new snapshot'))).value, 2)
})

test('failed context builds retry; a cache-write failure does not block reading a balance', async () => {
  const h = setup(true, ['server/domains/economy/reward-context-cache.ts']),
    a = h.api,
    read = a.createRewardContextRead()
  await assert.rejects(() =>
    read(async () => {
      throw Error('offline')
    }),
  )
  const original = a.redis
  a.redis = async (batch) => {
    if (batch.some((c) => c[0] === 'SET' && String(c[1]).startsWith('reward-context:snapshot:')))
      throw Error('cache full')
    return original(batch)
  }
  assert.deepEqual(plain(await read(async () => ({ ok: true }))), { ok: true })
})

test('source mutations and revision change use one atomic Lua call with every Preview key prefixed', async () => {
  const sent = [],
    exports = {}
  const code = ts.transpileModule(readFileSync('server/utils/redis.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  vm.runInNewContext(code, {
    exports,
    require: () => ({ cloudServicesEnabled: true }),
    process: {
      env: {
        VERCEL_ENV: 'preview',
        KV_REST_API_URL: 'https://test.invalid',
        KV_REST_API_TOKEN: 'fixture',
      },
    },
    $fetch: async (_url, options) => {
      sent.push(options.body)
      return [{ result: [1, 1] }]
    },
  })
  const result = await exports.redis([
    ['HSET', 'rating:abc', 'u:test', 5],
    ['SADD', 'rated', 'abc'],
  ])
  assert.deepEqual(plain(result), [1, 1])
  assert.equal(sent[0].length, 1)
  const command = sent[0][0]
  assert.equal(command[0], 'EVAL')
  assert.equal(command[2], 3)
  assert.deepEqual(plain(command.slice(3, 6)), [
    'dev:reward-context:revision',
    'dev:rating:abc',
    'dev:rated',
  ])
  assert.deepEqual(JSON.parse(command[6]), [
    ['HSET', 'dev:rating:abc', 'u:test', 5],
    ['SADD', 'dev:rated', 'abc'],
  ])
  assert.ok(
    command[1].indexOf("redis.call('INCR'") < command[1].indexOf('redis.call(unpack(command))'),
  )
  sent.length = 0
  await exports.redis([['GET', 'reward-context:revision']])
  assert.equal(sent[0][0][0], 'GET', 'ordinary reads must remain ordinary reads')
})
