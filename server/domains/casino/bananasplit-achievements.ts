import type { EconomyRecord } from '../../../shared/types/economy'
import type { SplitStats } from '../../../shared/types/banansplit'
export function emptySplitStats(): SplitStats {
  return {
    rounds: 0,
    financialRounds: 0,
    profitableRounds: 0,
    totalStaked: 0,
    totalPaid: 0,
    net: 0,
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
  if (game.status !== 'finished') return
  if (!game.statsFinancialRecorded) {
    stats.financialRounds = (stats.financialRounds ?? 0) + 1
    stats.profitableRounds = (stats.profitableRounds ?? 0) + (game.payout > game.bet ? 1 : 0)
    stats.totalStaked = (stats.totalStaked ?? 0) + game.bet
    stats.totalPaid = (stats.totalPaid ?? 0) + game.payout
    stats.net = (stats.net ?? 0) + game.payout - game.bet
    game.statsFinancialRecorded = true
  }
  if (game.statsRecorded) return
  stats.rounds++
  if (maximums === 3) stats.perfectRounds++
  if (game.bowls.every((b) => b.status === 'lost' && b.level === 0)) stats.sourRounds++
  if (game.bowls.every((b) => b.status === 'cashed' && b.level === 1)) stats.carefulRounds++
  stats.biggestNet = Math.max(stats.biggestNet, game.payout - game.bet)
  game.statsRecorded = true
}
