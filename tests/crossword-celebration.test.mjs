import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { ref } from 'vue'

function board(overrides = {}) {
  const source = readFileSync('app/components/CrosswordBoard.vue', 'utf8').replace(/\r\n/g, '\n')
  const code = source.slice(
    source.indexOf('let celebratedCompletion ='),
    source.indexOf('\nwatch(\n  [letters, loaded]'),
  )
  let blocked = false,
    starts = 0
  const context = vm.createContext({
    props: {
      readOnly: false,
      preview: false,
      completed: false,
      checkAnswers: async () => ({ correct: true }),
      ...overrides,
    },
    letters: ref({ '0:0': 'A' }),
    count: ref(1),
    total: 1,
    checking: ref(false),
    retryable: ref(false),
    result: ref(''),
    checkRevision: 0,
    celebrationId: 0,
    prepareCompletion: () => {},
    cancelCompletion: () => {
      blocked = false
    },
    startBoardCompletion: async () => {
      context.completing.value = true
    },
    completing: ref(false),
    completionWon: ref(false),
    celebration: {
      begin: () => {
        blocked = true
        return ++starts
      },
      cancel: () => {
        blocked = false
      },
    },
  })
  vm.runInContext(
    ts.transpileModule(code + '\nglobalThis.check=checkWholePuzzle', {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  )
  return { context, blocked: () => blocked, starts: () => starts }
}
test('submission blocks rewards before the request and a first-place result starts the winner animation once', async () => {
  const b = board()
  b.context.props.checkAnswers = async () => {
    assert.equal(b.blocked(), true)
    b.context.props.completed = true
    return { correct: true, won: true }
  }
  await b.context.check()
  assert.equal(b.context.completing.value, true)
  assert.equal(b.context.completionWon.value, true)
  assert.equal(b.blocked(), true)
  await b.context.check()
  assert.equal(b.starts(), 1)
})
test('ordinary completion uses the solved title; incorrect answers release rewards and allow retry', async () => {
  const b = board({ checkAnswers: async () => ({ correct: false }) })
  await b.context.check()
  assert.equal(b.blocked(), false)
  assert.equal(b.context.completing.value, false)
  b.context.props.checkAnswers = async () => ({ correct: true, won: false })
  await b.context.check()
  assert.equal(b.context.completing.value, true)
  assert.equal(b.context.completionWon.value, false)
})
test('preview, admin and already completed puzzles never begin the reward gate', async () => {
  for (const props of [{ preview: true }, { readOnly: true }, { completed: true }]) {
    const b = board(props)
    await b.context.check()
    assert.equal(b.starts(), 0)
    assert.equal(b.context.completing.value, false)
  }
})
test('stale or failed submissions release the gate without an animation', async () => {
  const b = board()
  b.context.props.checkAnswers = async () => {
    b.context.checkRevision++
    return { correct: true }
  }
  await b.context.check()
  assert.equal(b.blocked(), false)
  assert.equal(b.context.completing.value, false)
  b.context.props.checkAnswers = async () => {
    throw Error('Offline')
  }
  await b.context.check()
  assert.equal(b.blocked(), false)
  assert.equal(b.context.retryable.value, true)
})
