import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { ref, computed } from 'vue'
import { setup } from './helpers/economy-harness.mjs'

function client(dev, demo) {
  const h = setup(false, ['app/utils/marketPreview.ts'])
  const states = new Map(),
    calls = [],
    mounted = [],
    watches = []
  const realAccount = { favorites: ['real-company'], holdings: [], history: [{ id: 'real-trade' }] }
  states.set('market-account', ref(realAccount))
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(
      readFileSync('app/composables/useMarket.ts', 'utf8').replaceAll(
        'import.meta.dev',
        String(dev),
      ),
      {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      },
    ).outputText,
    {
      exports,
      require: (path) =>
        path.includes('marketPreview') ? h.load('app/utils/marketPreview.ts') : h.api,
      ref,
      computed,
      useRoute: () => ({ query: demo ? { demo: '1' } : {} }),
      useUser: () => ({ name: ref('Anna') }),
      useState: (key, initial) => {
        if (!states.has(key)) states.set(key, ref(initial()))
        return states.get(key)
      },
      useViewState: (_key, initial) => ref(initial()),
      watch: (_source, fn) => watches.push(fn),
      onMounted: (fn) => mounted.push(fn),
      onBeforeUnmount: () => {},
      userToken: () => 'real-user-token',
      queueMicrotask,
      $fetch: async (url) => {
        calls.push(url)
        throw Error('API unavailable')
      },
    },
  )
  return { m: exports.useMarket(), calls, mounted, watches, states, realAccount }
}

test('local market demo makes no API calls and never exposes or modifies a cached real account', async () => {
  const { m, calls, mounted, watches, states, realAccount } = client(true, true)
  await mounted[0]()
  await m.refresh()
  for (const fn of watches) await fn()
  assert.equal(m.companies.value.length, 24)
  assert.ok(m.series.value.length > 0)
  assert.ok(m.portfolios.value.length > 0)
  assert.equal(m.account.value, null)
  assert.equal(m.tradingEnabled.value, false)
  await m.favorite(m.companies.value[0].id)
  assert.equal(m.favorites.value.length, 1)
  assert.deepEqual(calls, [])
  assert.equal(states.get('market-account').value.history[0].id, realAccount.history[0].id)
  assert.deepEqual(states.get('market-account').value.favorites, realAccount.favorites)
})

test('production ignores the demo query and never substitutes dummy firms when loading fails', async () => {
  const { m, calls } = client(false, true)
  assert.equal(m.demo.value, false)
  assert.equal(m.companies.value.length, 0)
  await m.refresh()
  assert.deepEqual(calls, ['/api/market'])
  assert.equal(m.companies.value.length, 0)
  assert.equal(m.tradingEnabled.value, false)
  assert.ok(m.error.value)
})
