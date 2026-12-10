import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import { ref, computed, watch, effectScope, nextTick } from 'vue'

const response = (revision = -1) => ({
  balance: revision < 0 ? 500 : 470 + (revision > 1 ? 19 : 0),
  dailyLimit: { remaining: 270, nextResetAt: '2027-01-01T04:00:00Z' },
  game:
    revision < 0
      ? null
      : {
          id: 'split-round-000001',
          sequence: 1,
          revision,
          bet: 30,
          unit: 10,
          status: 'playing',
          payout: revision > 1 ? 19 : 0,
          bowls: [],
          ...(revision
            ? {
                lastAction: {
                  revision,
                  bowl: 0,
                  kind: revision === 1 ? 'good' : 'cashout',
                  value: 19,
                  goodChoice: 0,
                },
              }
            : {}),
        },
})
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
  await nextTick()
}
function fixture(allowed = true) {
  const soundEvents = []
  const pending = [],
    timers = new Map(),
    name = ref('Anna'),
    ready = ref(true),
    animation = ref(false)
  let timer = 0,
    reloads = 0,
    closedReads = 0,
    disposed
  const context = {
    exports: {},
    ref,
    computed,
    watch,
    nextTick,
    require: (id) =>
      id.includes('refresh') ? { registerRefresh: () => () => {} } : { SPLIT_BETS: [15, 30, 45] },
    useBananasplitSound: () => ({
      enabled: ref(true),
      toggle() {},
      unlock() {
        soundEvents.push('unlock')
      },
      choose() {
        soundEvents.push('choose')
      },
      result(kind) {
        soundEvents.push(kind)
      },
      stop() {
        soundEvents.push('stop')
      },
    }),
    useUser: () => ({ name, ready, refreshMe: async () => {} }),
    useEconomy: () => ({
      reload: async () => {
        reloads++
      },
    }),
    useState: () => animation,
    userToken: () => name.value + '-token',
    crypto: { randomUUID: () => 'split-round-000001' },
    window: { matchMedia: () => ({ matches: false }) },
    onMounted() {},
    onBeforeUnmount(fn) {
      disposed = fn
    },
    setTimeout(fn, ms) {
      const id = ++timer
      timers.set(id, { fn, ms })
      return id
    },
    clearTimeout(id) {
      timers.delete(id)
    },
    queueMicrotask,
    shootConfetti: async () => {},
    $fetch: (url, options) =>
      new Promise((resolve, reject) => pending.push({ url, options, resolve, reject })),
  }
  const code = ts.transpileModule(readFileSync('app/composables/useBanansplit.ts', 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  vm.runInNewContext(code, context)
  const access = ref(allowed)
  const scope = effectScope()
  const game = scope.run(() =>
    context.exports.useBanansplit(access, async () => {
      closedReads++
      access.value = false
    }),
  )
  function finishAnimation() {
    for (const [id, t] of timers)
      if (t.ms <= 1000) {
        timers.delete(id)
        t.fn()
      }
  }
  return {
    game,
    soundEvents,
    access,
    pending,
    animation,
    name,
    finishAnimation,
    get closedReads() {
      return closedReads
    },
    get reloads() {
      return reloads
    },
    close() {
      disposed()
      scope.stop()
    },
  }
}
test('new balance and game state wait until the topping reveal is finished', async () => {
  const f = fixture()
  f.pending.shift().resolve(response(0))
  await flush()
  const play = f.game.play('choose', 0, 0)
  const request = f.pending.shift()
  assert.equal(request.options.retry, 0)
  assert.equal(request.options.body.revision, 0)
  request.resolve(response(1))
  await flush()
  assert.equal(f.animation.value, true)
  assert.equal(f.game.game.value.revision, 0)
  assert.equal(f.game.reveal.value.kind, 'good')
  assert.equal(f.reloads, 0)
  f.finishAnimation()
  await play
  assert.equal(f.game.game.value.revision, 1)
  assert.equal(f.animation.value, false)
  assert.equal(f.reloads, 1)
  const cashout = f.game.play('cashout', 0)
  f.pending.shift().resolve(response(2))
  await flush()
  assert.equal(f.game.data.value.balance, 470)
  f.finishAnimation()
  await cashout
  assert.equal(f.game.data.value.balance, 489)
  f.close()
})
test('an uncertain POST is reconciled with GET, never by repeating the money action', async () => {
  const f = fixture()
  f.pending.shift().resolve(response(0))
  await flush()
  const play = f.game.play('choose', 0, 0)
  f.pending.shift().reject(new Error('Connection lost'))
  await flush()
  const recovery = f.pending.shift()
  assert.equal(recovery.options.method, undefined)
  assert.equal(recovery.options.retry, 0)
  recovery.resolve(response(1))
  await flush()
  f.finishAnimation()
  await play
  assert.equal(f.game.game.value.revision, 1)
  assert.equal(f.pending.length, 0)
  f.close()
})
test('switching user during a request discards the old wallet and result', async () => {
  const f = fixture()
  f.pending.shift().resolve(response(0))
  await flush()
  const play = f.game.play('choose', 0, 0)
  const old = f.pending.shift()
  f.name.value = 'Nicole'
  assert.equal(f.game.data.value, null)
  old.resolve(response(1))
  await play
  await flush()
  assert.equal(f.game.data.value, null)
  assert.equal(f.reloads, 0)
  const fresh = f.pending.shift()
  assert.equal(fresh.options.headers['x-user-token'], 'Nicole-token')
  fresh.resolve(response())
  await flush()
  assert.equal(f.game.data.value.balance, 500)
  f.close()
})

test('closed launch never fetches a private round or submits a wager; opening loads the saved round', async () => {
  const f = fixture(false)
  assert.equal(f.pending.length, 0)
  assert.equal(await f.game.play('start'), false)
  f.access.value = true
  await flush()
  assert.equal(f.pending.length, 1)
  f.pending.shift().resolve(response(0))
  await flush()
  assert.equal(f.game.game.value.revision, 0)
  f.close()
})

test('closed response after a stale launch state refreshes launch metadata instead of showing a retry error', async () => {
  const f = fixture()
  f.pending
    .shift()
    .reject({ statusCode: 403, data: { statusMessage: 'Bananasplit kommer snart.' } })
  await flush()
  assert.equal(f.closedReads, 1)
  assert.equal(f.access.value, false)
  assert.equal(f.game.error.value, '')
  assert.equal(f.pending.length, 0)
  f.close()
})
test('a rejected wager before launch does not attempt another game request', async () => {
  const f = fixture()
  f.pending.shift().resolve(response(0))
  await flush()
  const play = f.game.play('choose', 0, 0)
  f.pending
    .shift()
    .reject({ statusCode: 403, data: { statusMessage: 'Bananasplit kommer snart.' } })
  assert.equal(await play, false)
  await flush()
  assert.equal(f.closedReads, 1)
  assert.equal(f.pending.length, 0)
  assert.equal(f.animation.value, false)
  assert.equal(f.game.error.value, '')
  f.close()
})

test('result sounds wait for visible reveals; restored rounds remain silent', async () => {
  const f = fixture()
  f.pending.shift().resolve(response(0))
  await flush()
  assert.equal(
    f.soundEvents.some((e) => ['good', 'rotten', 'cashout', 'maximum'].includes(e)),
    false,
  )
  const pick = f.game.play('choose', 0, 0)
  assert.equal(f.soundEvents.at(-1), 'choose')
  f.pending.shift().resolve(response(1))
  await flush()
  assert.equal(f.game.reveal.value.kind, 'good')
  assert.equal(f.soundEvents.at(-1), 'good')
  f.finishAnimation()
  await pick
  const cash = f.game.play('cashout', 0)
  f.pending.shift().resolve(response(2))
  await flush()
  assert.equal(f.soundEvents.includes('cashout'), false)
  f.finishAnimation()
  await cash
  assert.equal(f.game.data.value.balance, 489)
  assert.equal(f.soundEvents.at(-1), 'cashout')
  f.close()
})
