import assert from 'node:assert/strict'
import test from 'node:test'
import { setup } from './helpers/economy-harness.mjs'
import { crosswordSetup } from './helpers/crossword-harness.mjs'

const at = new Date('2026-12-05T10:00:00Z')
const context = { stickers: [], ratings: {}, comments: {} }
function wallet(a) {
  const record = a.freshEconomy()
  record.claims.welcome = true
  return record
}
const earned = (a, record, id) =>
  a.newBadges(a.publicEconomy(record)).find((b) => b.id === id).earned

test('a durable shop receipt earns Ny garderobe once, without requiring the cosmetic grant to finish', () => {
  const { api: a } = setup()
  const r = wallet(a)
  a.settleEconomy(r, 'Anna', context, at)
  assert.equal(earned(a, r, 'shop-first-purchase'), false)
  r.shopPurchases = {
    'frames:bananbande': {
      key: 'frames:bananbande',
      category: 'frames',
      itemId: 'bananbande',
      price: 1000,
      requestId: 'purchase-receipt-test',
      at: at.toISOString(),
    },
  }
  a.settleEconomy(r, 'Anna', context, at)
  assert.equal(earned(a, r, 'shop-first-purchase'), true)
  assert.equal(r.balance, 25)
  a.settleEconomy(r, 'Anna', context, at)
  assert.equal(r.balance, 25)
  assert.equal(r.history.filter((t) => t.id === 'badge:shop-first-purchase').length, 1)
})

test('Dresscode recognizes equipped and default winner cosmetics, respects opt-outs and remains earned after removal', () => {
  const { api: a } = setup()
  const r = wallet(a)
  const profile = { ownedFrames: ['original-winner'], ownedBanners: ['original-winner'] }
  a.recordProfileDresscode(r, { ...profile, bannerHidden: true }, at)
  assert.equal(r.profileDressedAt, undefined)
  a.recordProfileDresscode(r, { frame: 'original-winner' }, at)
  assert.equal(r.profileDressedAt, undefined)
  a.recordProfileDresscode(r, profile, at)
  a.settleEconomy(r, 'Anna', context, at)
  assert.equal(earned(a, r, 'profile-dresscode'), true)
  assert.equal(r.balance, 25)
  a.recordProfileDresscode(r, { frameHidden: true, bannerHidden: true }, at)
  a.settleEconomy(r, 'Anna', context, at)
  assert.equal(earned(a, r, 'profile-dresscode'), true)
  assert.equal(r.balance, 25)
})

test('all four lifelines disqualify an unaided completion; morning feedback and failed attempts do not', () => {
  const { api: a } = setup()
  const finished = { at: at.toISOString(), lifelineBadgeEligible: true }
  for (const kind of ['letter', 'steal', 'fifty', 'word']) {
    const r = wallet(a)
    if (kind === 'letter') r.crosswordLetterPurchases = { 2: ['1:1'] }
    if (kind === 'fifty')
      r.crosswordLifelines = { 2: { fifty: { '1:1': ['A', 'B'] }, wordChecks: [] } }
    if (kind === 'word')
      r.crosswordLifelines = {
        2: { fifty: {}, wordChecks: [{ entry: 0, answer: 'TEST', correct: false }] },
      }
    assert.equal(a.recordUnaidedCrossword(r, '2', finished, kind === 'steal'), false, kind)
    assert.equal(earned(a, r, 'crossword-no-lifelines'), false)
  }
  const r = wallet(a)
  assert.equal(a.recordUnaidedCrossword(r, '2', finished), true)
  a.settleEconomy(r, 'Anna', context, at)
  assert.equal(r.balance, 100)
  assert.equal(a.recordUnaidedCrossword(r, '3', finished), false)
  a.settleEconomy(r, 'Anna', context, at)
  assert.equal(r.balance, 100)
})

test('an already completed first crossword cannot earn Uden støttehjul by resubmission; a new completion can', async () => {
  for (const historical of [true, false]) {
    const { api: a } = crosswordSetup()
    a.economyContext = async () => context
    const state = a.freshCrossword('1')
    state.opensAt = '2026-11-20T07:00:00.000Z'
    if (historical) state.finished['u:anna'] = { name: 'Anna', at: '2026-11-25T10:00:00.000Z' }
    assert.equal(a.submitCrossword(state, 'Anna', a.crosswordSolution('1'), at), true)
    await a.settleCrosswordCompletion(state, 'Anna')
    const r = await a.readEconomy('Anna')
    assert.equal(earned(a, r, 'crossword-no-lifelines'), !historical)
    assert.equal(!!state.finished['u:anna'].lifelineBadgeEligible, !historical)
  }
})

test('completion settlement uses durable wallet lifelines and successful steals and is retry safe', async () => {
  for (const helped of [false, true]) {
    const { api: a } = crosswordSetup()
    a.economyContext = async () => context
    const state = a.freshCrossword('2')
    state.finished['u:anna'] = { name: 'Anna', at: at.toISOString(), lifelineBadgeEligible: true }
    await a.mutateEconomy('Anna', (r) => {
      r.claims.welcome = true
      if (helped) r.crosswordLetterPurchases = { 2: ['1:1'] }
    })
    await Promise.all([
      a.settleCrosswordCompletion(state, 'Anna'),
      a.settleCrosswordCompletion(state, 'Anna'),
    ])
    const r = await a.readEconomy('Anna')
    assert.equal(earned(a, r, 'crossword-no-lifelines'), !helped)
    a.settleEconomy(r, 'Anna', context, at)
    assert.equal(
      r.history.filter((t) => t.id === 'badge:crossword-no-lifelines').length,
      helped ? 0 : 1,
    )
  }
})
