import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { ref, computed, watch, nextTick, effectScope } from 'vue'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

test('comparison retains original correct/wrong letters and only adds display data for empty cells', () => {
  const { api: a } = crosswordSetup(false, ['app/utils/crosswordComparison.ts'])
  const letters = Object.freeze({ '0:0': 'A', '0:1': 'X' }),
    solution = Object.freeze({ '0:0': 'A', '0:1': 'B', '0:2': 'C' })
  const compared = a.crosswordComparisonCells(letters, solution)
  assert.equal(compared['0:0'].entered, 'A')
  assert.equal(compared['0:0'].wrong, false)
  assert.equal(compared['0:1'].entered, 'X')
  assert.equal(compared['0:1'].answer, 'B')
  assert.equal(compared['0:1'].wrong, true)
  assert.equal(compared['0:2'].entered, '')
  assert.equal(compared['0:2'].answer, 'C')
  assert.equal(compared['0:2'].wrong, false)
  assert.deepEqual(Object.keys(letters), ['0:0', '0:1'])
})
function page() {
  const h = crosswordSetup(),
    scope = effectScope(),
    exports = {},
    requests = []
  const puzzle = { revision: 'r1', entries: [], rows: 1, columns: 2 }
  const fixture = {
    puzzle,
    totalLetters: 2,
    players: [{ id: 'p', label: 'Test', letters: { '0:0': 'X' }, correctLetters: {} }],
  }
  let fail = false,
    mismatch = false
  const script = readFileSync('app/pages/admin/krydsord-deltagere.vue', 'utf8').match(
    /<script setup lang="ts">([\s\S]*?)<\/script>/,
  )[1]
  scope.run(() =>
    vm.runInNewContext(
      ts.transpileModule(
        script +
          '\nObject.assign(exports,{load,showFacit,answerKey,progress,selectedCounts,comparisonPending,comparisonError})',
        { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
      ).outputText,
      {
        exports,
        require: () => h.api,
        ref,
        computed,
        watch,
        definePageMeta: () => {},
        useHead: () => {},
        onMounted: () => {},
        useRoute: () => ({ query: { id: '3', player: 'p' } }),
        useAdmin: () => ({ admin: ref(true), check: async () => true }),
        $fetch: async (url) => {
          requests.push(url)
          if (url.endsWith('/progress')) return structuredClone(fixture)
          if (fail) throw Error('Kan ikke hente')
          return {
            puzzle: { ...puzzle, revision: mismatch ? 'r2' : 'r1' },
            solution: { '0:0': 'A', '0:1': 'B' },
          }
        },
      },
    ),
  )
  return {
    ...exports,
    requests,
    fixture,
    fail: (value) => (fail = value),
    mismatch: (value) => (mismatch = value),
    stop: () => scope.stop(),
  }
}
const flush = async () => {
  await nextTick()
  await Promise.resolve()
  await nextTick()
}
test('toggle loads admin facit once, preserves participant data/counts and switches back without saving', async () => {
  const p = page()
  try {
    await p.load()
    const before = JSON.stringify(p.progress.value),
      counts = JSON.stringify(p.selectedCounts.value)
    p.showFacit.value = true
    await flush()
    assert.ok(p.answerKey.value)
    assert.equal(p.comparisonPending.value, false)
    p.showFacit.value = false
    await flush()
    p.showFacit.value = true
    await flush()
    assert.equal(p.requests.filter((url) => url.endsWith('/solution')).length, 1)
    assert.equal(JSON.stringify(p.progress.value), before)
    assert.equal(JSON.stringify(p.selectedCounts.value), counts)
    assert.equal(p.progress.value.players[0].letters['0:0'], 'X')
  } finally {
    p.stop()
  }
})
test('failed or stale facit turns comparison off and permits a retry', async () => {
  const p = page()
  try {
    await p.load()
    p.fail(true)
    p.showFacit.value = true
    await flush()
    assert.equal(p.showFacit.value, false)
    assert.equal(p.comparisonPending.value, false)
    assert.ok(p.comparisonError.value)
    p.fail(false)
    p.mismatch(true)
    p.showFacit.value = true
    await flush()
    assert.equal(p.showFacit.value, false)
    assert.equal(p.answerKey.value, null)
    p.mismatch(false)
    p.showFacit.value = true
    await flush()
    assert.equal(p.showFacit.value, true)
    assert.ok(p.answerKey.value)
  } finally {
    p.stop()
  }
})
