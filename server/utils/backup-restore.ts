import type { Backup } from './backup'
import { splitEconomy, transactionKey } from '../domains/economy/storage-layout'
import { isCrosswordId } from '../../shared/utils/crosswords'
/** Local unstorage layout; the supplied destination must be empty. No production restore route. */
export function backupRestoreEntries(
  backup: Backup,
  layout: 'current' | 'legacy' = 'current',
): Record<string, unknown> {
  if (
    !backup ||
    !Number.isFinite(Date.parse(backup.createdAt)) ||
    !Array.isArray(backup.stickers) ||
    !backup.ratings ||
    !Array.isArray(backup.users) ||
    !backup.economy
  )
    throw Error('Backup mangler nødvendige data')
  const unique = (values: string[]) => values.length === new Set(values).size
  if (
    !unique(backup.stickers.map((s) => s.id)) ||
    !unique(backup.users.map((u) => u.name.toLocaleLowerCase('da')))
  )
    throw Error('Backup indeholder dubletter')
  const entries: Record<string, unknown> = {
    stickers: {
      stickers: Object.fromEntries(backup.stickers.map((s) => [s.id, s])),
      seeded: backup.stickers.map((s) => s.id),
    },
    ratings: backup.ratings,
    comments: { comments: {}, likes: backup.commentLikes ?? {} },
    users: {
      users: Object.fromEntries(backup.users.map((u) => [u.name.toLocaleLowerCase('da'), u])),
      tokens: Object.fromEntries(
        backup.users.flatMap((u) =>
          Object.keys(u.devices).map((hash) => [hash, u.name.toLocaleLowerCase('da')]),
        ),
      ),
      codes: {},
    },
  }
  const comments = (entries.comments as { comments: Record<string, Record<string, CommentData>> })
    .comments
  for (const c of backup.comments ?? []) (comments[c.stickerId] ??= {})[c.id] = c
  for (const [name, record] of Object.entries(backup.economy)) {
    if (!Number.isSafeInteger(record.balance) || record.balance < 0 || !record.claims)
      throw Error('Ugyldig saldo i backup')
    const split = splitEconomy(record)
    entries[`economy:${encodeURIComponent(name)}`] =
      layout === 'legacy'
        ? structuredClone(record)
        : {
            ...split.wallet,
            localGames: split.games,
            localJournal: Object.fromEntries(
              (backup.journal?.[name] ?? record.history).map((t) => [transactionKey(t), t]),
            ),
            localEffect: backup.effects?.[name],
          }
    // Keep audit history separately even when older code only reads the last 250.
    if (layout === 'legacy')
      entries[`economy-journal-legacy:${encodeURIComponent(name)}`] =
        backup.journal?.[name] ?? record.history
  }
  if (backup.games) {
    entries['games:secret'] = backup.games.secret
    entries['games:wordle:history'] = backup.games.wordle
  }
  if (backup.adventDraw) entries[`advent:${backup.adventDraw.year}:draw`] = backup.adventDraw
  if (backup.parcelGames) entries['parcel-games-v2'] = backup.parcelGames
  if (backup.crossword) entries['crossword-games:1'] = backup.crossword
  for (const [id, state] of Object.entries(backup.crosswords ?? {})) {
    if (!isCrosswordId(id)) throw Error('Ukendt krydsord i backup')
    entries[`crossword-games:${id}`] = state
  }
  if (backup.market) {
    if (backup.market.notifications)
      entries['market:notifications:v1'] = backup.market.notifications
    entries['market:config'] = backup.market.config
    if (backup.market.engine) entries['market:engine:v1'] = backup.market.engine
    for (const [key, packed] of Object.entries(backup.market.history)) {
      if (!/^market:history:(minute|quarter|hour):\d+$/.test(key) || typeof packed !== 'string')
        throw Error('Ugyldigt kursarkiv')
      entries[key] = packed
    }
  }
  if (backup.casino) entries['bananjack:shuffle-mode'] = backup.casino.shuffleMode
  if (backup.features) entries['features:v1'] = backup.features
  if (backup.shop) entries['shop:config:v1'] = backup.shop
  if (backup.scheduledPushes)
    entries['push:scheduled'] = Object.fromEntries(
      backup.scheduledPushes.map((job) => [job.id, { ...job, lease: undefined }]),
    )
  return entries
}
export async function restoreBackupToEmptyStore(
  backup: Backup,
  destination: {
    getKeys: () => Promise<string[]>
    setItem: (key: string, value: any) => Promise<unknown>
    getItem: (key: string) => Promise<unknown>
  },
  layout: 'current' | 'legacy' = 'current',
) {
  const entries = backupRestoreEntries(backup, layout)
  if ((await destination.getKeys()).length)
    throw Error('Gendannelsestesten kræver et tomt, isoleret lager')
  for (const [key, value] of Object.entries(entries))
    await destination.setItem(key, structuredClone(value))
  for (const [key, value] of Object.entries(entries))
    if (JSON.stringify(await destination.getItem(key)) !== JSON.stringify(value))
      throw Error('Gendannelsestesten fejlede')
  return {
    verified: true as const,
    layout,
    keys: Object.keys(entries).length,
    users: backup.users!.length,
    stickers: backup.stickers.length,
    accounts: Object.keys(backup.economy!).length,
  }
}
