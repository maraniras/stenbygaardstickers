import type { Badge } from './badges'
import type { EconomyPublic } from '../types/economy'
export const BANANASPLIT_BADGES = [
  {
    id: 'bananasplit-rounds',
    name: 'Der er altid plads til dessert',
    emoji: '🍨',
    field: 'rounds',
    thresholds: [1, 10, 50, 100, 250],
    points: [1, 2, 4, 7, 10],
    bananas: [10, 20, 40, 75, 150],
    about: 'Afslut runder i Bananasplit',
  },
  {
    id: 'bananasplit-cherry',
    name: 'Med kirsebær på toppen',
    emoji: '🍒',
    field: 'maximumBowls',
    thresholds: [1],
    points: [3],
    bananas: [50],
    about: 'Få fem gode toppings i samme skål',
  },
  {
    id: 'bananasplit-perfect',
    name: 'Den perfekte split',
    emoji: '👑',
    field: 'perfectRounds',
    thresholds: [1],
    points: [6],
    bananas: [250],
    about: 'Få alle tre skåle til maksimum i én runde',
  },
  {
    id: 'bananasplit-sour',
    name: 'Sur dessert',
    emoji: '🤢',
    field: 'sourRounds',
    thresholds: [1],
    points: [1],
    bananas: [25],
    about: 'Tab alle tre skåle på deres første topping i samme runde',
  },
  {
    id: 'bananasplit-careful',
    name: 'Jeg tager ingen chancer',
    emoji: '🛡️',
    field: 'carefulRounds',
    thresholds: [1],
    points: [1],
    bananas: [25],
    about: 'Indløs alle tre skåle efter præcis én god topping i samme runde',
  },
  {
    id: 'bananasplit-profit',
    name: 'Dessert på husets regning',
    emoji: '💰',
    field: 'biggestNet',
    thresholds: [250],
    points: [3],
    bananas: [75],
    about: 'Vind mindst 250 bananer netto i én runde, uden badgebonusser',
  },
] as const
export function bananasplitBadges(economy?: EconomyPublic): Badge[] {
  return BANANASPLIT_BADGES.map((def) => {
    const thresholds: readonly number[] = def.thresholds
    const value = economy?.bananasplit?.[def.field] ?? 0
    const level = thresholds.filter((n) => value >= n).length
    const single = thresholds.length === 1
    return {
      id: def.id,
      name: def.name,
      emoji: def.emoji,
      kind: single ? 'single' : 'tier',
      desc: single ? def.about : `${def.about}: ${thresholds[0]}`,
      about: def.about,
      earned: level > 0,
      level,
      levels: thresholds.length,
      value,
      next: thresholds[level],
      nextName: single || level === thresholds.length ? undefined : def.name,
      points: 0,
      worth: 0,
      progress: single
        ? { value: Math.min(value, thresholds[0]!), target: thresholds[0]! }
        : undefined,
      earnedAt: economy?.milestones[single ? def.id : `${def.id}:${level}`]?.slice(0, 10),
      steps: single
        ? undefined
        : thresholds.map((at, i) => ({
            at,
            name: def.name,
            label: `${at.toLocaleString('da-DK')} afsluttede runder`,
            reachedAt: economy?.milestones[`${def.id}:${i + 1}`]?.slice(0, 10),
          })),
    }
  })
}
