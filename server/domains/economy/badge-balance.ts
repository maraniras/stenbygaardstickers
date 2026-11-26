import type { EconomyRecord } from '../../../shared/types/economy'
import { badgeTransitionBonus } from '../../../shared/utils/badge-balance'
import { NEW_BADGE_IDS } from '../../../shared/utils/new-badges'

/** Called inside the account CAS/lock before any new action or settlement. No currency changes. */
export async function migrateBadgeBalance(record: EconomyRecord, name: string) {
  if (record.badgeBalance?.version === 2) return
  const context = await economyContext()
  const badges = badgesFor(name, context.stickers, context.ratings, {
    comments: context.comments,
    economy: { [nameKey(name)]: publicEconomy(record) },
  })
  record.badgeBalance = {
    version: 2,
    bonus: badgeTransitionBonus(badges),
    at: new Date().toISOString(),
  }
  // Existing achievements must not generate retroactive payments at changed prices.
  for (const badge of badges) {
    if (
      !badge.earned ||
      NEW_BADGE_IDS.has(badge.id) ||
      badge.id === 'pioneer' ||
      (badge.kind === 'record' && !badge.final)
    )
      continue
    for (let level = 1; level <= (badge.kind === 'tier' ? badge.level : 1); level++) {
      const key = badge.kind === 'tier' ? `${badge.id}:${level}` : badge.id
      record.claims[`badge:${key}`] ??= true
    }
  }
}
