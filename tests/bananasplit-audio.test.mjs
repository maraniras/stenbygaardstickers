import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { ref } from 'vue'
const compile = (path) =>
  ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
function engine() {
  const nodes = []
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} })
  const ctx = {
    state: 'running',
    currentTime: 10,
    destination: {},
    closed: 0,
    createGain: () => ({ gain: param(), connect() {}, disconnect() {} }),
    createOscillator() {
      const n = {
        frequency: param(),
        connect() {},
        disconnect() {
          this.disconnected = true
        },
        start(at) {
          this.started = at
        },
        stop(at) {
          this.stopped = at
        },
      }
      nodes.push(n)
      return n
    },
    async close() {
      this.closed++
    },
  }
  const exports = {}
  vm.runInNewContext(compile('app/utils/bananasplitAudio.ts'), { exports })
  return { ctx, nodes, audio: exports.createBananasplitAudio(ctx) }
}
test('sound effects are bounded short notes and stopping removes all scheduled voices', () => {
  for (const kind of ['good', 'rotten', 'cashout', 'maximum']) {
    const { ctx, nodes, audio } = engine()
    audio.result(kind)
    assert.ok(nodes.length > 0 && nodes.length <= 4)
    assert.ok(nodes.every((n) => n.started >= 10 && n.stopped > n.started && n.stopped <= 10.6))
    audio.stop()
    assert.ok(nodes.every((n) => n.disconnected && n.stopped === undefined))
    audio.dispose()
    audio.dispose()
    assert.equal(ctx.closed, 1)
    const count = nodes.length
    audio.result(kind)
    assert.equal(nodes.length, count)
  }
})
function sound(saved = 'on', supported = true) {
  const calls = { created: 0, result: [], choices: 0, stops: 0, disposed: 0 }
  const storage = new Map([['stenbygaard-bananasplit-sound', saved]]),
    listeners = new Map(),
    mounts = [],
    unmounts = []
  const doc = {
    hidden: false,
    addEventListener: (key, fn) => listeners.set(key, fn),
    removeEventListener: (key) => listeners.delete(key),
  }
  class Context {
    state = 'running'
    constructor() {
      calls.created++
    }
    async resume() {}
  }
  const exports = {}
  vm.runInNewContext(compile('app/composables/useBananasplitSound.ts'), {
    exports,
    ref,
    window: { AudioContext: supported ? Context : undefined },
    document: doc,
    localStorage: { getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    onMounted: (fn) => mounts.push(fn),
    onBeforeUnmount: (fn) => unmounts.push(fn),
    require: () => ({
      createBananasplitAudio: () => ({
        choose() {
          calls.choices++
        },
        result(kind) {
          calls.result.push(kind)
        },
        stop() {
          calls.stops++
        },
        dispose() {
          calls.disposed++
        },
      }),
    }),
  })
  const api = exports.useBananasplitSound()
  mounts.forEach((fn) => fn())
  return { ...api, calls, storage, doc, listeners, unmount: () => unmounts.forEach((fn) => fn()) }
}
test('audio is gesture unlocked, mute persists and hidden pages cannot play result sounds', () => {
  const a = sound()
  a.result('good')
  assert.equal(a.calls.created, 0)
  a.unlock()
  a.choose()
  a.result('good')
  assert.equal(a.calls.created, 1)
  assert.equal(a.calls.choices, 1)
  assert.deepEqual(a.calls.result, ['good'])
  a.toggle()
  assert.equal(a.storage.get('stenbygaard-bananasplit-sound'), 'off')
  a.result('cashout')
  assert.deepEqual(a.calls.result, ['good'])
  a.toggle()
  a.doc.hidden = true
  a.listeners.get('visibilitychange')()
  assert.ok(a.calls.stops >= 2)
  a.result('rotten')
  assert.deepEqual(a.calls.result, ['good'])
  a.doc.hidden = false
  a.result('maximum')
  assert.deepEqual(a.calls.result, ['good', 'maximum'])
  a.unmount()
  assert.equal(a.calls.disposed, 1)
  assert.equal(a.listeners.size, 0)
  a.result('cashout')
  assert.equal(a.calls.result.length, 2)
  const muted = sound('off')
  muted.unlock()
  assert.equal(muted.calls.created, 0)
  muted.unmount()
})
test('unavailable browser audio never blocks gameplay calls', () => {
  const a = sound('on', false)
  assert.doesNotThrow(() => {
    a.unlock()
    a.choose()
    a.result('good')
    a.toggle()
    a.unmount()
  })
  assert.equal(a.calls.created, 0)
})
