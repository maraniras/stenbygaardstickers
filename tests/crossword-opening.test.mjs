import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
const exports = {}
vm.runInNewContext(
  ts.transpileModule(readFileSync('app/utils/crosswordOpening.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  { exports },
)
const { crosswordOpeningKey, shouldPlayCrosswordOpening, crosswordOpeningTiles } = exports

test('opening is once per puzzle and user, independent of puzzle hotfix revisions', () => {
  assert.equal(crosswordOpeningKey('3', 'ANNA'), crosswordOpeningKey('3', 'Anna'))
  assert.notEqual(crosswordOpeningKey('2', 'Anna'), crosswordOpeningKey('3', 'Anna'))
  assert.notEqual(crosswordOpeningKey('3', 'Anna'), crosswordOpeningKey('3', 'Emil'))
  const first = { enabled: true, hasProgress: false, seen: false, reducedMotion: false }
  assert.equal(shouldPlayCrosswordOpening(first), true)
  for (const flag of ['preview', 'readOnly', 'completed', 'hasProgress', 'seen', 'reducedMotion'])
    assert.equal(shouldPlayCrosswordOpening({ ...first, [flag]: true }), false)
  assert.equal(shouldPlayCrosswordOpening({ ...first, enabled: false }), false)
})

test('opening draws real occupied cells and clues without letters or invented empty tiles', () => {
  const puzzle = {
    rows: 4,
    columns: 4,
    entries: [
      { row: 1, col: 1, down: false, length: 3 },
      { row: 1, col: 1, down: true, length: 2 },
      { row: 3, col: 2, down: false, length: 1, image: { row: 2, col: 2, width: 1, height: 1 } },
    ],
  }
  const tiles = crosswordOpeningTiles(puzzle)
  assert.equal(tiles.filter((t) => !t.clue).length, 5)
  assert.equal(tiles.filter((t) => t.clue).length, 2)
  assert.equal(new Set(tiles.map((t) => t.row + ':' + t.col)).size, tiles.length)
  assert.ok(tiles.every((t) => !('letter' in t) && !('answer' in t)))
})

test('board builds outwards from its centre with each occupied cell appearing once', () => {
  const tiles = crosswordOpeningTiles({
    rows: 5,
    columns: 5,
    entries: Array.from({ length: 5 }, (_, row) => ({
      row,
      col: 0,
      down: false,
      length: 5,
      image: {},
    })),
  })
  assert.equal(tiles.length, 25)
  assert.equal(`${tiles[0].row}:${tiles[0].col}`, '2:2')
  const distance = (tile) => (tile.row - 2) ** 2 + (tile.col - 2) ** 2
  for (let i = 1; i < tiles.length; i++) assert.ok(distance(tiles[i]) >= distance(tiles[i - 1]))
  assert.equal(new Set(tiles.map((tile) => `${tile.row}:${tile.col}`)).size, 25)
  assert.equal(tiles.slice(1, 5).filter((tile) => distance(tile) === 1).length, 4)
})
test('opening closes automatically and cancels its timer when unmounted', () => {
  const mounted = [],
    unmounted = [],
    events = [],
    cancelled = []
  let scheduled
  const source = readFileSync('app/components/CrosswordOpening.vue', 'utf8').match(
    /<script setup lang="ts">([\s\S]*?)<\/script>/,
  )[1]
  vm.runInNewContext(
    ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    {
      exports: {},
      require: () => ({ crosswordOpeningTiles }),
      defineProps: () => ({ title: 'På Tværs #3', puzzle: { rows: 2, columns: 2, entries: [] } }),
      defineEmits: () => (event) => events.push(event),
      onMounted: (fn) => mounted.push(fn),
      onBeforeUnmount: (fn) => unmounted.push(fn),
      setTimeout: (fn, delay) => {
        scheduled = { fn, delay }
        return 42
      },
      clearTimeout: (id) => cancelled.push(id),
    },
  )
  mounted.forEach((fn) => fn())
  assert.equal(scheduled.delay, 5200)
  scheduled.fn()
  assert.deepEqual(events, ['close'])
  unmounted.forEach((fn) => fn())
  assert.deepEqual(cancelled, [42])
})
