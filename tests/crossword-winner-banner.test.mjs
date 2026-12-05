import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import vm from 'node:vm'

const exports = {}
vm.runInNewContext(
  ts.transpileModule(readFileSync('app/utils/crosswordWinner.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  { exports },
)
const { crosswordWinnerBannerVisible: visible } = exports
test('winner banner expires at exactly seven days and rejects missing, future or invalid winners', () => {
  const at = Date.parse('2026-12-04T12:00:00Z'),
    winner = { at: new Date(at).toISOString() }
  assert.equal(visible(winner, at), true)
  assert.equal(visible(winner, at + 7 * 86400000 - 1), true)
  assert.equal(visible(winner, at + 7 * 86400000), false)
  assert.equal(visible(winner, at + 30 * 86400000), false)
  assert.equal(visible(winner, at - 1), false)
  assert.equal(visible(null, at), false)
  assert.equal(visible({ at: 'invalid' }, at), false)
})
