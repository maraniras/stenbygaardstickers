import { deliverMarketPush, marketPushAuthorized } from '../../domains/market/market-push'
import { trackJob } from '../../domains/platform/jobs'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  if (!marketPushAuthorized(getHeader(event, 'authorization')))
    throw createError({ statusCode: 401 })
  const body = await readBody(event)
  return trackJob(`market-launch-${body?.kind ?? 'callback'}`, 'Bananbørsen · åbningsbesked', () =>
    deliverMarketPush(body),
  )
})
