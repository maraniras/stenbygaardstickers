import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { setup } from './helpers/economy-harness.mjs'

test('local demo uses real letters and word answers without accessing wallets or player progress', async () => {
  const h = setup(false, ['server/domains/crosswords/crossword.ts'])
  const a = h.api,
    exports = {}
  const code = ts.transpileModule(
    readFileSync('server/api/dev/crossword-demo.post.ts', 'utf8').replaceAll(
      'import.meta.dev',
      'true',
    ),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText
  vm.runInNewContext(code, {
    ...a,
    exports,
    require: () => a,
    defineEventHandler: (fn) => fn,
    setHeader() {},
    readBody: async (event) => event.body,
  })
  const solution = a.crosswordSolution('2')
  const word = a.CROSSWORD_2_ENTRIES.find((entry) => entry.answer.length > 3)
  const entry = a.CROSSWORD_2_ENTRIES.indexOf(word)
  const cell = `${word.row}:${word.col}`
  const letter = await exports.default({ body: { kind: 'letter', cell } })
  assert.equal(letter.value, solution[cell])
  const fifty = await exports.default({ body: { kind: 'fifty', cell } })
  assert.equal(fifty.options.length, 2)
  assert.equal(new Set(fifty.options).size, 2)
  assert.ok(fifty.options.includes(solution[cell]))
  const yes = await exports.default({ body: { kind: 'word', entry, answer: word.answer } })
  assert.equal(yes.correct, true)
  const wrong = (word.answer[0] === 'A' ? 'B' : 'A') + word.answer.slice(1)
  const no = await exports.default({ body: { kind: 'word', entry, answer: wrong } })
  assert.equal(no.correct, false)
  assert.deepEqual(Object.keys(no), ['correct'])
  await assert.rejects(exports.default({ body: { kind: 'letter', cell: '__proto__' } }), {
    statusCode: 400,
  })
  await assert.rejects(exports.default({ body: { kind: 'word', entry, answer: '' } }), {
    statusCode: 400,
  })
  assert.equal(h.storage.size, 0)
  assert.equal(h.hashes.size, 0)
})

test('demo endpoint is unavailable in production before reading a request or revealing answers', async () => {
  const exports = {}
  const code = ts.transpileModule(
    readFileSync('server/api/dev/crossword-demo.post.ts', 'utf8').replaceAll(
      'import.meta.dev',
      'false',
    ),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText
  vm.runInNewContext(code, {
    exports,
    require: () => ({}),
    defineEventHandler: (fn) => fn,
    createError: (e) => Object.assign(Error(), e),
    readBody: () => {
      throw Error('Must not read body')
    },
  })
  await assert.rejects(exports.default({}), { statusCode: 404 })
})
