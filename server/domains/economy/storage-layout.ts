import { createHash, randomUUID } from 'node:crypto'
import type { EconomyRecord, BananaTransaction } from '../../../shared/types/economy'

const GAME_FIELDS = [
  'days',
  'market',
  'marketProgress',
  'crosswordCompletions',
  'crosswordLetterPurchases',
  'crosswordLifelines',
  'adventPlans',
  'adventGifts',
  'advent',
  'slotGame',
  'bananjack',
  'banansplit',
  'rouletteGame',
] as const
export type StoredWallet = Partial<EconomyRecord> & {
  storageVersion?: 2
  gameRevision?: string
  localGames?: Record<string, unknown>
  localJournal?: Record<string, BananaTransaction | string>
  localEffect?: string
}
export function splitEconomy(record: EconomyRecord) {
  const wallet: StoredWallet = { ...record, storageVersion: 2, gameRevision: randomUUID() }
  const games: Record<string, unknown> = {}
  for (const field of GAME_FIELDS) {
    if (record[field] !== undefined) games[field] = record[field]
    delete wallet[field]
  }
  return {
    wallet,
    games: {
      revision: wallet.gameRevision,
      encoded: true,
      data: Object.fromEntries(
        Object.entries(games).map(([key, value]) => [key, JSON.stringify(value)]),
      ),
    },
  }
}
export function joinEconomy(
  wallet: StoredWallet,
  games?: { revision: string; encoded?: boolean; data: Record<string, unknown> },
): EconomyRecord {
  if (wallet.storageVersion !== 2) return wallet as EconomyRecord
  if (!games || games.revision !== wallet.gameRevision)
    throw Error('Saldo og spiltilstand har forskellige revisioner')
  const {
    storageVersion: _version,
    gameRevision: _revision,
    localGames: _games,
    localJournal: _journal,
    localEffect: _effect,
    ...base
  } = wallet
  const data = games.encoded
    ? Object.fromEntries(
        Object.entries(games.data).map(([key, value]) => [key, JSON.parse(String(value))]),
      )
    : games.data
  return { ...base, ...data } as EconomyRecord
}
export function transactionKey(item: BananaTransaction) {
  return createHash('sha256')
    .update(JSON.stringify([item.id, item.at, item.amount]))
    .digest('hex')
}
export function newJournalEntries(
  before: EconomyRecord | undefined,
  record: EconomyRecord,
  migrated: boolean,
) {
  const known = new Set(migrated ? before?.history.map(transactionKey) : [])
  return [...(!migrated ? (before?.history ?? []) : []), ...record.history]
    .filter((item) => !known.has(transactionKey(item)))
    .map((item) => {
      const id = transactionKey(item)
      return [id, item, `${new Date(item.at).toISOString()}|${id}`] as const
    })
}
