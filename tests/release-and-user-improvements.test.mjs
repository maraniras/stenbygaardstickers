import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { setup } from './helpers/economy-harness.mjs'
import { outboxSupport } from './helpers/outbox-support.mjs'

test('release rehearsal upgrades real pre-v3 storage, rolls back for the archived old reader, then upgrades again', async () => {
  const old = setup(false, ['tests/fixtures/economy-store-before-v3.ts'])
  await old.api.mutateEconomy('Anna', (r) => {
    old.api.creditBananas(r, 'earned-before-upgrade', 500, 'Gammel belønning')
    r.market = {
      favorites: ['a'],
      holdings: [{ companyId: 'a', quantity: 2, cost: 50 }],
      history: [],
    }
    r.days = { '2026-11-26': { city: { guesses: ['x'], finished: false, won: false, reward: 0 } } }
  })
  const current = setup(false, ['server/utils/backup-restore.ts'])
  current.storage.set('economy:anna', structuredClone(old.storage.get('economy:anna')))
  await current.api.mutateEconomy('Anna', (r) =>
    current.api.creditBananas(r, 'after-upgrade', 100, 'Ny belønning'),
  )
  const account = await current.api.readEconomy('Anna')
  assert.equal(account.balance, 600)
  assert.equal(account.market.holdings[0].quantity, 2)
  assert.equal(account.days['2026-11-26'].city.guesses[0], 'x')
  const backup = {
    createdAt: new Date().toISOString(),
    stickers: [],
    ratings: {},
    users: [],
    economy: { anna: account },
    journal: { anna: await current.api.economyJournal('Anna') },
  }
  const downgraded = setup(false, ['tests/fixtures/economy-store-before-v3.ts'])
  const destination = {
    getKeys: async () => [...downgraded.storage.keys()],
    setItem: async (k, v) => downgraded.storage.set(k, v),
    getItem: async (k) => downgraded.storage.get(k),
  }
  await current.api.restoreBackupToEmptyStore(backup, destination, 'legacy')
  const readable = await downgraded.api.readEconomy('Anna')
  assert.equal(readable.balance, 600)
  assert.equal(readable.market.holdings[0].quantity, 2)
  assert.equal(readable.storageVersion, undefined)
  await downgraded.api.mutateEconomy('Anna', (r) =>
    downgraded.api.creditBananas(r, 'after-rollback', 50, 'Efter tilbageførsel'),
  )
  for (const [key, value] of downgraded.storage) current.storage.set(key, structuredClone(value))
  await current.api.mutateEconomy('Anna', (r) =>
    current.api.creditBananas(r, 'after-upgrade', 100, 'Må ikke gentages'),
  )
  assert.equal((await current.api.readEconomy('Anna')).balance, 650)
  assert.equal((await current.api.economyJournal('Anna')).length, 3)
  await mkdir(resolve('.data'), { recursive: true })
  const folder = await mkdtemp(resolve('.data/release-rehearsal-')),
    input = join(folder, 'backup.json'),
    output = join(folder, 'rollback.json')
  await writeFile(input, JSON.stringify(backup))
  const run = spawnSync(process.execPath, ['scripts/prepare-rollback.mjs', input, output], {
    encoding: 'utf8',
    windowsHide: true,
  })
  assert.equal(run.status, 0, run.stderr)
  assert.equal(JSON.parse(await readFile(output, 'utf8')).storage['economy:anna'].balance, 600)
})

test('durable notifications survive failure and respect leases and changed preferences', async () => {
  const user = { name: 'Anna', createdAt: new Date().toISOString(), devices: {} }
  const context = { findUser: async () => ({ key: 'anna', user }) },
    a = outboxSupport(context),
    now = new Date()
  const message = { title: 'Du vandt', body: 'Tillykke', url: '/praemier', tag: 'prize-1' }
  a.queueUserNotifications(user, [{ type: 'badges', message }], now)
  a.queueUserNotifications(user, [{ type: 'badges', message }], now)
  assert.equal(Object.keys(user.pendingNotifications).length, 1)
  assert.equal(user.activity.length, 1)
  await a.drainUserNotifications(
    'anna',
    async () => {
      throw Error('network')
    },
    now,
  )
  assert.equal(Object.keys(user.pendingNotifications).length, 1)
  let sent = 0
  const later = new Date(now.getTime() + 61000)
  await Promise.all([
    a.drainUserNotifications(
      'anna',
      async () => {
        sent++
      },
      later,
    ),
    a.drainUserNotifications(
      'anna',
      async () => {
        sent++
      },
      later,
    ),
  ])
  assert.equal(sent, 1)
  assert.equal(Object.keys(user.pendingNotifications).length, 0)
  a.queueUserNotifications(
    user,
    [{ type: 'badges', message: { ...message, tag: 'prize-2' } }],
    later,
  )
  user.notify = { badges: false }
  await a.drainUserNotifications(
    'anna',
    async () => {
      sent++
    },
    later,
  )
  assert.equal(sent, 1)
  assert.equal(Object.keys(user.pendingNotifications).length, 0)
})

test('personal prizes expose only this owner’s opened physical prizes, with delivery status', () => {
  const { api: a } = setup(false, ['server/domains/economy/prizes.ts'])
  const prize = {
    kind: 'physical',
    reward: 'mix-max',
    title: 'Mix Max',
    description: '',
    instructions: '',
  }
  const draw = {
    year: 2026,
    catalog: { 'mix-max': prize, 'rta-mug': { ...prize, reward: 'rta-mug', title: 'Hemmeligt' } },
    awards: [
      { winner: 'Anna', day: 3, reward: 'mix-max' },
      { winner: 'Anna', day: 24, reward: 'rta-mug' },
      { winner: 'Norsk', day: 4, reward: 'mix-max' },
    ],
  }
  const wallet = {
    ...a.freshEconomy(),
    advent: {
      2026: {
        3: {
          day: 3,
          prize,
          openedAt: '2026-12-03T10:00:00Z',
          amount: 250,
          deliveries: { '2026:0': '2026-12-04T10:00:00Z' },
        },
      },
    },
    parcelRewards: {
      one: {
        year: 2026,
        parcelId: 'one',
        openedAt: '2026-12-28T10:00:00Z',
        reward: { kind: 'rta-mug', title: 'RTA-kop', amount: 50 },
      },
      two: {
        year: 2026,
        parcelId: 'two',
        openedAt: '2026-12-28T10:00:00Z',
        reward: { kind: 'bananas', title: 'Bananer', amount: 50 },
      },
    },
  }
  const rows = a.personalPrizes('Anna', wallet, draw, {
    winner: { name: 'Norsk', at: '2026-11-26' },
    opensAt: null,
    finished: {},
    attempts: {},
  })
  assert.equal(rows.length, 2)
  assert.equal(
    rows.some((p) => p.title === 'Hemmeligt'),
    false,
  )
  assert.equal(rows.find((p) => p.id === 'calendar:2026:0').deliveredAt, '2026-12-04T10:00:00Z')
  assert.equal(rows.find((p) => p.id.startsWith('parcel:')).deliveredAt, null)
})
