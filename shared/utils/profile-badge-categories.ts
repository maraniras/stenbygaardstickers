import type { Badge } from './badges'
export const BADGE_CATEGORIES = [
  { id: 'all', label: 'Alle' },
  { id: 'stickers', label: 'Stickers' },
  { id: 'community', label: 'Fællesskab' },
  { id: 'daily', label: 'Daglige spil' },
  { id: 'casino', label: 'Casino' },
  { id: 'market', label: 'Bananbørsen' },
  { id: 'crosswords', label: 'På Tværs' },
  { id: 'christmas', label: 'Julespil' },
] as const
export type BadgeCategory = (typeof BADGE_CATEGORIES)[number]['id']
export function badgeCategory(id: string): BadgeCategory {
  if (id.startsWith('market-')) return 'market'
  if (['admin-gift', 'shop-first-purchase', 'profile-dresscode'].includes(id)) return 'community'
  if (/^(advent-|parcel-|boxes-)/.test(id)) return 'christmas'
  if (id.startsWith('crossword-')) return 'crosswords'
  if (/^(jack-|slot-|roulette-|bananasplit-)/.test(id)) return 'casino'
  if (/^(wordle-|wheel-|city-)/.test(id) || id === 'banana-baron') return 'daily'
  if (['commenter', 'tagged', 'likes', 'hit', 'viral'].includes(id)) return 'community'
  return 'stickers'
}
export function badgeProximity(badge: Badge) {
  const progress =
    badge.progress ?? (badge.next ? { value: badge.value, target: badge.next } : undefined)
  return progress && progress.target > 0
    ? Math.min(1, Math.max(0, progress.value / progress.target))
    : 0
}
export function filterProfileBadges(
  badges: Badge[],
  options: { earned: boolean; category: BadgeCategory; search: string; sort: string },
) {
  const search = options.search.trim().toLocaleLowerCase('da')
  const proximity = (b: Badge) => (b.earned && !b.next ? -1 : badgeProximity(b))
  return badges
    .filter(
      (b) =>
        b.earned === options.earned &&
        (options.category === 'all' || badgeCategory(b.id) === options.category) &&
        `${b.name} ${b.desc} ${b.nextName ?? ''}`.toLocaleLowerCase('da').includes(search),
    )
    .sort(
      (a, b) =>
        (options.sort === 'closest' ? proximity(b) - proximity(a) : 0) ||
        a.name.localeCompare(b.name, 'da'),
    )
}
export function badgeSeasonHint(id: string) {
  if (/^(advent-|parcel-|boxes-)/.test(id) || id === 'jul') return 'Tilgængelig til jul'
  return (
    {
      paaske: 'Tilgængelig i påsken',
      halloween: 'Tilgængelig til halloween',
      spring: 'Marts–maj',
      summer: 'Juni–august',
      autumn: 'September–november',
      winter: 'December–februar',
      newyear: '31. december og 1. januar',
    } as Record<string, string>
  )[id]
}
