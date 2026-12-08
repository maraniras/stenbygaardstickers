import { CROSSWORDS, isCrosswordId } from '../../shared/utils/crosswords'
import { profileFrame } from '../../shared/utils/profile-frames'
import { profileBanner } from '../../shared/utils/profile-banners'
import { crosswordPhysicalPrize } from '../../shared/utils/crossword'
import { badgeIcon } from './badgeIcons'

export function crosswordCompletionRewards(id: string, won: boolean, amount?: number) {
  const puzzleId = isCrosswordId(id) ? id : '1'
  const definition = CROSSWORDS[puzzleId]
  const physicalPrize = crosswordPhysicalPrize(puzzleId)
  const bananas =
    amount !== undefined && Number.isFinite(amount) && amount >= 0
      ? amount
      : won
        ? definition.winnerPrize
        : definition.completionPrize
  const items: { kind: string; label: string; image: string; name: string }[] = []
  if (won) {
    if (definition.badge)
      items.push({
        kind: 'badge',
        label: 'Vinderbadge',
        name: 'Vinderbadge',
        image: badgeIcon(definition.badge),
      })
    const frame = profileFrame(definition.profileFrame)
    if (frame)
      items.push({ kind: 'frame', label: 'Profilramme', name: frame.name, image: frame.image })
    const banner = profileBanner(definition.profileBanner)
    if (banner)
      items.push({ kind: 'banner', label: 'Profilbanner', name: banner.name, image: banner.image })
    if (physicalPrize)
      items.push({
        kind: 'physical',
        label: physicalPrize.title,
        name: physicalPrize.title,
        image: physicalPrize.image,
      })
  }
  return { bananas, items }
}
