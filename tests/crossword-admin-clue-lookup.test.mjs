import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

test('admin clue lookup preserves every entry identity across all boards, including repeated/photo clues', () => {
  const { api: a } = crosswordSetup(false, ['app/utils/crosswordClueOptions.ts'])
  for (const id of a.CROSSWORD_IDS) {
    const entries = a.crosswordView(a.freshCrossword(id), undefined, true).puzzle.entries
    const options = a.crosswordClueOptions(entries)
    assert.equal(options.length, entries.length)
    assert.equal(new Set(options.map((o) => o.index)).size, entries.length)
    for (const option of options) {
      const entry = entries[option.index]
      assert.ok(option.label.includes(`${entry.length} bogstaver`))
      assert.ok(option.label.includes(entry.down ? '↓ Lodret' : '→ Vandret'))
      assert.ok(option.label.includes(`R${entry.row + 1}, F${entry.col + 1}`))
      assert.equal('answer' in option, false)
    }
  }
  const clues = [
    { clue: 'Julesmåkage', length: 10, row: 0, col: 1, down: false },
    { clue: 'Julesmåkage', length: 13, row: 2, col: 3, down: true },
    { clue: 'Se ikon', icon: '🐝', length: 2, row: 4, col: 5, down: false },
    { clue: 'Se billede', image: { alt: 'Se billede' }, length: 4, row: 6, col: 7, down: false },
  ]
  const matches = a.crosswordClueOptions(clues, '  JULESMÅKAGE ')
  assert.deepEqual(
    Array.from(matches, (o) => o.index),
    [0, 1],
  )
  assert.notEqual(matches[0].label, matches[1].label)
  assert.equal(a.crosswordClueOptions(clues, '🐝')[0].index, 2)
  assert.equal(a.crosswordClueOptions(clues, 'billedledetråd')[0].index, 3)
  assert.equal(a.crosswordClueOptions(clues, 'findes ikke').length, 0)
})

test('admin lookup centers the selected word, uses its first cell and rejects invalid/non-admin choices', async () => {
  const source = readFileSync('app/components/CrosswordBoard.vue', 'utf8')
  const fn = source.slice(
    source.indexOf('async function findClue('),
    source.indexOf('const cursor =', source.indexOf('async function findClue(')),
  )
  assert.ok(fn.startsWith('async function findClue('))
  const scrolls = [],
    choices = [],
    selected = { value: 0 },
    cursor = { value: '0:0' },
    props = { readOnly: true }
  const boxes = [
    { left: 600, right: 620, top: 700, bottom: 720 },
    { left: 620, right: 640, top: 700, bottom: 720 },
  ]
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(fn + '\nexports.findClue=findClue', {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    {
      exports,
      props,
      selected,
      cursor,
      entries: [{}, {}],
      wordCells: [[{ key: '0:0' }], [{ key: '8:9' }]],
      chooseWord: (index) => {
        choices.push(index)
        selected.value = index
        cursor.value = '9:9'
      },
      nextTick: async () => {},
      board: {
        value: { querySelectorAll: () => boxes.map((b) => ({ getBoundingClientRect: () => b })) },
      },
      boardViewport: {
        value: {
          scrollLeft: 10,
          scrollTop: 20,
          getBoundingClientRect: () => ({ left: 100, top: 200, width: 300, height: 400 }),
          scrollTo: (opts) => scrolls.push(opts),
        },
      },
      window: { matchMedia: () => ({ matches: false }) },
    },
  )
  await exports.findClue('1')
  assert.equal(selected.value, 1)
  assert.equal(cursor.value, '8:9')
  assert.equal(scrolls[0].left, 380)
  assert.equal(scrolls[0].top, 330)
  assert.equal(scrolls[0].behavior, 'smooth')
  for (const invalid of ['', '-1', '1.5', 'garbage', '99']) await exports.findClue(invalid)
  props.readOnly = false
  await exports.findClue('0')
  assert.equal(choices.length, 1)
})
