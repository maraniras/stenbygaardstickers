import type { EconomyRecord } from '../../../shared/types/economy'
import type { SplitStats } from '../../../shared/types/banansplit'
export function emptySplitStats(): SplitStats {
  return {
    rounds: 0,
    maximumBowls: 0,
    perfectRounds: 0,
    sourRounds: 0,
    carefulRounds: 0,
    biggestNet: 0,
  }
}
/** Durable aggregates and per-round receipts share the wager's atomic wallet commit. */
export function syncSplitAchievements(record: EconomyRecord) {
  const game = record.banansplit
  if (!game) return
  const stats = (record.bananasplitStats ??= emptySplitStats())
  const maximums = game.bowls.filter((b) => b.status === 'cashed' && b.level === 5).length
  stats.maximumBowls += Math.max(0, maximums - (game.statsMaximums ?? 0))
  game.statsMaximums = maximums
  if (game.status !== 'finished' || game.statsRecorded) return
  stats.rounds++
  if (maximums === 3) stats.perfectRounds++
  if (game.bowls.every((b) => b.status === 'lost' && b.level === 0)) stats.sourRounds++
  if (game.bowls.every((b) => b.status === 'cashed' && b.level === 1)) stats.carefulRounds++
  stats.biggestNet = Math.max(stats.biggestNet, game.payout - game.bet)
  game.statsRecorded = true
}
