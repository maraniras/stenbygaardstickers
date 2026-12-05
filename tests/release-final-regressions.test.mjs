import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import { computed, ref } from 'vue'

test('missing build assets return a direct uncached 404 without entering the HTML error renderer', () => {
  for (const dev of [true, false]) {
    let handler
    const source = readFileSync('server/middleware/missing-assets.ts', 'utf8').replaceAll(
      'import.meta.dev',
      String(dev),
    )
    const headers = {},
      event = { path: '/_app/old-release.js?v=1' }
    let status
    vm.runInNewContext(compile(source), {
      exports: {},
      defineEventHandler: (fn) => {
        handler = fn
        return fn
      },
      setHeader: (_event, key, value) => {
        headers[key] = value
      },
      setResponseStatus: (_event, code) => {
        status = code
      },
    })
    assert.equal(handler({ path: '/spil' }), undefined)
    const body = handler(event)
    if (dev) assert.equal(body, undefined)
    else {
      assert.equal(status, 404)
      assert.equal(headers['Cache-Control'], 'no-store')
      assert.match(headers['Content-Type'], /text\/plain/)
      assert.match(body, /Filen findes ikke/)
    }
  }
})

const compile = (source) =>
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText

function alerts(fetch) {
  const source = readFileSync('app/components/MarketPriceAlerts.vue', 'utf8')
    .split('<script setup lang="ts">')[1]
    .split('</script>')[0]
  const exports = {},
    states = new Map(),
    name = ref('Anna')
  vm.runInNewContext(
    compile(source + '\nexport { load, create, alarms, loading, error, target };'),
    {
      exports,
      require: () => ({ marketNumber: String }),
      ref,
      computed,
      defineProps: () => ({ company: { id: 'a' }, price: 10, quoteAt: '2026-12-05T10:00:00Z' }),
      useUser: () => ({ name, notify: ref({}) }),
      useState: (key, initial) => {
        if (!states.has(key)) states.set(key, ref(initial()))
        return states.get(key)
      },
      userToken: () => `token-${name.value}`,
      onMounted: () => {},
      watch: () => {},
      $fetch: fetch,
    },
  )
  return { ...exports, name }
}

test('price alerts recover from a failed load and discard older responses', async () => {
  let fetch = async () => {
    throw Error('Offline')
  }
  const a = alerts((...args) => fetch(...args))
  await a.load()
  assert.match(a.error.value, /kunne ikke hentes/)
  fetch = async () => [{ id: 'new', companyId: 'a' }]
  await a.load()
  assert.equal(a.error.value, '')
  assert.equal(a.alarms.value[0].id, 'new')
  let finish
  fetch = () =>
    new Promise((resolve) => {
      finish = resolve
    })
  const old = a.load()
  fetch = async () => [{ id: 'latest', companyId: 'a' }]
  await a.load()
  finish([{ id: 'stale', companyId: 'a' }])
  await old
  assert.equal(a.alarms.value[0].id, 'latest')
  assert.equal(a.loading.value, false)
})

test('pending alert loads cannot replace a newly created alarm or leak errors after logout', async () => {
  let finish
  const a = alerts((_url, options) =>
    options?.method === 'POST'
      ? Promise.resolve({ id: 'created', companyId: 'a' })
      : new Promise((resolve) => {
          finish = resolve
        }),
  )
  const old = a.load()
  a.target.value = 20
  await a.create()
  finish([])
  await old
  assert.equal(a.alarms.value[0].id, 'created')
  let reject
  const b = alerts(
    () =>
      new Promise((_resolve, fail) => {
        reject = fail
      }),
  )
  const pending = b.load()
  b.name.value = null
  await b.load()
  reject(Error('Offline'))
  await pending
  assert.equal(b.error.value, '')
  assert.equal(b.loading.value, false)
})

function update({ dialog = false, animation = '', sameBuild = false } = {}) {
  const handlers = new Map(),
    states = new Map()
  let reloads = 0
  vm.runInNewContext(compile(readFileSync('app/plugins/update.client.ts', 'utf8')), {
    exports: {},
    defineNuxtPlugin: (fn) => fn(),
    useRuntimeConfig: () => ({ app: { buildId: 'old' } }),
    useRouter: () => ({ currentRoute: ref({ path: '/spil/roulette' }) }),
    useState: (key) => {
      if (!states.has(key)) states.set(key, ref(key === animation))
      return states.get(key)
    },
    document: {
      querySelector: () => (dialog ? {} : null),
      querySelectorAll: () => [],
      addEventListener: () => {},
    },
    window: {
      addEventListener: (key, fn) => handlers.set(key, fn),
      location: { reload: () => reloads++ },
    },
    Date,
    setInterval: () => {},
    $fetch: async () => ({ id: sameBuild ? 'old' : 'new' }),
  })
  return { focus: () => handlers.get('focus')(), states, reloads: () => reloads }
}

test('new builds wait for roulette and open dialogs instead of reloading a live interaction', async () => {
  for (const options of [
    { dialog: true },
    { animation: 'roulette-animation' },
    { animation: 'crossword-animation' },
  ]) {
    const app = update(options)
    await app.focus()
    assert.equal(app.reloads(), 0)
    assert.equal(app.states.get('update-available').value, true)
  }
  const idle = update()
  await idle.focus()
  assert.equal(idle.reloads(), 1)
  const same = update({ sameBuild: true })
  await same.focus()
  assert.equal(same.reloads(), 0)
})
