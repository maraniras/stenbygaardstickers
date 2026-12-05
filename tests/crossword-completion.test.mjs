import assert from 'node:assert/strict'
import test from 'node:test'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

test('explosion assigns every real unit one shuffled slot with one final marker', () => {
  const { api: a } = crosswordSetup(false, ['app/utils/crosswordCompletion.ts'])
  const keys = ['letter:1:2', 'clue:0:2', 'image:1', 'decoration:logo']
  const plan = a.crosswordExplosionPlan(keys, false, () => 0.1)
  assert.deepEqual(new Set(plan.map((item) => item.key)), new Set(keys))
  assert.notDeepEqual(
    plan.map((item) => item.key),
    keys,
  )
  assert.equal(plan.filter((item) => item.last).length, 1)
  assert.equal(plan.at(-1).last, true)
  assert.equal(plan.at(-1).delay, 2600)
  assert.ok(plan.every((item, index) => !index || item.delay > plan[index - 1].delay))
  assert.equal(a.crosswordExplosionPlan(keys, true, () => 0.1).at(-1).delay, 350)
  assert.equal(a.crosswordExplosionPlan([]).length, 0)
})

test('completion wave follows physical distance at constant speed rather than tile count', () => {
  const { api: a } = crosswordSetup(false, ['app/utils/crosswordCompletion.ts'])
  const puzzle = {
    rows: 11,
    columns: 11,
    entries: [{ row: 5, col: 0, length: 11, down: false, clueRow: 0, clueCol: 0 }],
  }
  assert.equal(a.crosswordCompletionRadius(puzzle, 5, 5), 0)
  assert.equal(a.crosswordCompletionRadius(puzzle, 4, 5), a.crosswordCompletionRadius(puzzle, 5, 6))
  const near = a.crosswordCompletionRadius(puzzle, 5, 6)
  assert.equal(a.crosswordCompletionRadius(puzzle, 5, 9), near * 4)
})

test('green animation contains only answer cells and skips previously green letters on all boards', () => {
  const { api: a } = crosswordSetup(false, ['app/utils/crosswordCompletion.ts'])
  for (const id of ['1', '2', '3', 'marvel', 'christmas']) {
    const puzzle = a.crosswordView(a.freshCrossword(id), undefined, true).puzzle
    const expected = new Set()
    for (const e of puzzle.entries) {
      for (let n = 0; n < e.length; n++)
        expected.add(`${e.row + (e.down ? n : 0)}:${e.col + (e.down ? 0 : n)}`)
    }
    const tiles = a.crosswordCompletionTiles(puzzle)
    assert.equal(tiles.length, expected.size)
    assert.deepEqual(new Set(tiles.map((t) => `${t.row}:${t.col}`)), expected)
    const first = tiles[0]
    const green = { [`${first.row}:${first.col}`]: true }
    const remaining = a.crosswordCompletionTiles(puzzle, green)
    assert.equal(remaining.length, tiles.length - 1)
    assert.ok(!remaining.some((t) => green[`${t.row}:${t.col}`]))
    for (let n = 1; n < tiles.length; n++)
      assert.ok(
        (tiles[n].row - (puzzle.rows - 1) / 2) ** 2 +
          (tiles[n].col - (puzzle.columns - 1) / 2) ** 2 >=
          (tiles[n - 1].row - (puzzle.rows - 1) / 2) ** 2 +
            (tiles[n - 1].col - (puzzle.columns - 1) / 2) ** 2,
        'green wave expands from the centre',
      )
  }
})

test('winner rewards match the actual competition, with only bananas for other solvers', () => {
  const { api: a } = crosswordSetup(false, ['app/utils/crosswordRewards.ts'])
  for (const [id, bananas, badge, physical] of [
    ['1', 1000, true, true],
    ['marvel', 500, true, false],
    ['2', 1000, false, false],
    ['3', 1000, false, false],
    ['christmas', 500, false, false],
  ]) {
    const winner = a.crosswordCompletionRewards(id, true)
    assert.equal(winner.bananas, bananas)
    assert.equal(
      winner.items.some((item) => item.kind === 'badge'),
      badge,
    )
    assert.equal(
      winner.items.some((item) => item.kind === 'physical'),
      physical,
    )
    assert.ok(winner.items.some((item) => item.kind === 'frame'))
    assert.ok(winner.items.some((item) => item.kind === 'banner'))
    const solver = a.crosswordCompletionRewards(id, false)
    assert.equal(solver.items.length, 0)
    assert.equal(solver.bananas, id === '1' ? 0 : 50)
  }
  assert.equal(a.crosswordCompletionRewards('2', true, 1234).bananas, 1234)
  assert.equal(a.crosswordCompletionRewards('2', false, 0).bananas, 0)
})

test('completed answer colours and letters survive reopening, and answers stay private to that solver', () => {
  const { api: a } = crosswordSetup(false)
  const state = a.freshCrossword('2')
  state.finished['u:anna'] = '2026-12-04T12:00:00Z'
  const reopened = a.crosswordView(state, 'Anna')
  assert.equal(reopened.completed, true)
  assert.equal(Object.keys(reopened.completedLetters).length, 592)
  assert.deepEqual(reopened.completedLetters, a.crosswordSolution('2'))
  assert.equal(a.crosswordView(state, 'Else').completedLetters, undefined)
  assert.equal(a.crosswordView(state).completedLetters, undefined)
  assert.equal(a.crosswordView(state, 'Anna', true).completedLetters, undefined)
})
test('rewards release no earlier than five seconds after the title finishes, surviving stale callbacks', () => {
  const { api: a } = crosswordSetup(false, ['app/utils/crosswordCompletion.ts'])
  const tasks = new Map()
  let now = 0,
    next = 0,
    active = false,
    closed = 0
  const gate = a.createCrosswordRewardGate(
    (value) => {
      active = value
    },
    (fn, delay) => {
      tasks.set(++next, { fn, at: now + delay })
      return next
    },
    (id) => tasks.delete(id),
  )
  const advance = (ms) => {
    now += ms
    for (const [id, task] of [...tasks])
      if (task.at <= now) {
        tasks.delete(id)
        task.fn()
      }
  }
  const id = gate.begin()
  const timing = a.crosswordCompletionTiming()
  gate.playing(id, timing.total, () => closed++)
  advance(timing.total)
  gate.finished(id, () => closed++)
  advance(4999)
  assert.equal(active, true)
  assert.equal(closed, 0)
  advance(1)
  assert.equal(active, false)
  assert.equal(closed, 1)
  const old = gate.begin(),
    current = gate.begin()
  gate.finished(old, () => closed++)
  gate.cancel(old)
  assert.equal(active, true)
  gate.cancel(current)
  assert.equal(active, false)
  const fallback = gate.begin()
  gate.playing(fallback, 1000, () => closed++)
  advance(6999)
  assert.equal(active, true)
  advance(1)
  assert.equal(active, false)
  assert.ok(a.crosswordCompletionTiming(true).total < timing.total)
  const backgrounded = gate.begin()
  gate.playing(
    backgrounded,
    timing.total,
    () => closed++,
    () => false,
  )
  advance(timing.total + 20000)
  assert.equal(active, true, 'nominal duration must not release rewards while CSS is still paused')
  gate.finished(backgrounded, () => closed++)
  advance(4999)
  assert.equal(active, true)
  advance(1)
  assert.equal(active, false)
})
