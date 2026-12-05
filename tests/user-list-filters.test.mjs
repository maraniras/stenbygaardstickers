import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { ref, computed, watch, nextTick } from 'vue'
function load(file, context = {}) {
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    { exports, ...context },
  )
  return exports
}
const { appDateKey, filterTrades, activityGroups } = load('shared/utils/list-filters.ts')
const { filterProfileBadges } = load('shared/utils/profile-badge-categories.ts')
test('trade filters include whole Copenhagen days, combine criteria, and leave the ledger untouched', () => {
  const history = [
    { id: 'a', companyId: 'one', side: 'buy', at: '2026-12-02T23:30:00Z' },
    { id: 'b', companyId: 'one', side: 'sell', at: '2026-12-03T22:30:00Z' },
    { id: 'c', companyId: 'two', side: 'buy', at: '2026-12-03T23:30:00Z' },
  ]
  const f = { company: '', side: 'all', from: '2026-12-03', to: '2026-12-03' }
  assert.deepEqual(
    Array.from(filterTrades(history, f), (t) => t.id),
    ['b', 'a'],
  )
  assert.deepEqual(
    Array.from(filterTrades(history, { ...f, company: 'one', side: 'buy' }), (t) => t.id),
    ['a'],
  )
  assert.equal(filterTrades(history, { ...f, from: '2026-12-05' }).length, 0)
  assert.equal(history[0].id, 'a')
  assert.equal(appDateKey('2026-07-01T22:30:00Z'), '2026-07-02')
})
test('activity groups combine unread/type filters and calendar yesterday correctly over DST and New Year', () => {
  const cases = [
    ['2026-03-30T00:30:00Z', '2026-03-29T00:30:00Z'],
    ['2027-01-01T12:00:00Z', '2026-12-31T12:00:00Z'],
  ]
  for (const [now, previous] of cases) {
    const items = [
      { id: 'old', type: 'comments', createdAt: previous },
      { id: 'new', type: 'badges', createdAt: now, readAt: now },
      { id: 'newer', type: 'comments', createdAt: now },
    ]
    const groups = activityGroups(items, { unread: true, type: 'comments' }, Date.parse(now))
    assert.deepEqual(
      Array.from(groups, (g) => g.label),
      ['I dag', 'I går'],
    )
    assert.equal(groups[0].items[0].id, 'newer')
    assert.equal(
      activityGroups(items, { unread: false, type: 'badges' }, Date.parse(now)).length,
      1,
    )
    assert.equal(items[0].id, 'old')
  }
})
test('earned and missing badges both filter by category/search and completed tiers do not outrank a next level', () => {
  const badges = [
    { id: 'market-first', name: 'Aktionær', desc: 'Køb', earned: true, value: 1 },
    {
      id: 'market-profit',
      name: 'Fortjeneste',
      desc: 'Sælg',
      nextName: 'Magnat',
      earned: true,
      value: 9,
      next: 10,
    },
    { id: 'countries', name: 'Verdensborger', desc: 'Rejs', earned: false, value: 9, next: 10 },
  ]
  const f = { earned: true, category: 'market', search: '', sort: 'closest' }
  assert.deepEqual(
    Array.from(filterProfileBadges(badges, f), (b) => b.id),
    ['market-profit', 'market-first'],
  )
  assert.equal(filterProfileBadges(badges, { ...f, search: '  MAGNAT ' })[0].id, 'market-profit')
  assert.equal(
    filterProfileBadges(badges, { ...f, earned: false, category: 'stickers' })[0].id,
    'countries',
  )
  assert.equal(badges[0].id, 'market-first')
})
test('profile choices only preview until saved, save both changed items, and undo performs no writes', async () => {
  const calls = []
  const make = (key) => ({
    inventory: ref({ owned: [], equipped: null }),
    loading: ref(false),
    error: ref(''),
    load: async () => {},
    equip: async (value) => {
      calls.push([key, value])
      states[key].inventory.value.equipped = value
    },
  })
  const states = { frame: make('frame'), banner: make('banner') }
  const source = readFileSync('app/components/ProfileLookSettings.vue', 'utf8').match(
    /<script setup lang="ts">([\s\S]*?)<\/script>/,
  )[1]
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(source + '\nObject.assign(exports,{frame,banner,save,undo,changed})', {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      exports,
      ref,
      computed,
      watch,
      Promise,
      require: () => ({}),
      useUser: () => ({ name: ref('Test') }),
      useProfileFrames: () => states.frame,
      useProfileBanners: () => states.banner,
    },
  )
  exports.frame.value = 'frame-a'
  exports.banner.value = 'banner-b'
  await nextTick()
  assert.equal(calls.length, 0)
  await exports.save()
  await nextTick()
  assert.deepEqual(calls, [
    ['frame', 'frame-a'],
    ['banner', 'banner-b'],
  ])
  exports.frame.value = null
  exports.undo()
  assert.equal(exports.frame.value, 'frame-a')
  assert.equal(calls.length, 2)
})
