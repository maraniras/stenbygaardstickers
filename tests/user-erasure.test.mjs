import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'
import vm from 'node:vm'
import ts from 'typescript'
import { readFileSync } from 'node:fs'

function erasureHarness() {
  const h = setup(false, [
    'server/utils/users.ts',
    'server/domains/platform/user-erasure.ts',
    'shared/utils/user-deletion.ts',
  ])
  h.api.useStorage = () => ({
    getItem: async (key) => structuredClone(h.storage.get(key)),
    setItem: async (key, value) => {
      h.storage.set(key, structuredClone(value))
    },
    removeItem: async (key) => h.storage.delete(key),
    getKeys: async (prefix = '') => [...h.storage.keys()].filter((k) => k.startsWith(prefix)),
  })
  h.api.blobFolder = ''
  h.api.URL = URL
  h.api.blobEnabled = false
  h.api.listBackups = async () =>
    [...h.storage.keys()].filter((k) => k.startsWith('backups:')).map((k) => ({ name: k.slice(8) }))
  h.api.isAvatarFile = (src) => src.startsWith('/api/media/')
  h.api.gameSecret = async () => 'test-secret'
  return h
}
test('30 full days are required, including the exact boundary, and active/invalid dates are rejected', () => {
  const { api: a } = erasureHarness(),
    at = Date.parse('2026-12-01T10:30:00Z')
  assert.equal(a.canDeleteUser('2026-12-01T10:30:00Z', at + 30 * 86400000 - 1), false)
  assert.equal(a.canDeleteUser('2026-12-01T10:30:00Z', at + 30 * 86400000), true)
  assert.equal(a.canDeleteUser(undefined, at), false)
  assert.equal(a.canDeleteUser('invalid', at), false)
})
test('erasure removes ownership and votes, anonymizes historical winners, and keeps unrelated names intact', () => {
  const { api: a } = erasureHarness(),
    r = a.erasureRules({
      name: 'Anna',
      tokens: ['secret-token'],
      endpoints: ['https://push.example/secret'],
    })
  const input = {
    by: ['Anna', 'Annabel', 'Mikkel', 'Anna Marie'],
    winner: { name: 'Anna', at: '2026-12-01' },
    votes: { 'u:anna': 5, 'u:mikkel': 4 },
    comments: [
      { author: 'Anna', text: 'Sensitive private text', mentions: ['Mikkel'] },
      { author: 'Mikkel', text: 'Hej @Anna og Annabel' },
    ],
    encoded: JSON.stringify({ name: 'Anna' }),
    users: [
      { name: 'Anna', devices: {} },
      { name: 'Mikkel', devices: {} },
    ],
  }
  const clean = r.scrub(input)
  assert.deepEqual(Array.from(clean.by), ['Annabel', 'Mikkel', 'Anna Marie'])
  assert.equal(clean.winner.name, 'Slettet bruger')
  assert.equal(clean.winner.at, input.winner.at)
  assert.equal(clean.votes['u:anna'], undefined)
  assert.equal(clean.votes['u:mikkel'], 4)
  assert.equal(clean.comments[0].text, 'Kommentaren er slettet.')
  assert.equal(clean.comments[1].text, 'Hej Slettet bruger og Annabel')
  assert.equal(JSON.parse(clean.encoded).name, 'Slettet bruger')
  assert.equal(clean.users.length, 1)
  assert.equal(input.comments[0].text, 'Sensitive private text')
})
test('deletion is resumable and cleans auth, wallet, games, public references, backups and encrypted archives', async () => {
  const h = erasureHarness(),
    a = h.api
  const token = await a.claimName('Anna'),
    otherToken = await a.claimName('Mikkel')
  const user = (await a.findUser('Anna')).user
  await assert.rejects(a.beginUserDeletion('anna', 'early'), { statusCode: 409 })
  await a.updateUser('anna', (u) => {
    u.deactivatedAt = new Date(Date.now() - 31 * 86400000).toISOString()
    u.avatar = '/api/media/private-avatar.webp'
  })
  await a.mutateEconomy('Anna', (w) => {
    w.balance = 100
    w.market = { holdings: [], ledger: [] }
  })
  h.storage.set('stickers', { stickers: { s: { by: ['Anna', 'Mikkel'] } }, seeded: ['s'] })
  h.storage.set('ratings', { s: { 'u:anna': 5, 'u:mikkel': 4 } })
  h.storage.set('comments', {
    comments: { s: { c: { author: 'Anna', text: 'Sensitive private text' } } },
    likes: { c: { 'u:anna': 'Anna', 'u:mikkel': 'Mikkel' } },
  })
  h.storage.set('crossword:3', {
    winner: { name: 'Anna', at: '2026-12-01' },
    finished: { 'u:anna': { name: 'Anna' }, 'u:mikkel': { name: 'Mikkel' } },
    progress: { 'u:anna': { letters: { '1:1': 'A' } } },
  })
  h.storage.set('parcel-games-v2', {
    2026: {
      players: ['Anna', 'Mikkel'],
      parcels: [{ owner: 'Anna', amount: 100 }],
      events: [{ name: 'Anna' }],
    },
  })
  h.storage.set('push-all', {
    'https://push.example/secret': { endpoint: 'https://push.example/secret' },
  })
  await a.updateUser('anna', (u) => {
    Object.values(u.devices)[0].push = { endpoint: 'https://push.example/secret' }
  })
  const pair = await a.createPairCode('anna')
  h.storage.set('uploads:private-avatar.webp', 'image bytes')
  const own = a.packJournalArchive(
    { t: { id: 't', at: '2026-01-01', amount: 100, label: 'Private' } },
    'test-secret',
  )
  const other = a.packJournalArchive(
    { t: { id: 't', at: '2026-01-01', amount: 10, label: 'Gave fra Anna' } },
    'test-secret',
  )
  h.storage.set('economy-journal-archives:anna', [
    { id: 'own', count: 1, sha256: 'old', createdAt: '2026-01-01' },
  ])
  h.storage.set('economy-journal-archives:mikkel', [
    { id: 'other', count: 1, sha256: 'old', createdAt: '2026-01-01' },
  ])
  h.storage.set('journal-archive:own', own.toString('base64'))
  h.storage.set('journal-archive:other', other.toString('base64'))
  h.storage.set('backups:before.json', {
    createdAt: '2026-12-01',
    users: [user, (await a.findUser('Mikkel')).user],
    economy: { anna: { balance: 100 }, mikkel: { balance: 200 } },
    stickers: [{ by: ['Anna', 'Mikkel'] }],
  })
  await a.eraseUserStep('Anna', {})
  await assert.rejects(a.setUserActive('anna', true), { statusCode: 403 })
  await assert.rejects(
    a.mutateEconomy('Anna', (w) => {
      w.balance++
    }),
    { statusCode: 403 },
  )
  let result
  for (let i = 0; i < 60; i++) {
    result = await a.eraseUserStep('Anna', {})
    if (result.done) break
  }
  assert.equal(result.done, true)
  assert.equal(await a.findUser('Anna'), undefined)
  assert.equal(await a.userForToken(token), undefined)
  assert.equal(await a.redeemPairCode(pair.code, 'test'), undefined)
  assert.ok(await a.userForToken(otherToken))
  assert.equal(h.storage.has('economy:anna'), false)
  assert.equal(h.storage.has('economy-public:anna'), false)
  assert.equal(h.storage.has('uploads:private-avatar.webp'), false)
  assert.equal(h.storage.has('journal-archive:own'), false)
  assert.equal(h.storage.get('ratings').s['u:anna'], undefined)
  assert.deepEqual(h.storage.get('stickers').stickers.s.by, ['Mikkel'])
  assert.equal(h.storage.get('crossword:3').winner.name, 'Slettet bruger')
  assert.equal(h.storage.get('crossword:3').finished['u:anna'], undefined)
  assert.equal(h.storage.get('backups:before.json').users.length, 1)
  assert.equal(h.storage.get('backups:before.json').economy.anna, undefined)
  assert.equal(Object.keys(h.storage.get('push-all')).length, 0)
  const archive = a.unpackJournalArchive(
    Buffer.from(h.storage.get('journal-archive:other'), 'base64'),
    'test-secret',
  )
  assert.equal(archive.t.label, 'Gave fra Slettet bruger')
  await assert.rejects(
    a.mutateEconomy('Anna', (w) => {
      w.balance++
    }),
    { statusCode: 403 },
  )
})

