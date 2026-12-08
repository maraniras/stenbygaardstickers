import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import { readFileSync, existsSync } from 'node:fs'
import ts from 'typescript'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

function route(api) {
  const exports = {}
  api.defineEventHandler = (f) => f
  api.requireAdmin = (event) => {
    if (!event.admin) throw Object.assign(new Error('Admin required'), { statusCode: 401 })
  }
  api.readBody = async (event) => event.body
  api.setHeader = () => {}
  api.getQuery = (event) => event.query || {}
  const code = ts.transpileModule(
    readFileSync('server/api/admin/crossword/delivery.post.ts', 'utf8'),
    { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
  ).outputText
  vm.runInContext(`(function(exports){${code}\n})`, api)(exports)
  return exports.default
}

test('crossword has one non-seasonal RTA mug prize alongside its existing 1000 bananas', () => {
  const { api: a } = crosswordSetup()
  assert.equal(a.CROSSWORD_PRIZE, 1000)
  assert.equal(a.CROSSWORD_PHYSICAL_PRIZE.kind, 'rta-mug')
  assert.ok(existsSync('public' + a.CROSSWORD_PHYSICAL_PRIZE.image))
  assert.ok(!a.CROSSWORD_PHYSICAL_PRIZE.image.includes('christmas'))
})

for (const remote of [false, true])
  test(`only admin can deliver the committed winner's single mug; retries are idempotent (${remote ? 'Redis' : 'local'})`, async () => {
    const { api: a } = crosswordSetup(remote)
    const post = route(a)
    await assert.rejects(post({ body: { delivered: true } }), { statusCode: 401 })
    await assert.rejects(post({ admin: true, body: { delivered: 'yes' } }), { statusCode: 400 })
    await assert.rejects(post({ admin: true, body: { delivered: true } }), { statusCode: 409 })
    await a.mutateCrossword((state) => {
      state.winner = { name: 'Nicole', at: '2026-11-20T12:00:00Z' }
      state.finished = {
        'u:nicole': state.winner,
        'u:mathias': { name: 'Mathias', at: '2026-11-20T12:01:00Z' },
      }
    })
    const result = await post({ admin: true, body: { delivered: true, winner: 'Mathias' } })
    assert.ok(result.deliveredAt)
    const repeated = await post({ admin: true, body: { delivered: true } })
    assert.equal(repeated.deliveredAt, result.deliveredAt)
    const state = await a.readCrossword()
    assert.equal(state.winner.name, 'Nicole')
    assert.equal(a.crosswordView(state, 'Mathias').completed, true)
    assert.equal(a.crosswordView(state, 'Mathias').prizeDeliveredAt, undefined)
    assert.equal(await a.readEconomy('Mathias'), undefined)
    await a.settleCrosswordWinner(state)
    await a.settleCrosswordWinner(await a.readCrossword())
    assert.equal((await a.readEconomy('Nicole')).balance, 1000)
    assert.equal((await a.readCrossword()).prizeDeliveredAt, result.deliveredAt)
    const undone = await post({ admin: true, body: { delivered: false } })
    assert.equal(undone.deliveredAt, null)
    assert.equal((await a.readCrossword()).winner.name, 'Nicole')
  })

test('#3 adds Haribo only for the winner, alongside the existing bananas and cosmetics', () => {
  const h = crosswordSetup()
  const a = h.api
  h.load('app/utils/crosswordRewards.ts')
  h.load('server/domains/economy/prizes.ts')
  const prize = a.crosswordPhysicalPrize('3')
  assert.equal(prize.title, 'En pose Haribo Vampyrer')
  assert.ok(existsSync('public' + prize.image))
  assert.equal(a.crosswordPhysicalPrize('1').title, 'RTA-kop')
  assert.equal(a.crosswordPhysicalPrize('2'), undefined)
  const won = a.crosswordCompletionRewards('3', true)
  assert.equal(won.bananas, 1000)
  assert.deepEqual(
    Array.from(won.items, (row) => row.kind),
    ['frame', 'banner', 'physical'],
  )
  assert.equal(won.items.at(-1).name, prize.title)
  const completed = a.crosswordCompletionRewards('3', false)
  assert.equal(completed.bananas, 50)
  assert.equal(completed.items.length, 0)
  const state = a.freshCrossword('3')
  state.winner = { name: 'Nicole', at: '2026-12-08T12:00:00Z' }
  const rows = a.personalPrizes('Nicole', undefined, undefined, [a.freshCrossword(), state])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].id, 'crossword:3')
  assert.equal(rows[0].title, prize.title)
  assert.equal(rows[0].url, '/spil/krydsord?id=3')
  assert.equal(rows[0].deliveredAt, null)
  assert.equal(a.personalPrizes('Mathias', undefined, undefined, [state]).length, 0)
})

for (const remote of [false, true])
  test(`admin delivery of Haribo belongs only to #3's winner (${remote ? 'Redis' : 'local'})`, async () => {
    const h = crosswordSetup(remote)
    const a = h.api
    const post = route(a)
    const query = { id: '3' }
    await assert.rejects(post({ query, body: { delivered: true } }), { statusCode: 401 })
    await assert.rejects(post({ query, admin: true, body: { delivered: true } }), {
      statusCode: 409,
    })
    await a.mutateCrossword((state) => {
      state.winner = { name: 'Anna', at: '2026-12-08T12:00:00Z' }
    }, '3')
    const delivered = await post({
      query,
      admin: true,
      body: { delivered: true, winner: 'Mathias' },
    })
    assert.ok(delivered.deliveredAt)
    assert.equal(
      (await post({ query, admin: true, body: { delivered: true } })).deliveredAt,
      delivered.deliveredAt,
    )
    assert.equal((await a.readCrossword('3')).winner.name, 'Anna')
    assert.equal((await a.readCrossword('1')).prizeDeliveredAt, undefined)
    assert.equal((await post({ query, admin: true, body: { delivered: false } })).deliveredAt, null)
    await assert.rejects(post({ query: { id: '2' }, admin: true, body: { delivered: true } }), {
      statusCode: 400,
    })
  })
