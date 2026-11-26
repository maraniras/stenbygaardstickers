import { createHash, randomUUID } from 'node:crypto'
import type { EconomyRecord, BananaTransaction } from '../../../shared/types/economy'

const GAME_FIELDS = [
  'days',
  'market',
  'crosswordLetterPurchases',
  'adventPlans',
  'adventGifts',
  'advent',
  'slotGame',
  'bananjack',
  'rouletteGame',
] as const
export type StoredWallet = Partial<EconomyRecord> & {
  storageVersion?: 2
  gameRevision?: string
  localGames?: Record<string, unknown>
  localJournal?: Record<string, BananaTransaction>
}
export function splitEconomy(record: EconomyRecord) {
  const wallet: StoredWallet = { ...record, storageVersion: 2, gameRevision: randomUUID() }
  const games: Record<string, unknown> = {}
  for (const field of GAME_FIELDS) {
    if (record[field] !== undefined) games[field] = record[field]
    delete wallet[field]
  }
  return { wallet, games: { revision: wallet.gameRevision, data: games } }
}
export function joinEconomy(
  wallet: StoredWallet,
  games?: { revision: string; data: Record<string, unknown> },
): EconomyRecord {
  if (wallet.storageVersion !== 2) return wallet as EconomyRecord
  if (!games || games.revision !== wallet.gameRevision)
    throw Error('Saldo og spiltilstand har forskellige revisioner')
  const {
    storageVersion: _version,
    gameRevision: _revision,
    localGames: _games,
    localJournal: _journal,
    ...base
  } = wallet
  return { ...base, ...games.data } as EconomyRecord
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
    .map((item) => [transactionKey(item), item] as const)
}
