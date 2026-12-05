import { listScheduledPushes } from '../../domains/platform/scheduled-push'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const [jobs, users] = await Promise.all([listScheduledPushes(), listUsers()])
  return {
    jobs: jobs
      .map(({ lease: _lease, delivered: _delivered, ...j }) => j)
      .sort((a, b) => b.at.localeCompare(a.at)),
    users: users
      .filter((u) => !u.deactivatedAt)
      .map((u) => u.name)
      .sort((a, b) => a.localeCompare(b, 'da')),
  }
})
