import { trackJob } from '../../domains/platform/jobs'
import { SEASONAL_PUSH_JOBS } from '../../data/seasonal-push'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  if (!seasonalPushAuthorized(getHeader(event, 'authorization')))
    throw createError({ statusCode: 401 })
  const body = await readBody(event)
  const known = SEASONAL_PUSH_JOBS.find((j) => j.id === body?.id)
  return trackJob(
    known ? `seasonal-${known.id}` : 'seasonal-callback',
    known?.title ?? 'Julebesked',
    () => deliverSeasonalPush(body),
  )
})
