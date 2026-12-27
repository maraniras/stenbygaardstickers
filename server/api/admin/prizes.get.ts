import type { AdminPrize } from '../../../shared/types/prizes'
import { adventPrizeIcon } from '../../../shared/utils/advent-rewards'
import { crosswordPhysicalPrize } from '../../../shared/utils/crossword'
import { CROSSWORDS, CROSSWORD_IDS } from '../../../shared/utils/crosswords'
import { parcelRewardIcon } from '../../../shared/utils/parcel-rewards'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')

  const [draw, games, crosswords] = await Promise.all([
    readAdventDraw(),
    parcelBackup(),
    Promise.all(
      CROSSWORD_IDS.filter((id) => CROSSWORDS[id].physicalPrize).map((id) => readCrossword(id)),
    ),
  ])
  const parcels = Object.values(games)
  const names = new Set(adventPhysicalWinners(draw, {}).map((row) => nameKey(row.winner)))
  for (const game of parcels) {
    for (const row of parcelPhysicalWinners(game, {})) {
      if (row.winner) names.add(nameKey(row.winner))
    }
  }
  const records = await Promise.all(
    [...names].map(async (name) => {
      return [name, await readEconomySlice(name, ['advent', 'parcelRewards'])] as const
    }),
  )
  const wallets = Object.fromEntries(
    records.flatMap(([name, wallet]) => (wallet ? [[name, wallet] as const] : [])),
  )
  const prizes: AdminPrize[] = []
  if (draw) {
    for (const row of adventPhysicalWinners(draw, wallets)) {
      if (!row.openedAt) continue
      prizes.push({
        kind: 'advent',
        id: row.id,
        winner: row.winner,
        title: row.prize.title,
        image: adventPrizeIcon(row.prize),
        source: `Julekalender ${draw.year} · låge ${row.day}`,
        earnedAt: row.openedAt,
        deliveredAt: row.deliveredAt,
      })
    }
  }
  for (const game of parcels) {
    for (const row of parcelPhysicalWinners(game, wallets)) {
      if (!row.winner || !row.openedAt) continue
      prizes.push({
        kind: 'parcels',
        id: row.id,
        winner: row.winner,
        title: row.reward.title,
        image: parcelRewardIcon(row.reward),
        source: `Pakkeleg ${row.year}`,
        earnedAt: row.openedAt,
        deliveredAt: row.deliveredAt,
      })
    }
  }
  for (const state of crosswords) {
    const id = state.id || '1'
    const prize = crosswordPhysicalPrize(id)
    if (!state.winner || !prize) continue
    prizes.push({
      kind: 'crossword',
      id,
      winner: state.winner.name,
      title: prize.title,
      image: prize.image,
      source: CROSSWORDS[id].title,
      earnedAt: state.winner.at,
      deliveredAt: state.prizeDeliveredAt ?? null,
    })
  }
  return {
    prizes: prizes.sort(
      (a, b) =>
        b.earnedAt.localeCompare(a.earnedAt) ||
        a.winner.localeCompare(b.winner, 'da') ||
        a.id.localeCompare(b.id),
    ),
  }
})
