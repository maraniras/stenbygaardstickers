import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { ref, computed } from 'vue'

function load(file) {
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(readFileSync(file, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText,
    { exports },
  )
  return exports
}
const { sortGameMenu, gameMenuPriority, partitionGameMenu } = load('app/utils/gameMenuOrder.ts')
const { compareAdminUsers } = load('shared/utils/admin-user-order.ts')
const now = Date.parse('2026-11-25T12:00:00Z')
const date = (hours) => new Date(now + hours * 3600_000).toISOString()

test('Other games reveal no cards until all statuses arrive, then show the final sorted order; errors remain retryable', async () => {
  const slots = Array.from({ length: 5 }, () => ({
    view: ref(null),
    pending: ref(true),
    error: ref(''),
    reloads: 0,
  }))
  const exports = {}
  let index = 0
  const page = readFileSync('app/components/CrosswordMenu.vue', 'utf8')
  const script = page
    .match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1]
    .replaceAll('import.meta.dev', 'false')
  vm.runInNewContext(
    ts.transpileModule(
      script + '\nObject.assign(exports, { menuReady, menuError, games, groups, retryGames })',
      { compilerOptions: { module: ts.ModuleKind.CommonJS } },
    ).outputText,
    {
      exports,
      ref,
      computed,
      require: (id) =>
        id.includes('gameMenuOrder')
          ? { sortGameMenu, partitionGameMenu }
          : id.includes('crosswords')
            ? {
                CROSSWORDS: {
                  1: { title: '1' },
                  marvel: { title: 'Marvel' },
                  2: { title: '2' },
                  christmas: { title: 'Christmas' },
                  3: { title: '3' },
                },
              }
            : {},
      defineProps: () => ({}),
      withDefaults: (props, defaults) => ({ ...defaults, ...props }),
      useHead() {},
      useChristmasGames: () => ({ season: { visible: false } }),
      useEconomy: () => ({ walletState: ref(null) }),
      resolveComponent: () => 'a',
      useCrossword: () => {
        const slot = slots[index++]
        return {
          ...slot,
          now: ref(now),
          reload: async () => {
            slot.reloads++
          },
        }
      },
    },
  )
  assert.equal(exports.menuReady.value, false)
  assert.equal(exports.games.value.length, 0)
  slots[0].view.value = { open: true, winner: { name: 'Anna' }, completed: true }
  slots[0].pending.value = false
  assert.equal(exports.games.value.length, 0)
  slots[1].view.value = { open: false }
  slots[1].pending.value = false
  assert.equal(exports.games.value.length, 0)
  slots[2].pending.value = false
  slots[3].pending.value = false
  slots[3].view.value = { open: false }
  slots[4].view.value = { open: false }
  slots[4].pending.value = false
  slots[2].error.value = 'Offline'
  assert.equal(exports.menuError.value, true)
  assert.equal(exports.games.value.length, 0)
  await exports.retryGames()
  assert.ok(slots.every((s) => s.reloads === 1))
  slots[2].error.value = ''
  slots[2].view.value = { open: true, winner: null }
  assert.equal(exports.menuReady.value, true)
  assert.deepEqual(
    Array.from(exports.games.value, (g) => g.id),
    ['2', '1', 'marvel', 'christmas', '3'],
  )
  slots[2].view.value = null
  assert.equal(exports.games.value.length, 0, 'switching user must hide the previous user’s order')
})

test('games place live and scheduled before recent winners, collections and undated games', () => {
  const cards = [
    { id: 'closed', state: { open: false } },
    { id: 'finished', state: { open: true, winner: { name: 'Anna' }, completed: true } },
    {
      id: 'unfinished',
      state: { open: true, winner: { name: 'Anna', at: date(-1) }, completed: false },
    },
    { id: 'upcoming-later', state: { open: false, opensAt: date(47) } },
    { id: 'live', state: { open: true, winner: null } },
    { id: 'upcoming-soon', state: { open: false, opensAt: date(1) } },
  ]
  const before = JSON.stringify(cards)
  assert.deepEqual(
    Array.from(sortGameMenu(cards, now), (c) => c.id),
    ['live', 'upcoming-soon', 'upcoming-later', 'unfinished', 'finished', 'closed'],
  )
  assert.equal(JSON.stringify(cards), before, 'sorting must not mutate shared game state')
})

