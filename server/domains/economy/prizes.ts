import type { EconomyRecord } from '../../../shared/types/economy'
import type { PersonalPrize } from '../../../shared/types/prizes'
import type { CrosswordState } from '../../../shared/types/crossword'
import type { AdventDraw } from '../christmas/advent-draw'
import { adventPhysicalWinners } from '../christmas/advent-admin'
import { adventPrizeIcon } from '../../../shared/utils/advent-rewards'
import { isParcelPhysical, parcelRewardIcon } from '../../../shared/utils/parcel-rewards'
import { CROSSWORD_PHYSICAL_PRIZE } from '../../../shared/utils/crossword'
export function personalPrizes(
  name: string,
  wallet: Pick<EconomyRecord, 'advent' | 'parcelRewards'> | undefined,
  draw: AdventDraw | undefined,
  crossword: CrosswordState,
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
  if (crossword.winner && sameName(crossword.winner.name, name))
    prizes.push({
      id: 'crossword:1',
      title: 'RTA-kop',
      image: CROSSWORD_PHYSICAL_PRIZE.image,
      source: 'På Tværs #1',
      earnedAt: crossword.winner.at,
      deliveredAt: crossword.prizeDeliveredAt ?? null,
      url: '/spil/krydsord',
    })
  return prizes.sort((a, b) => b.earnedAt.localeCompare(a.earnedAt) || a.id.localeCompare(b.id))
}
