import { operationEvents } from '../../utils/operations'
import { CROSSWORDS, CROSSWORD_IDS } from '../../../shared/utils/crosswords'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const [events, backups, push, puzzles] = await Promise.allSettled([
    operationEvents(),
    listBackups(event),
    seasonalPushStatus(),
    Promise.all(
      CROSSWORD_IDS.map(async (id) => {
        const state = await readCrossword(id)
        return {
          title: CROSSWORDS[id].title,
          opensAt: state.opensAt,
          status: crosswordPushStatus(state),
        }
      }),
    ),
  ])
  return {
    at: new Date().toISOString(),
    events: events.status === 'fulfilled' ? events.value : [],
    errors: [events, backups, push, puzzles]
      .map((v, i) =>
        v.status === 'rejected'
          ? ['Driftslog', 'Backups', 'Julebeskeder', 'Krydsordsbeskeder'][i]
          : null,
      )
      .filter(Boolean),
    lastBackup: backups.status === 'fulfilled' ? (backups.value[0] ?? null) : null,
    seasonal: push.status === 'fulfilled' ? push.value : null,
    puzzles: puzzles.status === 'fulfilled' ? puzzles.value : [],
    services: { redis: redisEnabled, blob: blobEnabled, qstash: !!process.env.QSTASH_TOKEN },
  }
})
