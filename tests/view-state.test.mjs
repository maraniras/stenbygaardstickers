import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { computed, ref, watch, nextTick } from 'vue'

function compile(file, context) {
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    { exports, ...context },
  )
  return exports
}

test('view choices persist across instances, isolate profiles, and recover from unavailable storage', async () => {
  const state = ref({}),
    saved = new Map()
  const api = compile('app/composables/useViewState.ts', {
    computed,
    watch,
    useState: () => state,
    sessionStorage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) },
  })
  const profile = ref('Anna')
  const tab = api.useViewState(
    () => `profile:${profile.value}`,
    () => 'overview',
  )
  assert.equal(tab.value, 'overview')
  tab.value = 'badges'
  await nextTick()
  assert.equal(JSON.parse(saved.get('stenbygaard-view:profile:Anna')), 'badges')
  profile.value = 'Emil'
  assert.equal(tab.value, 'overview')
  tab.value = 'countries'
  await nextTick()
  profile.value = 'Anna'
  assert.equal(tab.value, 'badges')
  assert.equal(api.useViewState('profile:Anna', () => 'overview').value, 'badges')
  state.value = {}
  assert.equal(api.useViewState('profile:Emil', () => 'overview').value, 'countries')
  const blocked = compile('app/composables/useViewState.ts', {
    computed,
    watch,
    useState: () => ref({}),
    sessionStorage: {
      getItem() {
        throw Error('blocked')
      },
      setItem() {
        throw Error('full')
      },
    },
  })
  const value = blocked.useViewState('search', () => '')
  assert.equal(value.value, '')
  value.value = 'MIV'
  await nextTick()
  assert.equal(value.value, 'MIV')
})

test('scroll restoration waits for asynchronous content and yields to user input', () => {
  let notify,
    disconnected = false
  const listeners = new Map(),
    timers = new Set()
  const api = compile('app/utils/restoreScroll.ts', {
    MutationObserver: class {
      constructor(callback) {
        notify = callback
      }
      observe() {}
      disconnect() {
        disconnected = true
      }
    },
    setTimeout: (fn) => {
      timers.add(fn)
      return fn
    },
    clearTimeout: (fn) => timers.delete(fn),
  })
  let scroll = 0
  const element = {
    scrollHeight: 100,
    clientHeight: 100,
    get scrollTop() {
      return scroll
    },
    set scrollTop(v) {
      scroll = Math.min(v, this.scrollHeight - this.clientHeight)
    },
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
  }
  api.restoreContentScroll(element, 500)
  assert.equal(scroll, 0)
  assert.equal(disconnected, false)
  element.scrollHeight = 1000
  notify()
  assert.equal(scroll, 500)
  assert.equal(disconnected, true)
  assert.equal(timers.size, 0)
  assert.equal(listeners.size, 0)
  element.scrollHeight = 100
  disconnected = false
  api.restoreContentScroll(element, 500)
  listeners.get('pointerdown')()
  assert.equal(disconnected, true)
  assert.equal(listeners.size, 0)
  assert.equal(timers.size, 0)
})
