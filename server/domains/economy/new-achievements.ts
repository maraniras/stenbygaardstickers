import type { EconomyRecord } from '../../../shared/types/economy'
import { CROSSWORD_IDS } from '../../../shared/utils/crosswords'

export function recordCrosswordCompletion(record: EconomyRecord, id: string, at: string) {
  const completions = (record.crosswordCompletions ??= {})
  if (completions[id]) return false
  completions[id] = at
  return true
}

export function syncRecordedAchievements(record: EconomyRecord, now = new Date()) {
  if (
    !record.adminGiftReceivedAt &&
    Object.keys(record.claims).some((id) => id.startsWith('admin-grant:'))
  )
    record.adminGiftReceivedAt =
      record.history.find((t) => t.id.startsWith('admin-grant:') && t.amount > 0)?.at ??
      now.toISOString()
  for (const [id, at] of Object.entries(record.crosswordWins ?? {}))
    recordCrosswordCompletion(record, id, at)
}

/** Once per projection migration; no answers or private progress enter public wallets. */
export async function historicalCrosswordCompletions() {
  const result: Record<string, Record<string, string>> = {}
  await Promise.all(
    CROSSWORD_IDS.map(async (id) => {
      const state = await readCrossword(id)
      for (const finished of Object.values(state.finished))
        (result[nameKey(finished.name)] ??= {})[id] = finished.at
    }),
  )
  return result
}
