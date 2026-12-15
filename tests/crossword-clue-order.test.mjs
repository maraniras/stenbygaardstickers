import test from 'node:test'
import assert from 'node:assert/strict'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

test('all registered boards place down clues below across clues without changing entry identities', (t) => {
  const { api: a } = crosswordSetup(false, ['app/utils/crosswordClues.ts'])
  for (const id of ['1', 'marvel', '2', 'christmas', '3', '4']) {
    const entries = a.crosswordView(a.freshCrossword(id), undefined, true).puzzle.entries
    const before = JSON.stringify(entries)
    const groups = a.crosswordClueCells(entries)
    let shared = 0
    let reordered = 0
    for (const indices of groups.values()) {
      if (indices.length < 2) continue
      shared++
      if (indices.some((index, i) => i > 0 && index < indices[i - 1])) reordered++
      const down = indices.map((index) => entries[index].down)
      for (let i = 1; i < down.length; i++) assert.ok(Number(down[i]) >= Number(down[i - 1]), id)
    }
    assert.equal(JSON.stringify(entries), before)
    t.diagnostic(`${id}: ${shared} shared clue cells checked, ${reordered} reordered`)
  }
})
