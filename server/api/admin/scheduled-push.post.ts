import { createScheduledPush } from '../../domains/platform/scheduled-push'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const {
    delivered: _delivered,
    lease: _lease,
    ...job
  } = await createScheduledPush(await readBody(event))
  return job
})
