import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'

test('admin orders unwon crosswords by opening, unscheduled next and completed last, without mutation', () => {
  const { api: a } = setup(false, ['shared/utils/admin-crossword-order.ts'])
  const games = [
    { id: '1', opensAt: '2026-11-01T08:00:00Z', hasWinner: true, completed: true },
    { id: '2', opensAt: null, hasWinner: false, completed: false },
    { id: 'marvel', opensAt: '2026-12-10T08:00:00Z', hasWinner: false, completed: false },
    { id: 'christmas', opensAt: '2026-12-05T08:00:00Z', hasWinner: false, completed: false },
  ]
  const before = JSON.stringify(games)
  assert.deepEqual(
    Array.from(a.sortAdminCrosswords(games), (g) => g.id),
    ['christmas', 'marvel', '2', '1'],
  )
  assert.equal(JSON.stringify(games), before)
  games[2].hasWinner = true
  assert.deepEqual(
    Array.from(a.sortAdminCrosswords(games), (g) => g.id),
    ['christmas', 'marvel', '2', '1'],
  )
  games[2].completed = true
  assert.deepEqual(
    Array.from(a.sortAdminCrosswords(games), (g) => g.id),
    ['christmas', '2', '1', 'marvel'],
  )
})

test('admin summary requires login, exposes only sorting metadata and performs no writes', async () => {
  const h = setup(),
    a = h.api,
    reads = []
  a.defineEventHandler = (handler) => handler
  a.requireAdmin = (event) => {
    if (!event.admin) throw Object.assign(Error('Admin required'), { statusCode: 401 })
  }
  a.setHeader = () => {}
  a.readToken = (event) => event.token || ''
  a.userForToken = async (token) => (token === 'anna' ? { user: { name: 'Anna' } } : undefined)
  a.readCrossword = async (id) => {
    reads.push(id)
    return {
      opensAt: id === 'christmas' ? '2026-12-05T08:00:00Z' : null,
      winner: id === '1' ? { name: 'Nicole' } : null,
      progress: { secret: 'private' },
      finished: id === '2' ? { 'u:anna': { name: 'Anna' } } : {},
    }
  }
  const route = h.load('server/api/admin/crosswords.get.ts').default
  await assert.rejects(route({ admin: false }), { statusCode: 401 })
  assert.equal(reads.length, 0)
  const result = await route({ admin: true })
  assert.equal(result.length, a.CROSSWORD_IDS.length)
  assert.ok(result.some((row) => row.id === '3'))
  assert.equal(result[0].id, 'christmas')
  assert.equal(result[1].id, '1')
  const personal = await route({ admin: true, token: 'anna' })
  assert.equal(personal.at(-1).id, '2')
  assert.equal(personal.at(-1).completed, true)
  assert.equal(personal[1].id, '1')
  assert.equal(personal[1].hasWinner, true)
  assert.equal(personal[1].completed, false)
  for (const row of result)
    assert.deepEqual(Object.keys(row).sort(), ['completed', 'hasWinner', 'id', 'opensAt'])
  assert.equal(h.storage.size, 0)
})
