import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { ref, watch, nextTick } from 'vue'

const compile = (path) =>
  ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
const rule = { exports: {} }
vm.runInNewContext(compile('shared/utils/casino-pause.ts'), rule)
const limit = {
  amount: 300,
  netLoss: 300,
  reserved: 0,
  remaining: 0,
  nextResetAt: '2026-12-05T03:00:00Z',
}
const finished = () => ({
  owner: 'Anna',
  round: 'round-1',
  resultReady: true,
  net: -10,
  limit: { ...limit },
})
function harness(initial = finished(), states = new Map(), storage = new Map()) {
  const state = ref(initial),
    timers = new Map(),
    cleanups = []
  let time = 0,
    id = 0
  const ctx = {
    exports: {},
    ref,
    watch,
    require: () => rule.exports,
    useState: (key, init) => {
      if (!states.has(key)) states.set(key, ref(init()))
      return states.get(key)
    },
    localStorage: {
      getItem: (key) => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
    },
    setTimeout: (fn, delay) => {
      timers.set(++id, { fn, at: time + delay })
      return id
    },
    clearTimeout: (key) => timers.delete(key),
    onBeforeUnmount: (fn) => cleanups.push(fn),
  }
  vm.runInNewContext(compile('app/composables/useCasinoPause.ts'), ctx)
  const modal = ctx.exports.useCasinoPause(() => ({ ...state.value }))
  return {
    state,
    modal,
    states,
    storage,
    async tick(ms) {
      await nextTick()
      time += ms
      for (const [id, timer] of [...timers])
        if (timer.at <= time) {
          timers.delete(id)
          timer.fn()
        }
    },
    dispose() {
      for (const fn of cleanups) fn()
    },
  }
}
test('only a revealed losing round with an actually exhausted daily loss budget qualifies', () => {
  assert.equal(rule.exports.casinoPauseEligible(finished()), true)
  for (const patch of [
    { resultReady: false },
    { round: null },
    { owner: null },
    { net: 0 },
    { net: 10 },
    { limit: { ...limit, netLoss: 290, reserved: 10 } },
    { limit: { ...limit, remaining: 5 } },
    { limit: null },
  ])
    assert.equal(rule.exports.casinoPauseEligible({ ...finished(), ...patch }), false)
})
test('waits for the complete result and an extra second before opening', async () => {
  const h = harness({ ...finished(), resultReady: false })
  await h.tick(5000)
  assert.equal(h.modal.open.value, false)
  h.state.value.resultReady = true
  await h.tick(999)
  assert.equal(h.modal.open.value, false)
  await h.tick(1)
  assert.equal(h.modal.open.value, true)
  h.dispose()
})
test('dismissal is deduplicated across games and reloads for the same player and day', async () => {
  const h = harness()
  await h.tick(1000)
  assert.equal(h.modal.open.value, true)
  h.modal.close()
  h.state.value.round = 'round-2'
  await h.tick(2000)
  assert.equal(h.modal.open.value, false)
  h.dispose()
  const reload = harness(finished(), new Map(), h.storage)
  await reload.tick(1000)
  assert.equal(reload.modal.open.value, false)
  reload.dispose()
})
test('changing player or leaving before the reveal cancels the pending popup', async () => {
  const h = harness()
  h.state.value.owner = null
  await h.tick(2000)
  assert.equal(h.modal.open.value, false)
  h.dispose()
  const disposed = harness()
  disposed.dispose()
  await disposed.tick(2000)
  assert.equal(disposed.modal.open.value, false)
})
test('a later game day can show a fresh pause while the old day remains deduplicated', async () => {
  const h = harness()
  await h.tick(1000)
  h.modal.close()
  h.state.value = {
    ...finished(),
    round: 'new-day',
    limit: { ...limit, nextResetAt: '2026-12-06T03:00:00Z' },
  }
  await h.tick(1000)
  assert.equal(h.modal.open.value, true)
  h.dispose()
})
