import type { EconomyRecord } from '../../../shared/types/economy'
import { CROSSWORD_IDS } from '../../../shared/utils/crosswords'
import { equippedProfileFrame } from '../../../shared/utils/profile-frames'
import { equippedProfileBanner } from '../../../shared/utils/profile-banners'

export function recordProfileDresscode(
  record: EconomyRecord,
  profile: Parameters<typeof equippedProfileFrame>[0] & Parameters<typeof equippedProfileBanner>[0],
  now = new Date(),
) {
  if (equippedProfileFrame(profile) && equippedProfileBanner(profile))
    record.profileDressedAt ??= now.toISOString()
}

export function canEarnUnaidedCrossword(
  record: EconomyRecord | undefined | null,
  id: string,
  finished: { at: string; lifelineBadgeEligible?: true },
  stolen = false,
) {
  if (record?.crosswordUnaidedAt || stolen || (id === '1' && !finished.lifelineBadgeEligible))
    return false
  const help = record?.crosswordLifelines?.[id]
  return (
    !record?.crosswordLetterPurchases?.[id]?.length &&
    !Object.keys(help?.fifty ?? {}).length &&
    !help?.wordChecks?.length
  )
}
export function recordUnaidedCrossword(
  record: EconomyRecord,
  id: string,
  finished: { at: string; lifelineBadgeEligible?: true },
  stolen = false,
) {
  if (!canEarnUnaidedCrossword(record, id, finished, stolen)) return false
  record.crosswordUnaidedAt = finished.at
  return true
}

export function recordCrosswordCompletion(record: EconomyRecord, id: string, at: string) {
  const completions = (record.crosswordCompletions ??= {})
  if (completions[id]) return false
  completions[id] = at
  return true
}

export function syncRecordedAchievements(record: EconomyRecord, now = new Date()) {
  const purchase = Object.values(record.shopPurchases ?? {}).sort((a, b) =>
    a.at.localeCompare(b.at),
  )[0]
  if (purchase) record.milestones['shop-first-purchase'] ??= purchase.at
  if (record.profileDressedAt) record.milestones['profile-dresscode'] ??= record.profileDressedAt
  if (record.crosswordUnaidedAt)
    record.milestones['crossword-no-lifelines'] ??= record.crosswordUnaidedAt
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
