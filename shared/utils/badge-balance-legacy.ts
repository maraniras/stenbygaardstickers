// Frozen scoring from 2.10.1.3. Only for migration and offline comparison.
import type { Badge } from './badges'
export const LEGACY_TIER_POINTS: Record<string, number[]> = {
  'crossword-help': [1, 2, 3, 4, 5],
  'wordle-wins': [1, 2, 3, 4, 5],
  'wordle-streak': [1, 2, 3, 4, 5],
  'roulette-rounds': [1, 2, 3, 4, 5],
  'roulette-wins': [1, 2, 3, 4, 5],
  'advent-doors': [1, 1, 1, 1, 1],
  'slot-spins': [1, 2, 3, 4, 5],
  'slot-wins': [1, 2, 3, 4, 5],
  'slot-big-wins': [1, 2, 3, 4, 5],
  'jack-rounds': [1, 2, 3, 4, 5],
  'jack-wins': [1, 2, 3, 4, 5],
  'jack-naturals': [1, 2, 3, 4, 5],
  'jack-doubles': [1, 2, 3, 4, 5],
  'banana-baron': [0, 0, 0, 0, 0],
  'city-guide': [1, 2, 3, 4, 5],
  'city-gps': [1, 2, 3, 4, 5],
  'city-streak': [1, 2, 3, 4, 5],
  'wheel-spins': [1, 2, 3, 4, 5],
  'wheel-streak': [1, 2, 3, 4, 5],
  stickers: [1, 2, 4, 8, 16],
  cities: [2, 4, 8, 12, 16],
  countries: [3, 6, 12, 20],
  partner: [1, 2, 4, 8, 12],
  network: [1, 2, 4, 8],
  capitals: [2, 4, 8, 16],
  continents: [6, 12, 18, 24, 36],
  'continent-europa': [3, 6, 10, 16, 24],
  likes: [1, 2, 4, 8, 12],
}
export const LEGACY_SINGLE_POINTS: Record<string, number> = {
  'wordle-first': 4,
  'wordle-last': 1,
  'wordle-efficient': 3,
  'roulette-straight': 1,
  'roulette-zero': 2,
  'roulette-big-win': 3,
  'roulette-colour-five': 2,
  'roulette-colour-ten': 4,
  'crossword-1-winner': 1,
  'crossword-marvel-winner': 1,
  'parcel-empty': 1,
  'parcel-sixes': 1,
  'parcel-three': 1,
  'parcel-five': 4,
  'boxes-hattrick': 1,
  'boxes-elves': 1,
  'boxes-miv': 1,
  'boxes-golden': 1,
  'advent-giver': 1,
  'advent-receiver': 1,
  'advent-self': 1,
  'advent-elf': 1,
  'advent-santa': 1,
  'advent-physical': 1,
  'slot-jackpot': 5,
  'slot-streak': 2,
  'jack-split': 2,
  'jack-back-to-back': 4,
  'jack-five-card': 3,
  'jack-dealer-bust': 1,
  'wheel-jackpot': 2,
  'city-last': 1,
  'wheel-nits': 1,
  commenter: 1,
  tagged: 1,
  hit: 2,
  viral: 4,
  home: 1,
  team: 1,
  regular: 1,
  turbo: 1,
  director: 1,
  spring: 1,
  summer: 1,
  autumn: 1,
  winter: 1,
  roadtrip: 2,
  weekend: 2,
  denmark: 2,
  paaske: 2,
  halloween: 2,
  jul: 2,
  newyear: 2,
  birthday: 2,
  comeback: 2,
  gang: 2,
  filmstar: 2,
  live: 4,
  photographer: 2,
  author: 2,
  magnet: 2,
  'jubilee-10': 2,
  far: 4,
  border: 4,
  neighbour: 4,
  streak: 4,
  stardust: 4,
  fivestar: 4,
  peoples: 4,
  original: 4,
  'jubilee-25': 4,
  'jubilee-50': 4,
  'jubilee-75': 4,
  world: 8,
  equator: 8,
  arctic: 8,
  longhaul: 8,
  'jubilee-100': 8,
  nordic: 16,
}
export const LEGACY_CONTINENT_POINTS = [5, 8, 12, 16, 24]
export function legacyBadgePoints(b: Badge, level = b.level) {
  if (b.kind === 'tier')
    return (
      LEGACY_TIER_POINTS[b.id] ?? (b.id.startsWith('continent-') ? LEGACY_CONTINENT_POINTS : [])
    )
      .slice(0, level)
      .reduce((a, n) => a + n, 0)
  if (b.id === 'pioneer') return (b.count ?? 0) * 3
  if (b.kind === 'record') return b.earned && b.final && b.id.startsWith('year-') ? 10 : 0
  return b.earned ? (LEGACY_SINGLE_POINTS[b.id] ?? 0) : 0
}
export function legacyPointReward(b: Badge, level: number) {
  if (b.kind === 'tier')
    return (
      (LEGACY_TIER_POINTS[b.id] ?? (b.id.startsWith('continent-') ? LEGACY_CONTINENT_POINTS : []))[
        level - 1
      ] ?? 0
    )
  return LEGACY_SINGLE_POINTS[b.id] ?? 0
}
