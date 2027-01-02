import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import sharp from 'sharp'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

test('#4 has its own complete board and stays locked until its scheduled start', () => {
  const { api: a } = crosswordSetup()
  const now = new Date('2026-12-20T12:00:00Z')
  const state = a.freshCrossword('4')
  assert.equal(a.crosswordView(state, 'Anna', false, now).puzzle, undefined)
  assert.throws(() => a.submitCrossword(state, 'Anna', a.crosswordSolution('4'), now), {
    statusCode: 403,
  })
  const preview = a.crosswordView(state, 'Anna', true, now)
  assert.equal(preview.title, 'På Tværs #4')
  assert.equal(preview.winnerPrize, 1000)
  assert.equal(preview.completionPrize, 50)
  assert.equal(preview.puzzle.entries.length, 130)
  assert.ok(preview.puzzle.entries.every((e) => !('answer' in e)))
  assert.equal(Object.keys(a.crosswordSolution('4')).length, 517)
  assert.notEqual(
    preview.puzzle.revision,
    a.crosswordView(a.freshCrossword('1'), undefined, true, now).puzzle.revision,
  )
  a.scheduleCrossword(state, '2026-12-20T13:00', new Date(+now - 60_000))
  assert.equal(a.crosswordView(state, undefined, false, new Date(+now - 1)).open, false)
  assert.equal(a.crosswordView(state, undefined, false, now).open, true)
  assert.equal(a.crosswordAdminProgress(state, []).totalLetters, 517)
})

test('#4 imports the accepted 130 answers, 517 cells, 207 crossings and seven photos and a sloth icon', () => {
  const { api: a } = crosswordSetup(false, ['server/data/crossword-4.ts'])
  const es = a.CROSSWORD_4_ENTRIES,
    cells = new Map(),
    clues = new Set()
  assert.equal(a.CROSSWORD_4_COLUMNS, 25)
  assert.equal(a.CROSSWORD_4_ROWS, 39)
  const draft = JSON.parse(
    readFileSync('docs/designs/crossword-4/layout-v23/best-layout.json', 'utf8'),
  )
  assert.deepEqual(
    Array.from(es, (e) => e.answer),
    draft.placed.map((p) => draft.entries[p.id].word),
  )
  for (const [id, e] of es.entries()) {
    if (!e.image)
      clues.add(
        (e.clueRow ?? e.row - (e.down ? 1 : 0)) + ':' + (e.clueCol ?? e.col - (e.down ? 0 : 1)),
      )
    for (let i = 0; i < e.answer.length; i++) {
      const row = e.row + (e.down ? i : 0),
        col = e.col + (e.down ? 0 : i),
        key = row + ':' + col
      assert.ok(row >= 0 && row < 39 && col >= 0 && col < 25)
      const c = cells.get(key) || { letter: e.answer[i], owners: [] }
      assert.equal(c.letter, e.answer[i])
      assert.ok(!c.owners.some((p) => p.down === e.down))
      c.owners.push({ id, down: e.down })
      cells.set(key, c)
    }
  }
  assert.equal(cells.size, 517)
  assert.equal([...cells.values()].filter((c) => c.owners.length === 2).length, 207)
  for (const key of clues) assert.ok(!cells.has(key))
  for (const [key, c] of cells) {
    const [row, col] = key.split(':').map(Number)
    for (const down of [true, false]) {
      const n = cells.get(row + (down ? 1 : 0) + ':' + (col + (down ? 0 : 1)))
      if (n) assert.ok(c.owners.some((p) => p.down === down && n.owners.some((q) => q.id === p.id)))
    }
  }
  const occupied = new Set(),
    photos = es.filter((e) => e.image)
  assert.equal(photos.length, 8)
  for (const { image: b } of photos) {
    assert.ok(existsSync('public' + b.src))
    assert.ok(
      b.arrowRow >= b.row &&
        b.arrowRow < b.row + b.height &&
        b.arrowCol >= b.col &&
        b.arrowCol < b.col + b.width,
    )
    for (let y = b.row; y < b.row + b.height; y++)
      for (let x = b.col; x < b.col + b.width; x++) {
        const k = y + ':' + x
        assert.ok(!cells.has(k) && !clues.has(k) && !occupied.has(k))
        occupied.add(k)
      }
  }
  const sizes = {
    BANK: [3, 2],
    TYVESYVOGTYVE: [2, 3],
    SLALOM: [2, 2],
    SESAM: [3, 3],
    ENERGIBAR: [2, 2],
    TRI: [2, 2],
    AMAZON: [2, 2],
    MUHAMMED: [1, 1],
  }
  for (const [answer, size] of Object.entries(sizes)) {
    const image = es.find((e) => e.answer === answer).image
    assert.deepEqual([image.width, image.height], size)
  }
  const sloth = es.find((e) => e.answer === 'MUHAMMED').image
  assert.equal(sloth.src, '/games/crossword-4/dovendyr.svg')
  assert.equal(sloth.alt, 'Dovendyr')
  const sesam = es.find((e) => e.answer === 'SESAM')
  assert.equal(sesam.image.row + sesam.image.height - 1, sesam.row)
})
for (const remote of [false, true])
  test(`#4 winner entitlement awards its own 1000 and cosmetics once (${remote})`, async () => {
    const { api: a, users } = crosswordSetup(remote)
    const state = a.freshCrossword('4')
    state.winner = { name: 'Anna', at: '2026-12-03T12:00:00Z' }
    state.finished = {
      'u:anna': state.winner,
      'u:emil': { name: 'Emil', at: '2026-12-03T13:00:00Z' },
    }
    await Promise.all(Array.from({ length: 3 }, () => a.settleCrosswordWinner(state)))
    await Promise.all(Array.from({ length: 3 }, () => a.settleCrosswordCompletion(state, 'Emil')))
    const winner = await a.readEconomy('Anna'),
      other = await a.readEconomy('Emil')
    assert.equal(winner.history.filter((t) => t.id === 'crossword:4:winner').length, 1)
    assert.equal(winner.history.find((t) => t.id === 'crossword:4:winner').amount, 1000)
    assert.equal(other.history.find((t) => t.id === 'crossword:4:completed').amount, 50)
    assert.deepEqual(Array.from(users.get('anna').ownedFrames), ['crossword-4-winner'])
    assert.deepEqual(Array.from(users.get('anna').ownedBanners), ['crossword-4-winner'])
  })
test('#4 reward artwork is registered outside the shop and portrait aperture is transparent', async () => {
  const { api: a } = crosswordSetup(),
    frame = a.profileFrame('crossword-4-winner'),
    banner = a.profileBanner('crossword-4-winner')
  assert.ok(frame && banner)
  assert.equal(a.PROFILE_BANNERS.filter((b) => b.id === banner.id).length, 1)
  assert.ok(!a.SHOP_PROFILE_FRAMES.some((f) => f.id === frame.id))
  assert.ok(!a.SHOP_PROFILE_BANNERS.some((b) => b.id === banner.id))
  assert.ok(existsSync('public' + frame.portrait.mask))
  const { data, info } = await sharp('public' + frame.image)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.equal(data[(500 * info.width + 500) * 4 + 3], 0)
  const b = await sharp('public' + banner.image).metadata()
  assert.equal(b.width / b.height, 3)
})
