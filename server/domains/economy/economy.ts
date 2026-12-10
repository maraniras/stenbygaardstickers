import { syncSplitAchievements } from '../casino/bananasplit-achievements'
import type { EconomyRecord } from '../../../shared/types/economy'
import { syncJackStats } from '../casino/jack-stats'
import { syncWordleStats } from '../../utils/wordle-stats'
import { prepareCasinoDay } from '../casino/casino-limit'
import { boxesAchievements } from '../../../shared/utils/boxes-badges'
import { settleStickerRewards } from './sticker-rewards'
import { NEW_YEAR_GIFT, newYearGiftAvailable } from '../../../shared/utils/new-year-gift'
import { createRewardContextRead } from './reward-context-cache'
import { readPublicEconomyEntries, publicEconomyFromEntry } from './economy-store'
import { syncRecordedAchievements, recordProfileDresscode } from './new-achievements'
import { syncMarketAchievements } from '../market/market-achievements'

const contextRead = createRewardContextRead<Awaited<ReturnType<typeof loadEconomyContext>>>()

async function loadEconomyContext() {
  const stickers = withDistance(
    (await listStickers()).filter((s) => s.status === 'approved').map(publicSticker),
  )
  const [ratings, comments] = await Promise.all([
    ratingsEnabled ? getRatings() : Promise.resolve({}),
    commentStats(),
  ])
  return { stickers, ratings, comments }
}
export function economyContext() {
  return contextRead(loadEconomyContext)
}
export type EconomyContext = Awaited<ReturnType<typeof economyContext>>
export function creditBananas(
  record: EconomyRecord,
  id: string,
  amount: number,
  label: string,
  now = new Date(),
) {
  if (record.claims[id]) return false
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Ugyldig bananbelønning')
  record.claims[id] = true
  record.balance += amount
  record.peakBalance = Math.max(record.peakBalance, record.balance)
  record.history.unshift({ id, amount, label, at: now.toISOString() })
  record.history = record.history.slice(0, 250)
  if (id.startsWith('admin-grant:')) record.adminGiftReceivedAt ??= now.toISOString()
  return true
}
/** Idempotent migration + future rewards. Wallet is never erased on logout. */
export function settleEconomy(
  record: EconomyRecord,
  name: string,
  context: EconomyContext,
  now = new Date(),
) {
  syncRecordedAchievements(record, now)
  syncMarketAchievements(record, now)
  const boxes = boxesAchievements(record)
  if (boxes) record.boxesAchievements = boxes
  prepareCasinoDay(record, now)
  syncJackStats(record)
  syncWordleStats(record)
  syncSplitAchievements(record)
  creditBananas(record, 'welcome', STARTING_BANANAS, 'Velkommen · startsaldo', now)
  settleStickerRewards(record, name, context.stickers, now)
  const ordered = [...context.stickers].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  )
  const pioneers = new Map<string, Sticker>()
  for (const s of ordered) if (!pioneers.has(s.countryCode)) pioneers.set(s.countryCode, s)
  for (const [country, sticker] of pioneers)
    if (sticker.placedBy.some((n) => sameName(n, name)))
      creditBananas(record, `pioneer:${country}`, 60, `Pioner · ${sticker.country}`, now)
  // Rewarding a badge may unlock a wealth tier. Repeat until no new claims.
  for (let pass = 0; pass < 8; pass++) {
    let changed = false
    const badges = badgesFor(name, context.stickers, context.ratings, {
      now,
      comments: context.comments,
      economy: { [nameKey(name)]: publicEconomy(record) },
    })
    for (const b of badges) {
      if (!b.earned || b.id === 'pioneer') continue
      const levels = b.kind === 'tier' ? b.level : 1
      for (let level = 1; level <= levels; level++) {
        const key = b.kind === 'tier' ? `${b.id}:${level}` : b.id
        record.milestones[key] ??= now.toISOString()
        const amount = bananaRewardFor(b, level)
        if (
          amount &&
          creditBananas(
            record,
            `badge:${key}`,
            amount,
            `Badge · ${b.steps?.[level - 1]?.name ?? b.name}`,
            now,
          )
        )
          changed = true
      }
    }
    if (!changed) break
  }
}
/** Only the authenticated app-open route opts in; public/background sync never grants this gift. */
export function claimNewYearGift(record: EconomyRecord, now = new Date()) {
  return (
    newYearGiftAvailable(now) &&
    creditBananas(
      record,
      NEW_YEAR_GIFT.id,
      NEW_YEAR_GIFT.amount,
      'Godt nytår 2027 · en positiv start på året',
      now,
    )
  )
}
export async function syncEconomy(
  name: string,
  context?: EconomyContext,
  options: { appOpenedAt?: Date; profile?: Parameters<typeof recordProfileDresscode>[1] } = {},
) {
  const data = context ?? (await economyContext())
  return (
    await mutateEconomy(
      name,
      (record) => {
        if (options.profile) recordProfileDresscode(record, options.profile, options.appOpenedAt)
        if (options.appOpenedAt) claimNewYearGift(record, options.appOpenedAt)
        settleEconomy(record, name, data, options.appOpenedAt)
      },
      {
        skipUnchanged: true,
      },
    )
  ).record
}
export async function syncAllEconomies(names?: string[]) {
  const keys = names ? new Set(names.map(nameKey)) : undefined
  const users = (await listUsers()).filter(
    (user) => !user.deactivatedAt && (!keys || keys.has(nameKey(user.name))),
  )
  if (!users.length) return
  const context = await economyContext()
  for (const user of users) await syncEconomy(user.name, context, { profile: user })
}
export async function publicEconomies() {
  const entries = await readPublicEconomyEntries()
  const legacy = Object.values(entries).some((entry) => entry.legacyStickerRewards)
  const context = legacy ? await economyContext() : undefined
  return Object.fromEntries(
    await Promise.all(
      Object.entries(entries).map(async ([name, entry]) => {
        if (entry.legacyStickerRewards)
          return [name, publicEconomy(await syncEconomy(name, context))]
        if (entry.pendingRevealAt !== undefined && Date.now() >= entry.pendingRevealAt)
          return [name, publicEconomy((await mutateEconomy(name, () => {})).record)]
        return [name, publicEconomyFromEntry(entry)]
      }),
    ),
  )
}
