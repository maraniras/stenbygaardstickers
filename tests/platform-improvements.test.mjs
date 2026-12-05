import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { gzipSync } from 'node:zlib'
import { setup } from './helpers/economy-harness.mjs'
const native = createRequire(import.meta.url)
function load(path, context = {}, modules = {}) {
  const exports = {}
  const code = ts.transpileModule(
    readFileSync(path, 'utf8').replaceAll('import.meta.hot', 'false'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText
  vm.runInNewContext(
    code,
    Object.assign(context, {
      exports,
      structuredClone,
      Buffer,
      console,
      require: (id) => modules[id] ?? native(id),
    }),
  )
  return exports
}
test('badge categories cover every group and missing badges sort by relative progress', () => {
  const a = load('shared/utils/profile-badge-categories.ts')
  for (const [id, category] of [
    ['countries', 'stickers'],
    ['likes', 'community'],
    ['wordle-first', 'daily'],
    ['roulette-wins', 'casino'],
    ['crossword-help', 'crosswords'],
    ['parcel-empty', 'christmas'],
    ['advent-doors', 'christmas'],
  ])
    assert.equal(a.badgeCategory(id), category)
  assert.ok(
    a.badgeProximity({ value: 8, next: 10 }) >
      a.badgeProximity({ progress: { value: 50, target: 100 } }),
  )
  assert.equal(a.badgeProximity({ value: 0 }), 0)
  assert.equal(a.badgeSeasonHint('advent-doors'), 'Tilgængelig til jul')
})
test('existing banana transaction ids retain their category independently of labels', () => {
  const a = load('shared/utils/transaction-categories.ts')
  for (const [id, category] of [
    ['sticker:abc', 'stickers'],
    ['sticker-country:v2', 'stickers'],
    ['pioneer:DK', 'stickers'],
    ['bananjack:a:bet', 'casino'],
    ['slots:a', 'casino'],
    ['roulette:a', 'casino'],
    ['market:buy:a', 'stocks'],
    ['badge:a', 'rewards'],
    ['parcel-entry:2026', 'rewards'],
  ])
    assert.equal(a.transactionCategory(id), category)
})
test('the connection monitor retains successful timestamps, ignores auth errors and tracks offline state', () => {
  const events = {},
    health = { online: { value: true }, reads: { value: {} } }
  let hooks
  const fake = Object.assign(() => {}, {
    create: (options) => {
      hooks = options
      return () => {}
    },
  })
  const context = {
    window: { addEventListener: (key, fn) => (events[key] = fn), removeEventListener: () => {} },
    navigator: { onLine: true },
    $fetch: fake,
    useConnectionHealth: () => health,
    defineNuxtPlugin: (fn) => fn,
  }
  load('app/plugins/connection.client.ts', context).default({ vueApp: { onUnmount: () => {} } })
  hooks.onResponse({
    request: '/api/economy/me?token=never-store',
    response: { ok: true },
    options: {},
  })
  const at = health.reads.value['/api/economy/me'].at
  assert.ok(at > 0)
  hooks.onResponseError({ request: '/api/economy/me', response: { status: 401 }, options: {} })
  assert.equal(health.reads.value['/api/economy/me'].failed, false)
  hooks.onRequestError({ request: '/api/economy/me', options: {} })
  assert.equal(health.reads.value['/api/economy/me'].at, at)
  assert.equal(health.reads.value['/api/economy/me'].failed, true)
  context.navigator.onLine = false
  events.offline()
  assert.equal(health.online.value, false)
  assert.deepEqual(Object.keys(health.reads.value), ['/api/economy/me'])
})
test('a full backup restores actual economy, crossword, market and archive readers in an isolated local store', async () => {
  const h = setup(false, [
    'server/utils/backup-restore.ts',
    'server/domains/crosswords/crossword.ts',
    'server/domains/market/market-config.ts',
    'server/domains/market/market-history.ts',
  ])
  const at = Date.parse('2026-11-26T12:00:00Z'),
    day = Math.floor(at / 86400000)
  const key = `market:history:minute:${day}`,
    packed = gzipSync(
      JSON.stringify({ version: 1, day, step: 1, companies: { company: [[720, 42]] } }),
    ).toString('base64')
  const backup = {
    schemaVersion: 2,
    createdAt: new Date(at).toISOString(),
    stickers: [],
    ratings: {},
    comments: [],
    commentLikes: {},
    users: [
      {
        name: 'Test',
        createdAt: new Date(at).toISOString(),
        devices: {
          device: { addedAt: new Date(at).toISOString(), lastSeen: new Date(at).toISOString() },
        },
      },
    ],
    economy: {
      test: {
        ...h.api.freshEconomy(),
        balance: 123,
        claims: { paid: true },
        market: {
          favorites: ['company'],
          holdings: [{ companyId: 'company', quantity: 2, cost: 50 }],
          history: [],
        },
      },
    },
    crossword: { opensAt: null, winner: null, finished: {}, attempts: {} },
    crosswords: {
      christmas: { opensAt: null, winner: null, finished: {}, attempts: {} },
      marvel: {
        opensAt: '2026-12-01T12:00:00Z',
        winner: { name: 'Test', at: new Date(at).toISOString() },
        finished: {},
        attempts: {},
      },
    },
    market: {
      config: { revision: 3, opensAt: '2026-11-01T12:00:00Z', companies: [] },
      history: { [key]: packed },
    },
    casino: { shuffleMode: 'continuous' },
    scheduledPushes: [
      {
        id: 'review-test',
        title: 'Test',
        body: 'Test',
        url: '/',
        at: new Date(at + 60000).toISOString(),
        recipients: null,
        status: 'scheduled',
        delivered: [],
        lease: { token: 'old', until: at + 5000 },
      },
    ],
  }
  const store = {
    getKeys: async () => [...h.storage.keys()],
    setItem: async (k, v) => h.storage.set(k, v),
    getItem: async (k) => h.storage.get(k),
  }
  const result = await h.api.restoreBackupToEmptyStore(backup, store)
  assert.equal(result.verified, true)
  assert.equal((await h.api.readEconomy('Test')).balance, 123)
  assert.equal((await h.api.readEconomy('Test')).claims.paid, true)
  assert.equal((await h.api.readCrossword('marvel')).winner.name, 'Test')
  assert.equal((await h.api.readMarketConfig()).revision, 3)
  assert.equal(
    (await h.api.readMarketPriceHistory(at - 3600000, at + 60000))[0].points[0].value,
    42,
  )
  assert.equal(h.storage.get('users').tokens.device, 'test')
  assert.equal(h.storage.has('economy-public-ready:v1'), false)
  assert.equal(h.storage.get('crossword-games:christmas').winner, null)
  assert.equal(h.storage.get('push:scheduled')['review-test'].title, 'Test')
  assert.equal(h.storage.get('push:scheduled')['review-test'].lease, undefined)
  await assert.rejects(() => h.api.restoreBackupToEmptyStore(backup, store), /tomt/)
})
function uploads(remote = false) {
  const storage = new Map(),
    counters = new Map(),
    journal = new Map(),
    blobs = [],
    deleted = []
  const context = {
    redisEnabled: remote,
    blobEnabled: false,
    blobFolder: '',
    useStorage: () => ({
      getItem: async (key) => storage.get(key) ?? null,
      setItem: async (key, value) => storage.set(key, value),
      removeItem: async (key) => {
        deleted.push(key)
        storage.delete(key)
      },
    }),
    createError: (v) => Object.assign(Error(v.statusMessage), v),
    redisEval: async (_script, keys, args) => {
      const [path, size, max, maxBytes, owner, raw] = args
      if (journal.has(path)) {
        const old = JSON.parse(journal.get(path))
        return old.owner === owner && old.size === Number(size) ? 1 : -3
      }
      if ((counters.get(keys[0]) ?? 0) >= Number(max)) return -1
      if ((counters.get(keys[1]) ?? 0) + Number(size) > Number(maxBytes)) return -2
      counters.set(keys[0], (counters.get(keys[0]) ?? 0) + 1)
      counters.set(keys[1], (counters.get(keys[1]) ?? 0) + Number(size))
      journal.set(path, raw)
      return 1
    },
    listStickers: async () => [],
    listUsers: async () => [],
    readMarketConfig: async () => ({ companies: [] }),
  }
  const api = load('server/utils/upload-guard.ts', context, {
    './operations': { recordOperation: async () => {} },
    '@vercel/blob': {
      list: async () => ({ blobs, hasMore: false }),
      del: async (url) => deleted.push(url),
    },
  })
  return { api, storage, context, deleted, journal, blobs }
}
for (const remote of [false, true])
  test(`upload quotas are atomic and retries cannot enlarge an existing reservation (${remote ? 'Redis protocol' : 'local'})`, async () => {
    const h = uploads(remote),
      at = Date.parse('2026-11-26T12:00:00Z')
    await h.api.reserveUpload('stickers/a.webp', 1, 'one', at)
    await h.api.reserveUpload('stickers/a.webp', 1, 'one', at)
    await assert.rejects(
      () => h.api.reserveUpload('stickers/a.webp', 100, 'one', at),
      (e) => e.statusCode === 429,
    )
    const results = await Promise.allSettled(
      Array.from({ length: 60 }, (_, i) =>
        h.api.reserveUpload(`stickers/b${i}.webp`, 1, 'one', at),
      ),
    )
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 59)
    await h.api.reserveUpload('stickers/next.webp', 1, 'one', at + 3600000)
    await h.api.reserveUpload('stickers/other.webp', 1, 'other', at)
  })
test('upload byte caps and cleanup protect linked, recent, untracked and mismatched files', async () => {
  const h = uploads(),
    now = Date.parse('2026-11-26T12:00:00Z'),
    old = now - 4 * 86400000
  assert.equal(h.api.uploadSize(JSON.stringify({ size: 100 }), 'avatars/a.webp'), 100)
  assert.throws(() =>
    h.api.uploadSize(JSON.stringify({ size: 11 * 1024 * 1024 }), 'avatars/a.webp'),
  )
  assert.equal(
    h.api.orphanCandidate(
      { path: 'stickers/a.webp', createdAt: old },
      'stickers/a-xyz.webp',
      old,
      new Set(),
      'https://blob/a',
      now,
    ),
    true,
  )
  assert.equal(
    h.api.orphanCandidate(
      { path: 'stickers/a.webp', createdAt: old },
      'stickers/a-xyz.webp',
      now,
      new Set(),
      'https://blob/a',
      now,
    ),
    false,
  )
  assert.equal(
    h.api.orphanCandidate(
      { path: 'stickers/a.webp', createdAt: old },
      'stickers/a-other-xyz.webp',
      old,
      new Set(),
      'https://blob/a',
      now,
    ),
    false,
  )
  assert.equal(
    h.api.orphanCandidate(
      { path: 'stickers/a.webp', createdAt: old },
      'stickers/a.webp',
      old,
      new Set(['https://blob/a']),
      'https://blob/a',
      now,
    ),
    false,
  )
  const refs = h.api.uploadReferences(
    [{ media: [{ src: 'photo', poster: 'poster' }] }],
    [{ avatar: 'avatar' }],
    { companies: [{ logo: 'logo' }] },
  )
  assert.equal(refs.size, 4)
  await h.api.reserveUpload('/api/media/orphan.webp', 1, 'one', old)
  h.storage.set('uploads:orphan.webp', 'data')
  h.storage.set('uploads:untracked.webp', 'protected')
  const preview = await h.api.cleanupUploads({}, true, now)
  assert.equal(preview.candidates, 1)
  assert.equal(h.deleted.length, 0)
  await h.api.cleanupUploads({}, false, now)
  assert.deepEqual(h.deleted, ['uploads:orphan.webp'])
  assert.equal(h.storage.get('uploads:untracked.webp'), 'protected')
})

for (const remote of [false, true])
  test(`upload daily byte budget survives hour boundaries (${remote ? 'Redis protocol' : 'local'})`, async () => {
    const h = uploads(remote),
      at = Date.parse('2026-11-26T12:00:00Z'),
      size = 100 * 1024 * 1024
    for (let i = 0; i < 20; i++)
      await h.api.reserveUpload(`stickers/large${i}.mp4`, size, 'one', at)
    await assert.rejects(
      () => h.api.reserveUpload('stickers/over.mp4', size, 'one', at + 3600000),
      (e) => e.statusCode === 429,
    )
    await h.api.reserveUpload('stickers/tomorrow.mp4', size, 'one', at + 86400000)
  })

test('cleanup preserves referenced files, the other environment and delayed uploads until old enough', async () => {
  const h = uploads(),
    now = Date.parse('2026-11-26T12:00:00Z'),
    old = now - 4 * 86400000
  await h.api.reserveUpload('/api/media/linked.webp', 1, 'one', old)
  h.context.listStickers = async () => [
    { status: 'pending', media: [{ src: '/api/media/linked.webp' }] },
  ]
  h.storage.set('uploads:linked.webp', 'keep')
  await h.api.cleanupUploads({}, false, now)
  assert.equal(h.storage.get('uploads:linked.webp'), 'keep')
  h.context.blobEnabled = true
  h.context.blobFolder = 'dev/'
  h.context.blobAuth = () => ({})
  await h.api.reserveUpload('stickers/prod.webp', 1, 'one', old)
  await h.api.reserveUpload('dev/stickers/late.webp', 1, 'one', old)
  h.blobs.push({
    pathname: 'dev/stickers/late-abc.webp',
    url: 'https://blob/late',
    uploadedAt: new Date(now),
  })
  await h.api.cleanupUploads({}, false, now)
  assert.equal(h.deleted.length, 0)
  assert.ok(h.storage.get('upload:intents')['dev/stickers/late.webp'])
  await h.api.cleanupUploads({}, false, now + 4 * 86400000)
  assert.deepEqual(h.deleted, ['https://blob/late'])
  assert.ok(h.storage.get('upload:intents')['stickers/prod.webp'])
})

test('operational events are bounded, deduplicated and omit query secrets', async () => {
  const storage = new Map()
  const a = load('server/utils/operations.ts', {
    redisEnabled: false,
    useStorage: () => ({
      getItem: async (k) => storage.get(k),
      setItem: async (k, v) => storage.set(k, v),
    }),
  })
  await a.recordOperation('Upload', 'error', 'Fejl', '/api/upload?token=secret')
  await a.recordOperation('Upload', 'error', 'Fejl', '/api/upload?token=other')
  assert.equal((await a.operationEvents()).length, 1)
  assert.equal((await a.operationEvents())[0].path, '/api/upload')
  await Promise.all(
    Array.from({ length: 110 }, (_, i) => a.recordOperation('Test', 'info', String(i))),
  )
  assert.equal((await a.operationEvents()).length, 100)
})
