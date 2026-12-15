import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { ref } from 'vue'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

for (const remote of [false, true]) {
  test(`menu returns only public status and the authenticated completion, remote=${remote}`, async () => {
    const h = crosswordSetup(remote)
    const state = h.api.freshCrossword('2')
    state.opensAt = '2026-12-01T08:00:00Z'
    state.finished['u:mathias'] = { name: 'Mathias', at: '2026-12-02T10:00:00Z' }
    state.winner = { name: 'Anna', at: '2026-12-01T10:00:00Z' }
    state.progress = { 'u:mathias': { letters: { '0:0': 'SECRET' } } }
    if (remote) h.hashes.set('crossword-games', new Map([['2', JSON.stringify(state)]]))
    else h.storage.set('crossword-games:2', state)
    const calls = []
    const redis = h.api.redis
    h.api.redis = async (commands) => {
      calls.push(commands)
      return redis(commands)
    }
    h.api.readEconomy = async () => {
      throw Error('Menu must not load a wallet')
    }
    const before = JSON.stringify(state)
    const now = new Date('2026-12-07T10:00:00Z')
    const items = await h.api.readCrosswordMenu('MATHIAS', now)
    assert.deepEqual(
      Array.from(items, (item) => item.id),
      ['1', 'marvel', '2', 'christmas', '3', '4'],
    )
    const second = items.find((item) => item.id === '2')
    assert.equal(second.completed, true)
    assert.equal(second.open, true)
    assert.equal(second.winner.name, 'Anna')
    assert.deepEqual(Object.keys(second).sort(), ['completed', 'id', 'open', 'opensAt', 'winner'])
    assert.ok(!JSON.stringify(items).includes('SECRET'))
    assert.ok(!JSON.stringify(items).includes('letters'))
    assert.equal(items.find((item) => item.id === '3').open, false)
    assert.equal(
      (await h.api.readCrosswordMenu('Anna', now)).find((item) => item.id === '2').completed,
      false,
    )
    assert.equal(
      (await h.api.readCrosswordMenu(undefined, now)).find((item) => item.id === '2').completed,
      false,
    )
    assert.equal(JSON.stringify(state), before)
    if (remote) {
      assert.equal(calls.length, 3, 'one Redis round trip per menu request')
      assert.ok(
        calls.every((commands) => commands.length === 6 && commands.every((c) => c[0] === 'HGET')),
      )
    }
  })
}

function client() {
  const exports = {},
    requests = [],
    mounted = [],
    cleanup = [],
    watches = [],
    intervals = []
  let token = 'first'
  const name = ref('Mathias')
  const events = new Map()
  vm.runInNewContext(
    ts.transpileModule(readFileSync('app/composables/useCrosswordMenu.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    {
      exports,
      ref,
      Date,
      useUser: () => ({ name }),
      userToken: () => token,
      watch: (_source, callback) => watches.push(callback),
      onMounted: (callback) => mounted.push(callback),
      onBeforeUnmount: (callback) => cleanup.push(callback),
      setInterval: (callback) => {
        intervals.push(callback)
        return 1
      },
      clearInterval() {},
      document: {
        hidden: false,
        addEventListener: (key, fn) => events.set(key, fn),
        removeEventListener: (key) => events.delete(key),
      },
      $fetch: (url, options) =>
        new Promise((resolve, reject) => requests.push({ url, options, resolve, reject })),
    },
  )
  const result = exports.useCrosswordMenu()
  return {
    ...result,
    requests,
    mounted,
    cleanup,
    events,
    intervals,
    switchUser() {
      token = 'second'
      name.value = 'Anna'
      watches[0]()
    },
  }
}

test('menu loads once, deduplicates refreshes and discards an earlier user response', async () => {
  const c = client()
  c.mounted[0]()
  assert.equal(c.requests.length, 1)
  assert.equal(c.requests[0].url, '/api/games/crosswords')
  const first = c.reload()
  assert.equal(c.requests.length, 1)
  c.switchUser()
  assert.equal(c.items.value, null)
  assert.equal(c.requests.length, 2)
  const second = c.reload()
  c.requests[1].resolve([{ id: '2', completed: false }])
  await second
  c.requests[0].resolve([{ id: '2', completed: true }])
  await first
  assert.equal(c.items.value[0].completed, false)
  assert.equal(c.pending.value, false)
  assert.equal(c.requests[1].options.headers['x-user-token'], 'second')
  c.cleanup[0]()
  assert.equal(c.events.size, 0)
})

test('failed menu load can be retried; disposed menu ignores late responses', async () => {
  const c = client()
  const failed = c.reload()
  c.requests[0].reject(new Error('Offline'))
  await failed
  assert.equal(c.pending.value, false)
  assert.ok(c.error.value)
  const retry = c.reload()
  c.requests[1].resolve([{ id: '1' }])
  await retry
  assert.equal(c.error.value, '')
  const late = c.reload()
  c.cleanup[0]()
  c.requests[2].resolve([{ id: '2' }])
  await late
  assert.equal(c.items.value[0].id, '1')
})
