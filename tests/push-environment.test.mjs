import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
function harness(dev, env) {
  const calls = []
  const webpush = {
    sendNotification: async (...args) => {
      calls.push(args)
    },
  }
  const exports = {}
  const source = readFileSync('server/utils/push.ts', 'utf8').replaceAll(
    'import.meta.dev',
    String(dev),
  )
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText
  vm.runInNewContext(js, {
    exports,
    process: { env: { VERCEL_ENV: env } },
    console,
    require: (id) => (id === 'web-push' ? webpush : { recordOperation: async () => {} }),
    redisEnabled: false,
    useStorage: () => ({
      getItem: async () => {
        calls.push('vapid')
        return { publicKey: 'fixture', privateKey: 'fixture' }
      },
    }),
  })
  return { api: exports, calls }
}
const sub = { endpoint: 'https://example.test/push', keys: { auth: 'fixture', p256dh: 'fixture' } }
const message = { title: 'Test', body: 'Test', url: '/' }
for (const [dev, env] of [
  [true, undefined],
  [true, 'production'],
  [false, 'preview'],
  [false, 'development'],
  [false, undefined],
]) {
  test(`push is blocked before credentials/network in dev=${dev}, env=${env}`, async () => {
    const h = harness(dev, env)
    assert.deepEqual(Array.from(await h.api.sendPush([sub], message, { strict: true })), [])
    assert.equal(h.calls.length, 0)
  })
}
test('only a production build on production sends push', async () => {
  const h = harness(false, 'production')
  await h.api.sendPush([sub], message, { strict: true })
  assert.equal(h.calls.length, 2)
  assert.equal(h.calls[0], 'vapid')
  assert.equal(h.calls[1][0].endpoint, sub.endpoint)
  assert.equal(JSON.parse(h.calls[1][1]).title, 'Test')
})
