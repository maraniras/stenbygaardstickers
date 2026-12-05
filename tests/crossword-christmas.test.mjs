import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync } from 'node:fs'
import sharp from 'sharp'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

const now = new Date('2026-12-20T12:00:00Z')
const game = (remote = false) => crosswordSetup(remote, ['server/data/crossword-christmas.ts'])

test('Christmas imports all 141 words, 689 cells and five unobstructed image clues without walls', () => {
  const { api: a } = game(),
    cells = new Map(),
    clues = new Set()
  assert.equal(a.CHRISTMAS_ENTRIES.length, 141)
  assert.equal(a.CHRISTMAS_COLUMNS, 47)
  assert.equal(a.CHRISTMAS_ROWS, 41)
  for (const [id, e] of a.CHRISTMAS_ENTRIES.entries()) {
    clues.add(`${e.row - (e.down ? 1 : 0)}:${e.col - (e.down ? 0 : 1)}`)
    for (let i = 0; i < e.answer.length; i++) {
      const row = e.row + (e.down ? i : 0),
        col = e.col + (e.down ? 0 : i),
        key = `${row}:${col}`
      assert.ok(row >= 0 && row < 41 && col >= 0 && col < 47)
      const cell = cells.get(key) ?? { letter: e.answer[i], owners: [] }
      assert.equal(cell.letter, e.answer[i])
      cell.owners.push({ id, down: e.down })
      cells.set(key, cell)
    }
  }
  assert.equal(cells.size, 689)
  assert.equal([...cells.values()].filter((c) => c.owners.length === 2).length, 212)
  for (const key of clues) assert.ok(!cells.has(key))
  for (const [key, c] of cells) {
    const [row, col] = key.split(':').map(Number)
    for (const down of [true, false]) {
      const neighbor = cells.get(`${row + (down ? 1 : 0)}:${col + (down ? 0 : 1)}`)
      if (neighbor)
        assert.ok(
          c.owners.some((p) => p.down === down && neighbor.owners.some((q) => q.id === p.id)),
        )
    }
  }
  const images = a.CHRISTMAS_ENTRIES.filter((e) => e.image)
  assert.equal(images.length, 5)
  const occupied = new Set()
  for (const { image: b } of images) {
    assert.ok(existsSync('public' + b.src))
    assert.ok(
      b.arrowRow >= b.row &&
        b.arrowRow < b.row + b.height &&
        b.arrowCol >= b.col &&
        b.arrowCol < b.col + b.width,
    )
    for (let y = b.row; y < b.row + b.height; y++)
      for (let x = b.col; x < b.col + b.width; x++) {
        const key = `${y}:${x}`
        assert.ok(!cells.has(key))
        assert.ok(!occupied.has(key))
        occupied.add(key)
      }
  }
  const bertramsen = images.find((e) => e.answer === 'BERTRAMSEN').image
  assert.equal(bertramsen.width, 4)
  assert.equal(bertramsen.height, 3)
  const snow = images.find((e) => e.answer === 'SNEDRIVE')
  assert.equal(snow.image.row + snow.image.height - 1, snow.row)
})

test('Christmas stays locked before its own start and preview never exposes answers', () => {
  const { api: a } = game(),
    state = a.freshCrossword('christmas')
  assert.equal(a.crosswordView(state, undefined, false, now).puzzle, undefined)
  assert.throws(() => a.submitCrossword(state, 'Anna', a.crosswordSolution('christmas'), now), {
    statusCode: 403,
  })
  const preview = a.crosswordView(state, undefined, true, now)
  assert.equal(preview.title, 'På Tværs: Jule Special')
  assert.equal(preview.winnerPrize, 500)
  assert.equal(preview.completionPrize, 50)
  assert.ok(preview.puzzle.entries.every((e) => !('answer' in e)))
  state.opensAt = now.toISOString()
  assert.equal(a.crosswordView(state, undefined, false, new Date(+now - 1)).puzzle, undefined)
  assert.ok(a.crosswordView(state, undefined, false, now).puzzle)
  assert.notEqual(
    preview.puzzle.revision,
    a.crosswordView(a.freshCrossword('2'), undefined, true, now).puzzle.revision,
  )
})

for (const remote of [false, true])
  test(`Christmas awards 500 and cosmetics to the winner and 50 to other completions exactly once (${remote})`, async () => {
    const { api: a, users } = game(remote),
      state = { ...a.freshCrossword('christmas'), opensAt: now.toISOString() },
      answers = a.crosswordSolution('christmas')
    users.set('anna', { name: 'Anna', devices: {} })
    assert.equal(a.submitCrossword(state, 'Anna', answers, now), true)
    assert.equal(a.submitCrossword(state, 'Emil', answers, now), true)
    for (let i = 0; i < 3; i++) {
      await a.settleCrosswordWinner(state)
      await a.settleCrosswordCompletion(state, 'Anna')
      await a.settleCrosswordCompletion(state, 'Emil')
    }
    assert.equal((await a.readEconomy('Anna')).balance, 500)
    assert.equal((await a.readEconomy('Emil')).balance, 50)
    assert.deepEqual(Array.from(users.get('anna').ownedFrames), ['crossword-christmas-winner'])
    assert.deepEqual(Array.from(users.get('anna').ownedBanners), ['crossword-christmas-winner'])
    assert.equal(a.equippedProfileFrame(users.get('anna')), 'crossword-christmas-winner')
    assert.equal(a.equippedProfileBanner(users.get('anna')), 'crossword-christmas-winner')
    assert.equal((await a.readCrossword('2')).winner, null)
    assert.equal((await a.readCrossword('marvel')).winner, null)
    assert.equal((await a.readCrossword()).winner, null)
  })

test('Christmas reward frame has a transparent portrait opening and a matching full-width banner', async () => {
  const { api: a } = game(),
    frame = a.profileFrame('crossword-christmas-winner'),
    banner = a.profileBanner('crossword-christmas-winner')
  assert.ok(frame && banner)
  assert.ok(existsSync('public' + frame.portrait.mask))
  const { data, info } = await sharp('public' + frame.image)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.equal(
    data[(Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4 + 3],
    0,
  )
  const b = await sharp('public' + banner.image).metadata()
  assert.equal(b.width / b.height, 3)
})
