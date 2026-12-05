import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { ref, computed } from 'vue'

const flush = () => new Promise(setImmediate)
function client(reduced = false) {
  const exports = {},
    bursts = [],
    timers = [],
    created = []
  const confetti = (options) => {
    let finish
    const promise = reduced
      ? null
      : new Promise((resolve) => {
          finish = resolve
        })
    bursts.push({ options, finish })
    return promise
  }
  confetti.create = (canvas, options) => {
    created.push({ canvas, options })
    return confetti
  }
  vm.runInNewContext(
    ts.transpileModule(readFileSync('app/composables/useConfetti.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    { exports, require: () => ({ default: confetti }), setTimeout: (fn) => timers.push(fn) },
  )
  return { ...exports, bursts, timers, created }
}

test('waiting for confetti includes the initial burst and both delayed side bursts', async () => {
  const c = client()
  let completed = false
  const done = c.shootConfetti('normal', true).then(() => {
    completed = true
  })
  await flush()
  assert.equal(c.bursts.length, 1)
  assert.equal(completed, false)
  c.timers[0]()
  assert.equal(c.bursts.length, 3)
  c.bursts[0].finish()
  c.bursts[1].finish()
  await flush()
  assert.equal(completed, false)
  c.bursts[2].finish()
  await done
  assert.equal(completed, true)
})

test('confetti can render inside the completion dialog instead of behind its top layer', async () => {
  const c = client(true)
  const canvas = {}
  const done = c.shootConfetti('normal', true, canvas)
  await flush()
  assert.equal(c.created[0].canvas, canvas)
  assert.equal(c.created[0].options.resize, true)
  c.timers[0]()
  await done
})

test('completion overlay reports finished only after both text and confetti finish', async () => {
  const source = readFileSync('app/components/CrosswordCompletion.vue', 'utf8').match(
    /<script setup lang="ts">([\s\S]*?)<\/script>/,
  )[1]
  for (const confettiFirst of [true, false]) {
    let mount, finishParticles
    const events = []
    const context = vm.createContext({
      exports: {},
      ref,
      computed,
      require: () => ({
        crosswordCompletionTiming: () => ({ text: 800 }),
        crosswordCompletionRewards: () => ({ bananas: 1000, items: [] }),
      }),
      defineProps: () => ({ title: 'På Tværs #2', won: true, puzzleId: '2' }),
      defineEmits: () => (event) => events.push(event),
      useState: () => ref(false),
      window: { matchMedia: () => ({ matches: false }) },
      onMounted: (fn) => {
        mount = fn
      },
      onBeforeUnmount: () => {},
      shootConfetti: () =>
        new Promise((resolve) => {
          finishParticles = resolve
        }),
    })
    vm.runInContext(
      ts.transpileModule(source + '\nglobalThis.api={finish,finished}', {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText,
      context,
    )
    mount()
    if (confettiFirst) {
      finishParticles()
      await flush()
    } else context.api.finish()
    assert.equal(context.api.finished.value, false)
    assert.equal(events.length, 0)
    if (confettiFirst) context.api.finish()
    else {
      finishParticles()
      await flush()
    }
    assert.equal(context.api.finished.value, true)
    assert.deepEqual(events, ['finished'])
    context.api.finish()
    assert.equal(events.length, 1)
  }
})

test('default callers remain non-blocking and reduced motion completes safely', async () => {
  const normal = client()
  await normal.shootConfetti()
  assert.equal(normal.bursts.length, 1)
  normal.timers[0]()
  normal.bursts.forEach((burst) => burst.finish())
  const reduced = client(true)
  const done = reduced.shootConfetti('normal', true)
  await flush()
  reduced.timers[0]()
  await done
  assert.ok(reduced.bursts.every((burst) => burst.options.disableForReducedMotion))
})
