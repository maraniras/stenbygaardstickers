import { operationEvents } from '../../utils/operations'
import { CROSSWORDS, CROSSWORD_IDS } from '../../../shared/utils/crosswords'
import { jobHealth, evaluateJob } from '../../domains/platform/jobs'
import { pendingEconomyEffects } from '../../domains/economy/effects'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const [events, backups, push, puzzles, jobs, outbox] = await Promise.allSettled([
    operationEvents(),
    listBackups(event),
    seasonalPushStatus(),
    Promise.all(
      CROSSWORD_IDS.map(async (id) => {
        const state = await readCrossword(id)
        return {
          id,
          title: CROSSWORDS[id].title,
          opensAt: state.opensAt,
          status: crosswordPushStatus(state),
        }
      }),
    ),
    jobHealth(),
    (async () => {
      const users = await listUsers(),
        queued = users.flatMap((u) => Object.values(u.pendingNotifications ?? {}))
      return {
        pending: queued.filter((j) => !j.failed).length,
        failed: queued.filter((j) => j.failed).length,
        effects: Object.keys(await pendingEconomyEffects()).length,
      }
    })(),
  ])
  return {
    at: new Date().toISOString(),
    outbox: outbox.status === 'fulfilled' ? outbox.value : null,
    events: events.status === 'fulfilled' ? events.value : [],
    errors: [events, backups, push, puzzles, jobs, outbox]
      .map((v, i) =>
        v.status === 'rejected'
          ? [
              'Driftslog',
              'Backups',
              'Julebeskeder',
              'Krydsordsbeskeder',
              'Opgavekontrol',
              'Baggrundskø',
            ][i]
          : null,
      )
      .filter(Boolean),
    lastBackup: backups.status === 'fulfilled' ? (backups.value[0] ?? null) : null,
    seasonal: push.status === 'fulfilled' ? push.value : null,
    puzzles: puzzles.status === 'fulfilled' ? puzzles.value : [],
    jobs:
      jobs.status === 'fulfilled'
        ? jobs.value
            .filter((job) => {
              const match = /^crossword-(1|2|marvel)-(day-before|reminder|opened)$/.exec(job.id)
              if (!match || !job.expectedAt || puzzles.status !== 'fulfilled') return true
              const puzzle = puzzles.value.find((p) => p.id === match[1])
              const offset =
                match[2] === 'day-before' ? 24 * 3600000 : match[2] === 'reminder' ? 3600000 : 0
              return (
                !!puzzle?.opensAt &&
                Date.parse(puzzle.opensAt) - offset === Date.parse(job.expectedAt)
              )
            })
            .map((job) => ({ ...job, status: evaluateJob(job) }))
        : [],
    backupOverdue:
      process.env.VERCEL_ENV === 'production' &&
      backups.status === 'fulfilled' &&
      (!backups.value[0] || Date.now() - Date.parse(backups.value[0].createdAt) > 36 * 3600000),
    services: { redis: redisEnabled, blob: blobEnabled, qstash: !!process.env.QSTASH_TOKEN },
  }
})
