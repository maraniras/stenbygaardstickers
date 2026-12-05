import {
  deliverScheduledPush,
  scheduledPushAuthorized,
} from '../../domains/platform/scheduled-push'
import { trackJob } from '../../domains/platform/jobs'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  if (!scheduledPushAuthorized(getHeader(event, 'authorization')))
    throw createError({ statusCode: 401 })
  const body = await readBody(event)
  return trackJob(`scheduled-push-${body?.id}`, 'Planlagt pushbesked', () =>
    deliverScheduledPush(body),
  )
})
