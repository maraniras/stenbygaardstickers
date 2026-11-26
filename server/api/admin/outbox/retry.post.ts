export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  let retried = 0
  for (const user of await listUsers()) {
    if (!Object.values(user.pendingNotifications ?? {}).some((j) => j.failed)) continue
    await updateUser(nameKey(user.name), (current) => {
      for (const job of Object.values(current.pendingNotifications ?? {}))
        if (job.failed) {
          delete job.failed
          delete job.lease
          job.attempts = 0
          job.nextAttemptAt = new Date().toISOString()
          retried++
        }
    })
  }
  return { retried }
})
