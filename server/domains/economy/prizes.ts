import type { EconomyRecord } from '../../../shared/types/economy'
import type { PersonalPrize } from '../../../shared/types/prizes'
import type { CrosswordState } from '../../../shared/types/crossword'
import type { AdventDraw } from '../christmas/advent-draw'
import { adventPhysicalWinners } from '../christmas/advent-admin'
import { adventPrizeIcon } from '../../../shared/utils/advent-rewards'
import { isParcelPhysical, parcelRewardIcon } from '../../../shared/utils/parcel-rewards'
import { crosswordPhysicalPrize } from '../../../shared/utils/crossword'
import { CROSSWORDS } from '../../../shared/utils/crosswords'
export function personalPrizes(
  name: string,
  wallet: Pick<EconomyRecord, 'advent' | 'parcelRewards'> | undefined,
  draw: AdventDraw | undefined,
  crossword: CrosswordState | CrosswordState[],
): PersonalPrize[] {
  const prizes: PersonalPrize[] = []
  if (wallet) {
    for (const row of adventPhysicalWinners(draw, { [nameKey(name)]: wallet })) {
      if (!sameName(row.winner, name) || !row.openedAt) continue
      prizes.push({
        id: `calendar:${row.id}`,
        title: row.prize.title,
        image: adventPrizeIcon(row.prize),
        source: `Julekalender ${draw!.year} · låge ${row.day}`,
        earnedAt: row.openedAt,
        deliveredAt: row.deliveredAt,
        url: '/spil/julekalender',
      })
    }
    for (const row of Object.values(wallet.parcelRewards ?? {})) {
      if (!row.openedAt || !isParcelPhysical(row.reward)) continue
      prizes.push({
        id: `parcel:${row.year}:${row.parcelId}`,
        title: row.reward.title,
        image: parcelRewardIcon(row.reward),
        source: `Pakkeleg ${row.year}`,
        earnedAt: row.openedAt,
        deliveredAt: row.deliveredAt ?? null,
        url: '/spil/pakkeleg',
      })
    }
  }
  for (const state of Array.isArray(crossword) ? crossword : [crossword]) {
    const id = state.id || '1'
    const prize = crosswordPhysicalPrize(id)
    if (!prize || !state.winner || !sameName(state.winner.name, name)) continue
    prizes.push({
      id: 'crossword:' + id,
      title: prize.title,
      image: prize.image,
      source: CROSSWORDS[id].title,
      earnedAt: state.winner.at,
      deliveredAt: state.prizeDeliveredAt ?? null,
      url: id === '1' ? '/spil/krydsord' : '/spil/krydsord?id=' + id,
    })
  }
  return prizes.sort((a, b) => b.earnedAt.localeCompare(a.earnedAt) || a.id.localeCompare(b.id))
}
