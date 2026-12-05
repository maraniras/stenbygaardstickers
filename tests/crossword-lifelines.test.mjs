import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { setup } from './helpers/economy-harness.mjs'
const now = new Date('2027-01-04T12:00:00Z')
test('lifeline route requires an active authenticated owner before reading or buying, blocks previews and ignores forged names', async () => {
  const exports = {},
    calls = [],
    headers = []
  let allowed = false
  vm.runInNewContext(
    ts.transpileModule(readFileSync('server/api/games/crossword/lifeline.post.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      exports,
      defineEventHandler: (fn) => fn,
      setHeader: (...args) => headers.push(args),
      crosswordRequestId: () => '2',
      economyUser: async () => {
        if (!allowed) throw Object.assign(Error('Login'), { statusCode: 401 })
        return { user: { name: 'Anna' } }
      },
      getQuery: (e) => e.query ?? {},
      createError: (e) => Object.assign(Error(e.statusMessage), e),
      readCrossword: async (id) => {
        calls.push('read')
        return { id }
      },
      readBody: async (e) => e.body,
      buyCrosswordLifeline: async (state, name, input) => {
        calls.push({ id: state.id, name, input })
        return { kind: 'fifty' }
      },
    },
  )
  const event = { body: { kind: 'fifty', cell: '1:1', price: 25, name: 'Emil' } }
  await assert.rejects(exports.default(event), { statusCode: 401 })
  assert.equal(calls.length, 0)
  allowed = true
  await assert.rejects(exports.default({ ...event, query: { preview: '1' } }), { statusCode: 403 })
  assert.equal(calls.length, 0)
  await exports.default(event)
  assert.equal(calls[1].name, 'Anna')
  assert.equal(calls[1].id, '2')
  assert.ok(headers.some((h) => h[1] === 'Cache-Control' && h[2] === 'private, no-store'))
})
for (const remote of [false, true]) {
  test(`50/50 has an atomic three-cell limit per player and puzzle, with free replays (${remote})`, async () => {
    const { api: a } = setup(remote, ['server/domains/crosswords/crossword.ts'])
    const state = { ...a.freshCrossword('2'), opensAt: '2026-01-01T08:00:00Z' }
    const cells = Object.keys(a.crosswordSolution('2')).slice(0, 6)
    await a.mutateEconomy('Anna', (w) => {
      w.balance = 1000
    })
    const results = await Promise.allSettled(
      cells.map((cell) =>
        a.buyCrosswordLifeline(state, 'Anna', { kind: 'fifty', cell, price: 25 }, now),
      ),
    )
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 3)
    assert.equal(
      results.filter((r) => r.status === 'rejected' && r.reason.statusCode === 409).length,
      3,
    )
    const wallet = await a.readEconomy('Anna')
    assert.equal(wallet.balance, 925)
    assert.equal(wallet.history.length, 3)
    const bought = Object.keys(wallet.crosswordLifelines['2'].fifty)
    assert.equal(bought.length, 3)
    const repeat = await a.buyCrosswordLifeline(
      state,
      'Anna',
      { kind: 'fifty', cell: bought[0], price: 25 },
      now,
    )
    assert.equal(repeat.charged, 0)
    assert.equal((await a.readEconomy('Anna')).balance, 925)
    const other = { ...a.freshCrossword('3'), opensAt: state.opensAt }
    const cell = Object.keys(a.crosswordSolution('3'))[0]
    assert.equal(
      (await a.buyCrosswordLifeline(other, 'Anna', { kind: 'fifty', cell, price: 25 }, now))
        .charged,
      25,
    )
    await a.mutateEconomy('Emil', (w) => {
      w.balance = 1000
    })
    assert.equal(
      (
        await a.buyCrosswordLifeline(
          state,
          'Emil',
          { kind: 'fifty', cell: cells[0], price: 25 },
          now,
        )
      ).charged,
      25,
    )
  })
  test(`50/50 persists two private options and concurrent retries debit only once (${remote})`, async () => {
    const { api: a } = setup(remote, ['server/domains/crosswords/crossword.ts'])
    const state = { ...a.freshCrossword('2'), opensAt: '2026-01-01T08:00:00Z' }
    const solution = a.crosswordSolution('2'),
      cell = Object.keys(solution)[0]
    await a.mutateEconomy('Anna', (w) => {
      w.balance = 1000
    })
    const request = { kind: 'fifty', cell, price: 25 }
    const results = await Promise.all(
      Array.from({ length: 8 }, () => a.buyCrosswordLifeline(state, 'Anna', request, now)),
    )
    assert.equal(
      results.reduce((sum, r) => sum + r.charged, 0),
      25,
    )
    assert.equal(results[0].options.length, 2)
    assert.equal(new Set(results[0].options).size, 2)
    assert.ok(results[0].options.includes(solution[cell]))
    for (const r of results) assert.deepEqual(Array.from(r.options), Array.from(results[0].options))
    const wallet = await a.readEconomy('Anna')
    assert.equal(wallet.balance, 975)
    assert.equal(wallet.history.length, 1)
    assert.equal(wallet.crosswordLetterPurchases, undefined)
    assert.equal('crosswordLifelines' in a.publicEconomy(wallet), false)
    const owner = await a.crosswordViewForUser(state, 'Anna')
    assert.deepEqual(Array.from(owner.lifelines.fifty[cell]), Array.from(results[0].options))
    assert.equal((await a.crosswordViewForUser(state, 'Emil')).lifelines.fifty[cell], undefined)
    assert.equal((await a.crosswordViewForUser(state, 'Anna', true)).lifelines, undefined)
  })
  test(`word check costs fifteen per server-owned letter, returns yes/no and replays the same answer for free (${remote})`, async () => {
    const { api: a } = setup(remote, ['server/domains/crosswords/crossword.ts'])
    const state = { ...a.freshCrossword('2'), opensAt: '2026-01-01T08:00:00Z' }
    const entry = a.crosswordView(state).puzzle.entries[0]
    const solution = a.crosswordSolution('2')
    const answer = Array.from(
      { length: entry.length },
      (_, i) => solution[`${entry.row + (entry.down ? i : 0)}:${entry.col + (entry.down ? 0 : i)}`],
    ).join('')
    const wrong = (answer[0] === 'A' ? 'B' : 'A') + answer.slice(1)
    await a.mutateEconomy('Anna', (w) => {
      w.balance = 5000
    })
    const price = answer.length * 15
    const input = { kind: 'word', entry: 0, answer: wrong, price }
    const results = await Promise.all(
      Array.from({ length: 8 }, () => a.buyCrosswordLifeline(state, 'Anna', input, now)),
    )
    assert.equal(
      results.reduce((sum, r) => sum + r.charged, 0),
      price,
    )
    assert.ok(results.every((r) => r.correct === false && r.options === undefined))
    assert.equal(JSON.stringify(results[0]).includes(answer), false)
    const yes = await a.buyCrosswordLifeline(state, 'Anna', { ...input, answer }, now)
    assert.equal(yes.correct, true)
    assert.equal(yes.charged, price)
    assert.equal((await a.readEconomy('Anna')).balance, 5000 - price * 2)
    assert.equal(state.progress, undefined)
  })
}
test('invalid input, price tampering, locked fields, completed games and insufficient funds spend nothing', async () => {
  const { api: a } = setup(false, ['server/domains/crosswords/crossword.ts'])
  const state = { ...a.freshCrossword('marvel'), opensAt: '2026-01-01T08:00:00Z' }
  const cell = Object.keys(a.crosswordSolution('marvel'))[0]
  await a.mutateEconomy('Anna', (w) => {
    w.balance = 24
  })
  for (const [board, input, statusCode] of [
    [state, { kind: 'fifty', cell, price: 25 }, 400],
    [state, { kind: 'fifty', cell, price: 1 }, 409],
    [state, { kind: 'fifty', cell: '__proto__', price: 25 }, 400],
    [state, { kind: 'word', entry: -1, answer: 'A', price: 15 }, 400],
    [state, { kind: 'word', entry: 0, answer: '', price: 0 }, 400],
    [{ ...state, opensAt: null }, { kind: 'fifty', cell, price: 25 }, 403],
    [
      { ...state, finished: { 'u:anna': { name: 'Anna', at: now.toISOString() } } },
      { kind: 'fifty', cell, price: 25 },
      409,
    ],
    [
      { ...state, progress: { 'u:anna': { letters: {}, correctLetters: { [cell]: 'A' } } } },
      { kind: 'fifty', cell, price: 25 },
      409,
    ],
  ])
    await assert.rejects(a.buyCrosswordLifeline(board, 'Anna', input, now), { statusCode })
  const wallet = await a.readEconomy('Anna')
  assert.equal(wallet.balance, 24)
  assert.equal(wallet.history.length, 0)
  assert.equal(wallet.crosswordLifelines, undefined)
})