test('all scheduled openings are promoted and equal priorities preserve their original order', () => {
  assert.equal(gameMenuPriority({ open: false, opensAt: date(48) }, now), 1)
  assert.equal(gameMenuPriority({ open: false, opensAt: date(48) }, now + 1), 1)
  assert.equal(gameMenuPriority({ open: false, opensAt: date(0) }, now), 1)
  assert.equal(gameMenuPriority({ open: false, opensAt: 'invalid' }, now), 5)
  assert.equal(gameMenuPriority(null, now), 5)
  const cards = [
    { id: 'a', state: { open: true } },
    { id: 'b', state: { open: true } },
  ]
  assert.deepEqual(
    Array.from(sortGameMenu(cards, now), (c) => c.id),
    ['a', 'b'],
  )
})

test('the actual completion and winner values move a card into the correct group', () => {
  const game = { state: { open: true, winner: null, completed: false } }
  assert.equal(gameMenuPriority(game.state, now), 0)
  game.state.winner = { name: 'Anna', at: date(-1) }
  assert.equal(gameMenuPriority(game.state, now), 2)
  game.state.completed = true
  assert.equal(gameMenuPriority(game.state, now), 3)
})

test('admin users move immediately between active and inactive alphabetical groups', () => {
  const users = ref([
    { name: 'Anna', deactivatedAt: '2026-11-25' },
    { name: 'Norsk' },
    { name: 'Emil' },
    { name: 'Bo', deactivatedAt: '2026-11-25' },
  ])
  const ordered = computed(() => [...users.value].sort(compareAdminUsers))
  assert.deepEqual(
    ordered.value.map((u) => u.name),
    ['Emil', 'Norsk', 'Anna', 'Bo'],
  )
  delete users.value[0].deactivatedAt
  assert.deepEqual(
    ordered.value.map((u) => u.name),
    ['Anna', 'Emil', 'Norsk', 'Bo'],
  )
  users.value[2].deactivatedAt = '2026-11-25'
  assert.deepEqual(
    ordered.value.map((u) => u.name),
    ['Anna', 'Norsk', 'Bo', 'Emil'],
  )
})

test('seven-day winner cutoff and completed collections are disjoint, including legacy winner dates', () => {
  const week = 7 * 86400000
  const cards = [
    { id: 'recent', state: { open: true, winner: { at: new Date(now - week + 1).toISOString() } } },
    { id: 'old', state: { open: true, winner: { at: new Date(now - week).toISOString() } } },
    { id: 'completed', state: { open: true, winner: { at: date(-1) }, completed: true } },
    { id: 'legacy', state: { open: true, winner: { name: 'Anna' } } },
    { id: 'future', state: { open: false, opensAt: date(300) } },
    { id: 'undated', state: { open: false } },
  ]
  const groups = partitionGameMenu(sortGameMenu(cards, now), now)
  assert.deepEqual(
    Array.from(groups.featured, (g) => g.id),
    ['future', 'recent'],
  )
  assert.deepEqual(
    Array.from(groups.completed, (g) => g.id),
    ['completed'],
  )
  assert.deepEqual(
    Array.from(groups.available, (g) => g.id),
    ['old', 'legacy'],
  )
  assert.deepEqual(
    Array.from(groups.undated, (g) => g.id),
    ['undated'],
  )
  const ids = Object.values(groups)
    .flat()
    .map((g) => g.id)
  assert.equal(new Set(ids).size, cards.length)
})

test('sticker people show three bubbles and correct overflow, including missing photos and duplicate spellings', () => {
  const props = { names: ['Anna', 'Norsk', 'Emil', 'Nicole', 'Mathias'] }
  const source = readFileSync('app/components/StickerPeople.vue', 'utf8').match(
    /<script setup lang="ts">([\s\S]*?)<\/script>/,
  )[1]
  const exports = {}
  vm.runInNewContext(
    ts.transpileModule(source + '\nObject.assign(exports,{people,visible,extra,label})', {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    { exports, computed, defineProps: () => props },
  )
  assert.deepEqual(Array.from(exports.visible.value), ['Anna', 'Norsk', 'Emil'])
  assert.equal(exports.extra.value, 2)
  assert.ok(exports.label.value.includes('Mathias'))
  // New props stand in for reactive Vue props; recompile for a new sticker.
  const other = { names: [' Anna ', 'anna', 'Norsk', '', 'Norsk'] }
  const next = {}
  vm.runInNewContext(
    ts.transpileModule(source + '\nObject.assign(exports,{people,visible,extra})', {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    { exports: next, computed, defineProps: () => other },
  )
  assert.deepEqual(Array.from(next.visible.value), ['Anna', 'Norsk'])
  assert.equal(next.extra.value, 0)
})
