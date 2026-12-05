import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const source = readFileSync('public/app-startup.js', 'utf8')
function setup({
  path = '/spil',
  online = true,
  storedAppearance = 'system',
  dark = true,
  storageBlocked = false,
} = {}) {
  const handlers = new Map(),
    timers = new Map(),
    values = new Map()
  let time = 100000,
    count = 0,
    reloads = 0,
    busy = false
  const retry = { hidden: true },
    content = { children: [{}] }
  const root = { children: [{}], querySelector: () => content }
  const document = {
    documentElement: { dataset: {} },
    visibilityState: 'visible',
    addEventListener: (key, fn) => handlers.set(key, [...(handlers.get(key) || []), fn]),
    getElementById: (key) => (key === 'startup-retry' ? retry : key === '__nuxt' ? root : null),
    querySelector: () => (busy ? {} : null),
  }
  const window = {
    location: { pathname: path, reload: () => reloads++ },
    matchMedia: () => ({ matches: dark }),
    addEventListener: document.addEventListener,
  }
  const navigator = { onLine: online }
  const context = {
    document,
    window,
    navigator,
    Element: class {},
    localStorage: { getItem: () => storedAppearance },
    sessionStorage: {
      getItem: (key) => {
        if (storageBlocked) throw Error('Blocked')
        return values.get(key)
      },
      setItem: (key, value) => values.set(key, value),
    },
    Date: { now: () => time },
    setTimeout: (fn, delay) => {
      timers.set(++count, { fn, delay })
      return count
    },
    clearTimeout: (id) => timers.delete(id),
  }
  vm.runInNewContext(source, context)
  return {
    document,
    root,
    content,
    retry,
    navigator,
    get reloads() {
      return reloads
    },
    busy: (value) => {
      busy = value
    },
    advance: (ms) => {
      time += ms
    },
    emit: (type, event = {}) => handlers.get(type)?.forEach((fn) => fn(event)),
    run: (delay) => {
      for (const [id, timer] of [...timers])
        if (timer.delay === delay) {
          timers.delete(id)
          timer.fn()
        }
    },
  }
}

test('startup respects appearance before mounting and offers manual retry if boot stalls', () => {
  const a = setup()
  assert.equal(a.document.documentElement.dataset.appearance, 'dark')
  assert.equal(a.retry.hidden, true)
  a.run(15000)
  assert.equal(a.retry.hidden, false)
  assert.equal(a.reloads, 0)
  const light = setup({ storedAppearance: 'light' })
  assert.equal(light.document.documentElement.dataset.appearance, 'light')
  light.emit('stenbygaard:mounted')
  light.run(15000)
  assert.equal(light.retry.hidden, true)
})

test('Android resume recovers an empty mounted page once, but leaves healthy pages alone', () => {
  const a = setup()
  a.emit('stenbygaard:mounted')
  a.emit('pageshow', { persisted: true })
  a.run(1500)
  assert.equal(a.reloads, 0)
  a.content.children = []
  a.emit('resume')
  a.run(1500)
  assert.equal(a.reloads, 1)
  a.emit('visibilitychange')
  a.run(1500)
  assert.equal(a.reloads, 1)
  a.advance(61000)
  a.root.children = []
  a.emit('pageshow', { persisted: true })
  a.run(1500)
  assert.equal(a.reloads, 2)
})

test('recovery never reloads offline, before mounting, in forms, or without loop protection', () => {
  for (const options of [
    { online: false },
    { path: '/upload' },
    { path: '/admin' },
    { path: '/admin/stickers' },
    { storageBlocked: true },
  ]) {
    const a = setup(options)
    a.content.children = []
    a.emit('stenbygaard:mounted')
    a.emit('resume')
    a.run(1500)
    assert.equal(a.reloads, 0, JSON.stringify(options))
  }
  const a = setup()
  a.content.children = []
  a.emit('pageshow', { persisted: true })
  a.run(1500)
  assert.equal(a.reloads, 0)
  a.emit('stenbygaard:mounted')
  a.busy(true)
  a.emit('resume')
  a.run(1500)
  assert.equal(a.reloads, 0)
})
