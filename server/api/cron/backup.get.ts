// Kaldes dagligt af Vercel Cron (se vercel.json). Med CRON_SECRET sat sender Vercel
// den som Bearer-token; uden den tages højst én backup pr. 20 timer, så et
// tilfældigt kald ikke kan fylde lageret op.
import { cleanupUploads } from '../../utils/upload-guard'
import { trackJob } from '../../domains/platform/jobs'
import { maintainJournals, recoverBackgroundTasks } from '../../domains/platform/maintenance'
export default defineEventHandler(async (event) => {
  const secret = process.env.CRON_SECRET
  if (secret) {
    if (getHeader(event, 'authorization') !== `Bearer ${secret}`)
      throw createError({ statusCode: 401 })
  } else if (!import.meta.dev) {
    const latest = (await listBackups(event))[0]
    if (latest && Date.now() - Date.parse(latest.createdAt) < 20 * 60 * 60 * 1000) {
      return { skipped: true, latest: latest.name }
    }
  }
  // Settle date-dependent awards daily, rather than on every public read.
  const backup = await trackJob('backup', 'Daglig backup', async () => {
    await syncBadges()
    return storeBackup(event)
  })
  const cleanup = (async () => {
    await cleanupUploads(event, false)
    await maintainJournals(event)
    await recoverBackgroundTasks()
  })().catch(() => recordOperation('Upload', 'error', 'Den automatiske uploadoprydning fejlede'))
  if (event.waitUntil) event.waitUntil(cleanup)
  else await cleanup
  return backup
})
