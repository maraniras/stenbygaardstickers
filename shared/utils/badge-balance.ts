import { BANANASPLIT_BADGES } from './bananasplit-badges'
import type { Badge } from './badges'
import { NEW_BADGE_DEFINITIONS } from './new-badge-definitions'
import { NEW_PARCEL_BADGES } from './parcel-badge-rules'
import {
  LEGACY_TIER_POINTS,
  LEGACY_CONTINENT_POINTS,
  LEGACY_SINGLE_POINTS,
  legacyBadgePoints,
} from './badge-balance-legacy'
const cumulative = (values: number[]) =>
  values.map((_, i) => values.slice(0, i + 1).reduce((a, n) => a + n, 0))
/** Total points at each level; never sum these again. */
export const BADGE_TIER_TOTALS: Record<string, number[]> = {
  ...Object.fromEntries(
    BANANASPLIT_BADGES.filter((b) => b.thresholds.length > 1).map((b) => [b.id, [...b.points]]),
  ),
  ...Object.fromEntries(
    NEW_BADGE_DEFINITIONS.filter((b) => b.names.length > 1).map((b) => [b.id, [...b.points]]),
  ),
  ...Object.fromEntries(
    Object.entries(LEGACY_TIER_POINTS).map(([id, pts]) => [id, cumulative(pts)]),
  ),
  ...{
    stickers: [1, 3, 7, 15, 30],
    cities: [2, 5, 10, 18, 30],
    countries: [3, 8, 16, 28],
    partner: [1, 3, 6, 12, 20],
    network: [1, 3, 6, 12],
    capitals: [2, 6, 12, 22],
    continents: [4, 10, 18, 28, 40],
    'continent-europa': [2, 5, 10, 18, 28],
    'continent-other': [3, 7, 13, 22, 35],
    likes: [1, 3, 6, 10, 15],
    'banana-baron': [0, 0, 0, 0, 0],
    'crossword-help': [1, 2, 3, 4, 5],
    'advent-doors': [1, 2, 3, 4, 5],
    'city-guide': [1, 3, 6, 10, 15],
    'city-gps': [2, 5, 9, 14, 20],
    'city-streak': [2, 5, 9, 14, 20],
    'wheel-spins': [1, 3, 6, 10, 15],
    'wheel-streak': [1, 3, 6, 10, 15],
    'wordle-wins': [1, 3, 6, 10, 15],
    'wordle-streak': [2, 5, 9, 14, 20],
    'roulette-rounds': [1, 2, 4, 7, 10],
    'roulette-wins': [1, 3, 6, 10, 15],
    'jack-rounds': [1, 2, 4, 7, 10],
    'jack-wins': [1, 3, 6, 10, 15],
    'jack-naturals': [1, 3, 6, 10, 15],
    'jack-doubles': [1, 3, 6, 10, 15],
    'slot-spins': [1, 2, 4, 7, 10],
    'slot-wins': [1, 3, 6, 10, 15],
    'slot-big-wins': [1, 3, 6, 10, 15],
  },
}
export const BADGE_SINGLE_POINTS: Record<string, number> = {
  ...Object.fromEntries(
    BANANASPLIT_BADGES.filter((b) => b.thresholds.length === 1).map((b) => [b.id, b.points[0]]),
  ),
  ...Object.fromEntries(NEW_PARCEL_BADGES.map((badge) => [badge.id, badge.points])),
  ...Object.fromEntries(
    NEW_BADGE_DEFINITIONS.filter((b) => b.names.length === 1).map((b) => [b.id, b.points[0]]),
  ),
  ...LEGACY_SINGLE_POINTS,
  ...{
    nordic: 10,
    arctic: 6,
    equator: 6,
    longhaul: 6,
    world: 6,
    'roulette-straight': 2,
    'roulette-colour-five': 3,
    'roulette-colour-ten': 6,
    'wheel-jackpot': 3,
    'crossword-1-winner': 4,
    'crossword-marvel-winner': 4,
  },
}
export const BADGE_BANANA_REWARDS: Record<string, number[]> = {
  ...Object.fromEntries(BANANASPLIT_BADGES.map((b) => [b.id, [...b.bananas]])),
  ...Object.fromEntries(NEW_PARCEL_BADGES.map((badge) => [badge.id, [badge.bananas]])),
  ...Object.fromEntries(NEW_BADGE_DEFINITIONS.map((b) => [b.id, [...b.bananas]])),
  stickers: [20, 40, 80, 150, 300],
  cities: [30, 60, 100, 175, 250],
  countries: [50, 100, 175, 300],
  partner: [20, 40, 75, 125, 200],
  network: [20, 40, 75, 125],
  capitals: [40, 75, 150, 250],
  continents: [75, 150, 250, 350, 500],
  'continent-europa': [40, 75, 125, 200, 300],
  'continent-other': [50, 100, 175, 250, 350],
  likes: [20, 30, 50, 75, 100],
  'banana-baron': [25, 50, 100, 150, 250],
  'crossword-help': [0, 0, 0, 0, 0],
  'advent-doors': [10, 20, 30, 40, 50],
  'city-guide': [15, 30, 60, 100, 200],
  'city-gps': [20, 40, 75, 125, 250],
  'city-streak': [15, 30, 60, 125, 250],
  'wheel-spins': [15, 30, 60, 100, 200],
  nordic: [200],
  arctic: [125],
  equator: [125],
  longhaul: [125],
  world: [125],
  'roulette-colour-five': [50],
  'roulette-colour-ten': [150],
  'crossword-1-winner': [0],
  'crossword-marvel-winner': [0],
}
export function badgePointTotals(id: string) {
  return (
    BADGE_TIER_TOTALS[id] ??
    (id.startsWith('continent-') ? BADGE_TIER_TOTALS['continent-other']! : [])
  )
}
export function legacyTierPointIncrements(id: string) {
  return LEGACY_TIER_POINTS[id] ?? (id.startsWith('continent-') ? LEGACY_CONTINENT_POINTS : [])
}
export function badgeTransitionBonus(badges: Badge[]) {
  return badges.reduce((n, b) => n + Math.max(0, legacyBadgePoints(b) - b.points), 0)
}
