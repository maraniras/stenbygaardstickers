import type { Badge } from './badges'
import type { EconomyPublic } from '../types/economy'
import { NEW_BADGE_DEFINITIONS } from './new-badge-definitions'

export const NEW_BADGE_IDS = new Set<string>(NEW_BADGE_DEFINITIONS.map((b) => b.id))
export const NEW_BADGE_THRESHOLDS: Record<string, number[]> = {
  'shop-first-purchase': [1],
  'profile-dresscode': [1],
  'crossword-no-lifelines': [1],
  'admin-gift': [1],
  'crossword-completions': [3, 5, 10, 15, 25],
  'crossword-wins': [3, 4, 5, 6, 7],
  'market-buy': [1],
  'market-sell': [1],
  'market-profit': [5],
  'market-loss': [5],
  'market-profit-tiers': [50, 100, 250, 500, 1000],
  'market-big-loss': [50],
  'market-paper-hands': [1],
  'market-concentration': [1],
  'market-companies': [3, 5, 10, 15, 20],
  'market-holding': [1, 2, 3, 4, 5],
  'market-magnate': [500, 1000, 5000, 10000, 25000],
}
const EMOJI: Record<string, string> = {
  'shop-first-purchase': '🛍️',
  'profile-dresscode': '👔',
  'crossword-no-lifelines': '🧠',
  'admin-gift': '😎',
  'crossword-completions': '📖',
  'crossword-wins': '🏆',
  'market-buy': '🛒',
  'market-sell': '🤝',
  'market-profit': '📈',
  'market-loss': '📉',
  'market-profit-tiers': '🚀',
  'market-big-loss': '🍌',
  'market-paper-hands': '📄',
  'market-concentration': '🥚',
  'market-companies': '🏢',
  'market-holding': '💎',
  'market-magnate': '🎩',
}
export function newBadges(wallet?: EconomyPublic): Badge[] {
  const stats = wallet?.marketAchievements
  const values: Record<string, number> = {
    'shop-first-purchase': Number(!!wallet?.shopPurchased),
    'profile-dresscode': Number(!!wallet?.profileDressed),
    'crossword-no-lifelines': Number(!!wallet?.crosswordUnaided),
    'admin-gift': Number(!!wallet?.adminGiftReceived),
    'crossword-completions': wallet?.crosswordCompletedCount ?? 0,
    'crossword-wins': Object.keys(wallet?.crosswordWins ?? {}).length,
    'market-buy': stats?.buys ?? 0,
    'market-sell': stats?.sells ?? 0,
    'market-profit': stats?.bestSaleReturn ?? 0,
    'market-loss': -(stats?.worstSaleReturn ?? 0),
    'market-profit-tiers': stats?.bestSaleReturn ?? 0,
    'market-big-loss': -(stats?.worstSaleReturn ?? 0),
    'market-paper-hands': Number(!!stats?.paperHands),
    'market-concentration': Number(!!stats?.concentrated),
    'market-companies': stats?.companyCount ?? 0,
    'market-holding': stats?.holdingLevel ?? 0,
    'market-magnate': stats?.peakRealizedProfit ?? 0,
  }
  return NEW_BADGE_DEFINITIONS.map((definition) => {
    const thresholds = NEW_BADGE_THRESHOLDS[definition.id]!
    const value = values[definition.id] ?? 0
    const level = thresholds.filter((at) => value >= at - 1e-9).length
    const single = thresholds.length === 1
    return {
      id: definition.id,
      emoji: EMOJI[definition.id]!,
      name: definition.names[Math.max(0, level - 1)]!,
      desc: definition.requirements[0],
      about:
        definition.id === 'market-holding'
          ? 'Ejertidsniveauer: 2 uger, 1, 3 og 6 kalendermåneder samt 1 år'
          : definition.requirements[Math.max(0, level - 1)],
      kind: single ? 'single' : 'tier',
      earned: level > 0,
      level,
      levels: thresholds.length,
      value,
      next: thresholds[level],
      nextName: definition.names[level],
      points: 0,
      worth: 0,
      ...(single
        ? { progress: { value: Math.min(value, thresholds[0]!), target: thresholds[0]! } }
        : {
            steps: thresholds.map((at, i) => ({
              at,
              name: definition.names[i]!,
              label: definition.requirements[i]!,
              reachedAt: wallet?.milestones[`${definition.id}:${i + 1}`]?.slice(0, 10),
            })),
          }),
      earnedAt: wallet?.milestones[single ? definition.id : `${definition.id}:${level}`]?.slice(
        0,
        10,
      ),
    }
  })
}
