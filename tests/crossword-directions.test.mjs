import assert from 'node:assert/strict'
import test from 'node:test'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

test('ordinary clue arrows stay straight, including explicit adjacent coordinates', () => {
  const { api: a } = crosswordSetup(false, ['app/utils/crosswordDirections.ts'])
  for (const down of [false, true]) {
    const entry = { row: 3, col: 4, down }
    const direction = a.crosswordDirection(entry)
    assert.equal(direction.displaced, false)
    assert.equal(direction.connector, null)
    assert.equal(direction.path, down ? 'M12 3V21M7 16L12 21L17 16' : 'M3 12H21M16 7L21 12L16 17')
    assert.equal(
      a.crosswordDirection({ ...entry, clueRow: down ? 2 : 3, clueCol: down ? 4 : 3 }).displaced,
      false,
    )
  }
})

test('På Tværs #2 displaced emoji and LOVBRUD connect to the first letter in the answer direction', () => {
  const { api: a } = crosswordSetup(false, ['app/utils/crosswordDirections.ts'])
  const entries = a.crosswordView(a.freshCrossword('2'), undefined, true).puzzle.entries
  const poop = entries.find((e) => e.icon === '💩')
  const down = entries.find((e) => e.clue === 'Emil laver mange')
  assert.ok(poop)
  assert.ok(down)
  const acrossDirection = a.crosswordDirection(poop)
  const downDirection = a.crosswordDirection(down)
  assert.equal(acrossDirection.displaced, true)
  assert.equal(downDirection.displaced, true)
  assert.ok(acrossDirection.path.startsWith('M3 4V12H21'))
  assert.ok(downDirection.path.startsWith('M4 3H12V21'))
  assert.ok(acrossDirection.connector.includes(`L${poop.col + 0.28} ${poop.row + 0.5}`))
  assert.ok(downDirection.connector.includes(`L${down.col + 0.5} ${down.row + 0.28}`))
  assert.equal(a.crosswordDirection({ ...poop, image: {} }).connector, null)
})
