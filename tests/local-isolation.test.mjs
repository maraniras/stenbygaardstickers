import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import ts from 'typescript'
const realRequire = createRequire(import.meta.url)
function loadModules(dev, env) {
  const calls = [],
    cache = new Map()
  const process = {
    env: {
      KV_REST_API_URL: 'https://redis.example.test',
      KV_REST_API_TOKEN: 'fixture',
      BLOB_READ_WRITE_TOKEN: 'fixture',
      BLOB_STORE_ID: 'fixture',
      ...env,
    },
  }
  const load = (path) => {
    if (cache.has(path)) return cache.get(path)
    const exports = {}
    const code = ts.transpileModule(
      readFileSync(path, 'utf8').replaceAll('import.meta.dev', String(dev)),
      { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } },
    ).outputText
    vm.runInNewContext(code, {
      exports,
      process,
      console,
      Set,
      Map,
      require: (id) =>
        id === './deployment'
          ? load('server/utils/deployment.ts')
          : id === '@vercel/blob'
            ? {
                del: async (...args) => {
                  calls.push(['blob', ...args])
                },
              }
            : realRequire(id),
      isPreview: env.VERCEL_ENV === 'preview',
      getHeader: () => 'oidc-fixture',
      $fetch: async (...args) => {
        calls.push(['fetch', ...args])
        return [{ result: 1 }]
      },
      useStorage: () => ({
        removeItem: async (...args) => {
          calls.push(['local', ...args])
        },
      }),
    })
    cache.set(path, exports)
    return exports
  }
  return { load, calls }
}
for (const [dev, env] of [
  [true, { VERCEL: '1', VERCEL_ENV: 'production' }],
  [true, {}],
  [false, { VERCEL_ENV: 'production' }],
  [false, {}],
]) {
  test(`local execution blocks cloud writes even with credentials: dev=${dev}, env=${JSON.stringify(env)}`, async () => {
    const h = loadModules(dev, env),
      redis = h.load('server/utils/redis.ts'),
      media = h.load('server/utils/media.ts')
    assert.equal(redis.redisEnabled, false)
    assert.equal(media.blobEnabled, false)
    assert.ok(['local', 'off'].includes(media.uploadMode))
    await assert.rejects(redis.redis([['SET', 'anything', 'value']]), /deaktiveret/)
    await assert.rejects(redis.redisEval('return 1', [], []), /deaktiveret/)
    await assert.rejects(redis.redisDataKeys(), /deaktiveret/)
    assert.throws(() => media.blobAuth({}), /deaktiveret/)
    const src = 'https://store.public.blob.vercel-storage.com/avatars/prod.webp'
    await media.deleteAvatar({}, src)
    await media.deleteUnused({}, [
      { src: 'https://store.public.blob.vercel-storage.com/stickers/prod.webp' },
    ])
    assert.equal(h.calls.length, 0)
  })
}
for (const environment of ['production', 'preview'])
  test(`deployed ${environment} retains cloud access and preview key isolation`, async () => {
    const h = loadModules(false, { VERCEL: '1', VERCEL_ENV: environment }),
      redis = h.load('server/utils/redis.ts'),
      media = h.load('server/utils/media.ts')
    assert.equal(redis.redisEnabled, true)
    assert.equal(media.blobEnabled, true)
    await redis.redis([['GET', 'fixture']])
    assert.equal(h.calls[0][2].body[0][1], environment === 'preview' ? 'dev:fixture' : 'fixture')
    assert.equal(media.blobFolder, environment === 'preview' ? 'dev/' : '')
  })
test('local Nuxt startup removes copied service credentials and disables production scheduling', () => {
  const env = {
    NODE_ENV: 'development',
    VERCEL: '1',
    VERCEL_ENV: 'production',
    KV_REST_API_TOKEN: 'fixture',
    UPSTASH_REDIS_REST_TOKEN: 'fixture',
    BLOB_READ_WRITE_TOKEN: 'fixture',
    BLOB_STORE_ID: 'fixture',
    QSTASH_TOKEN: 'fixture',
    VERCEL_OIDC_TOKEN: 'fixture',
  }
  const code = ts.transpileModule(
    readFileSync('nuxt.config.ts', 'utf8').replaceAll(
      'import.meta.url',
      "'file:///C:/local/nuxt.config.ts'",
    ),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText
  vm.runInNewContext(code, {
    exports: {},
    process: { env },
    defineNuxtConfig: (x) => x,
    require: realRequire,
    URL,
  })
  assert.equal(env.VERCEL_ENV, 'development')
  for (const key of [
    'KV_REST_API_TOKEN',
    'UPSTASH_REDIS_REST_TOKEN',
    'BLOB_READ_WRITE_TOKEN',
    'BLOB_STORE_ID',
    'QSTASH_TOKEN',
    'VERCEL_OIDC_TOKEN',
  ])
    assert.equal(env[key], undefined, key)
})