test('Redis scrubbing retries a conflicting write, retains unrelated fields and removes indexed votes', async () => {
  const { api: a } = erasureHarness()
  a.redisEnabled = true
  const hashes = new Map([
    [
      'comments:s',
      new Map([['c', JSON.stringify({ author: 'Anna', text: 'private', reply: 'Mikkel' })]]),
    ],
    [
      'rating:s',
      new Map([
        ['u:anna', '5'],
        ['u:mikkel', '4'],
      ]),
    ],
  ])
  let conflict = true
  a.redis = async (commands) =>
    commands.map(([cmd, key, field]) => {
      const hash = hashes.get(key)
      if (cmd === 'TYPE') return hash ? 'hash' : 'none'
      if (cmd === 'HGETALL') return [...(hash?.entries() ?? [])].flat()
      if (cmd === 'HGET') return hash?.get(field) ?? null
      throw Error(cmd)
    })
  a.redisEval = async (_script, [key], [raw, field, , next, action]) => {
    const hash = hashes.get(key)
    if (conflict && key === 'comments:s') {
      conflict = false
      hash.set(field, JSON.stringify({ ...JSON.parse(raw), unrelatedEdit: 42 }))
      return 0
    }
    if (hash.get(field) !== raw) return 0
    if (action === 'delete') hash.delete(field)
    else hash.set(field, next)
    return 1
  }
  const identity = { name: 'Anna', tokens: [], endpoints: [] }
  await a.eraseDataKey('comments:s', identity)
  await a.eraseDataKey('rating:s', identity)
  const comment = JSON.parse(hashes.get('comments:s').get('c'))
  assert.equal(comment.author, 'Slettet bruger')
  assert.equal(comment.unrelatedEdit, 42)
  assert.equal(hashes.get('rating:s').get('u:anna'), undefined)
  assert.equal(hashes.get('rating:s').get('u:mikkel'), '4')
})

