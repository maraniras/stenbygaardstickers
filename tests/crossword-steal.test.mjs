import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

const now = new Date('2026-12-01T12:00:00Z')
function fixture(remote = false) {
  const h = crosswordSetup(remote, ['server/utils/crossword-steal.ts'])
  h.state = { ...h.api.freshCrossword('2'), opensAt: '2026-01-01T08:00:00Z' }
  h.cells = Object.keys(h.api.crosswordSolution('2'))
  h.state.progress = {
    'u:nicole': { letters: Object.fromEntries(h.cells.slice(0, 5).map((cell) => [cell, 'Æ'])) },
  }
  return h
}

for (const remote of [false, true])
  test(`stealing is atomic, limited to three distinct fields, private and does not change wallets (${remote})`, async () => {
    const { api: a, state, cells } = fixture(remote)
    await a.mutateCrossword((stored) => Object.assign(stored, state), '2')
    const responses = await Promise.all(
      Array.from({ length: 8 }, () =>
        a.mutateCrossword(
          (stored) =>
            a.stealCrosswordLetter(stored, 'Anna', 'Nicole', cells[0], 'same-steal-request', now),
          '2',
        ),
      ),
    )
    assert.equal(responses.filter((r) => r.result.newly).length, 1)
    assert.ok(responses.every((r) => r.result.value === 'Æ' && r.result.help.used === 1))
    for (let i = 1; i < 3; i++)
      await a.mutateCrossword(
        (stored) =>
          a.stealCrosswordLetter(stored, 'Anna', 'Nicole', cells[i], `different-steal-${i}`, now),
        '2',
      )
    await assert.rejects(
      () =>
        a.mutateCrossword(
          (stored) =>
            a.stealCrosswordLetter(stored, 'Anna', 'Nicole', cells[3], 'fourth-steal-fails', now),
          '2',
        ),
      { statusCode: 409 },
    )
    const saved = await a.readCrossword('2')
    assert.equal(saved.steals['u:anna'].length, 3)
    assert.equal(saved.progress['u:nicole'].letters[cells[0]], 'Æ')
    assert.equal(saved.progress['u:anna'].letters[cells[0]], 'Æ')
    assert.equal(saved.progress['u:anna'].correctLetters, undefined)
    const own = await a.crosswordViewForUser(saved, 'Anna')
    const friend = await a.crosswordViewForUser(saved, 'Nicole')
    assert.equal(own.stealHelp.used, 3)
    assert.equal(friend.stealHelp.used, 0)
    assert.equal(own.steals, undefined)
    assert.equal(Object.keys(await a.allEconomyRecords()).length, 0)
    const other = await a.crosswordViewForUser(
      { ...a.freshCrossword('marvel'), opensAt: state.opensAt },
      'Anna',
    )
    assert.equal(other.stealHelp.used, 0)
  })

test('empty fields cost nothing; closed, invalid, self, repeated fields and locked fields are rejected', () => {
  const { api: a, state, cells } = fixture()
  const before = JSON.stringify(state)
  const empty = a.stealCrosswordLetter(
    state,
    'Anna',
    'Nicole',
    cells[8],
    'empty-field-request',
    now,
  )
  assert.equal(empty.empty, true)
  assert.equal(empty.help.used, 0)
  assert.equal(JSON.stringify(state), before)
  assert.throws(
    () =>
      a.stealCrosswordLetter(
        { ...state, opensAt: null },
        'Anna',
        'Nicole',
        cells[0],
        'closed-game-test1',
        now,
      ),
    { statusCode: 403 },
  )
  assert.throws(
    () => a.stealCrosswordLetter(state, 'Anna', 'Anna', cells[0], 'self-steal-test01', now),
    { statusCode: 400 },
  )
  assert.throws(
    () => a.stealCrosswordLetter(state, 'Anna', 'Nicole', '999:999', 'invalid-cell-test1', now),
    { statusCode: 400 },
  )
  a.stealCrosswordLetter(state, 'Anna', 'Nicole', cells[0], 'first-steal-test1', now)
  assert.throws(
    () => a.stealCrosswordLetter(state, 'Anna', 'Nicole', cells[0], 'repeat-field-test1', now),
    { statusCode: 409 },
  )
  assert.throws(
    () => a.stealCrosswordLetter(state, 'Anna', 'Nicole', cells[1], 'first-steal-test1', now),
    { statusCode: 409 },
  )
  state.progress['u:anna'].correctLetters = { [cells[1]]: a.crosswordSolution('2')[cells[1]] }
  assert.throws(
    () => a.stealCrosswordLetter(state, 'Anna', 'Nicole', cells[1], 'locked-field-test', now),
    { statusCode: 409 },
  )
})

test('steal API authenticates, rejects preview/inactive friends and sends only one push on successful copying', async () => {
  const { api: a, state, cells } = fixture()
  await a.mutateCrossword((stored) => Object.assign(stored, state), '2')
  const pushes = [],
    exports = {}
  let allowed = false
  vm.runInNewContext(
    ts.transpileModule(readFileSync('server/api/games/crossword/steal.post.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      ...a,
      exports,
      require: () => a,
      defineEventHandler: (fn) => fn,
      setHeader() {},
      crosswordRequestId: () => '2',
      economyUser: async () => {
        if (!allowed) throw Object.assign(Error('Login'), { statusCode: 401 })
        return { user: { name: 'Anna' } }
      },
      getQuery: (e) => e.query ?? {},
      readBody: async (e) => e.body,
      listUsers: async () => [{ name: 'Nicole' }, { name: 'Inaktiv', deactivatedAt: '2026-11-30' }],
      notifyUser: async (...args) => pushes.push(args),
    },
  )
  const event = { body: { cell: cells[0], from: 'Nicole', request: 'route-steal-test01' } }
  await assert.rejects(() => exports.default(event), { statusCode: 401 })
  allowed = true
  await assert.rejects(() => exports.default({ ...event, query: { preview: '1' } }), {
    statusCode: 403,
  })
  await assert.rejects(() => exports.default({ body: { ...event.body, from: 'Inaktiv' } }), {
    statusCode: 404,
  })
  const empty = await exports.default({ body: { ...event.body, cell: cells[8] } })
  assert.equal(empty.empty, true)
  assert.equal(pushes.length, 0)
  const response = await exports.default(event)
  await exports.default(event)
  assert.equal(response.value, 'Æ')
  assert.equal(response.correct, undefined)
  assert.equal(response.newly, undefined)
  assert.equal(pushes.length, 1)
  assert.equal(pushes[0][0], 'Nicole')
  assert.equal(pushes[0][1].url, '/spil/krydsord?id=2')
  assert.equal(pushes[0][2], 'crossword')
})