test('Redis account guard blocks delayed jobs for deleted and erasing profiles, but allows a genuinely new account', async () => {
  const h = setup(true),
    a = h.api
  const cutoff = '2026-12-01T00:00:00.000Z'
  h.hashes.set('users:erased', new Map([[a.erasureFingerprint('Anna'), cutoff]]))
  await assert.rejects(
    a.mutateEconomy('Anna', (w) => {
      w.balance = 100
    }),
    { statusCode: 403 },
  )
  h.hashes.set(
    'users',
    new Map([['anna', JSON.stringify({ createdAt: '2026-11-01T00:00:00.000Z' })]]),
  )
  await assert.rejects(
    a.mutateEconomy('Anna', (w) => {
      w.balance = 100
    }),
    { statusCode: 403 },
  )
  h.hashes
    .get('users')
    .set(
      'anna',
      JSON.stringify({ createdAt: '2026-12-02T00:00:00.000Z', deletion: { stage: 'init' } }),
    )
  await assert.rejects(
    a.mutateEconomy('Anna', (w) => {
      w.balance = 100
    }),
    { statusCode: 403 },
  )
  h.hashes.get('users').set('anna', JSON.stringify({ createdAt: '2026-12-02T00:00:00.000Z' }))
  assert.equal(
    (
      await a.mutateEconomy('Anna', (w) => {
        w.balance = 100
      })
    ).record.balance,
    100,
  )
})

test('an interrupted backup cleanup can resume and preview cannot erase production blob folders', async () => {
  const h = erasureHarness(),
    a = h.api
  await a.claimName('Anna')
  await a.updateUser('anna', (u) => {
    u.deactivatedAt = new Date(Date.now() - 31 * 86400000).toISOString()
  })
  h.storage.set('backups:test.json', { users: [(await a.findUser('Anna')).user] })
  const storage = a.useStorage
  let fail = true
  a.useStorage = () => ({
    ...storage(),
    setItem: async (key, value) => {
      if (key === 'backups:test.json' && fail) {
        fail = false
        throw Error('Temporary failure')
      }
      return storage().setItem(key, value)
    },
  })
  let result
  for (let i = 0; i < 30; i++) {
    try {
      result = await a.eraseUserStep('Anna', {})
    } catch (error) {
      assert.match(error.message, /Temporary failure/)
      break
    }
  }
  assert.equal((await a.findUser('Anna')).user.deletion.stage, 'backups')
  for (let i = 0; i < 30; i++) {
    result = await a.eraseUserStep('Anna', {})
    if (result.done) break
  }
  assert.equal(result.done, true)
  assert.equal(h.storage.get('backups:test.json').users.length, 0)
  a.blobFolder = 'dev/'
  assert.throws(() =>
    a.erasureBlobPath('https://test.public.blob.vercel-storage.com/avatars/a.webp', 'avatars'),
  )
  assert.equal(
    a.erasureBlobPath('https://test.public.blob.vercel-storage.com/dev/avatars/a.webp', 'avatars'),
    'dev/avatars/a.webp',
  )
})

test('admin deletion route requires admin and an explicit matching name before starting any cleanup', async () => {
  const calls = [],
    exports = {}
  vm.runInNewContext(
    ts.transpileModule(readFileSync('server/api/admin/users/[name].delete.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    {
      exports,
      require: () => ({
        eraseUserStep: async (name) => {
          calls.push(name)
          return { done: false }
        },
      }),
      defineEventHandler: (fn) => fn,
      requireAdmin: (event) => {
        if (!event.admin) throw { statusCode: 403 }
      },
      getRouterParam: () => 'Anna',
      readBody: async (event) => event.body,
      nameKey: (name) => name.toLocaleLowerCase('da'),
      createError: (value) => Object.assign(Error(value.statusMessage), value),
    },
  )
  await assert.rejects(exports.default({}), { statusCode: 403 })
  await assert.rejects(exports.default({ admin: true, body: { confirmName: 'Mikkel' } }), {
    statusCode: 400,
  })
  assert.equal(calls.length, 0)
  await exports.default({ admin: true, body: { confirmName: 'Anna' } })
  assert.deepEqual(calls, ['Anna'])
})
