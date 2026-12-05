import { trackJob } from '../../domains/platform/jobs'
import { isCrosswordId } from '../../../shared/utils/crosswords'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  if (!crosswordPushAuthorized(getHeader(event, 'authorization')))
    throw createError({ statusCode: 401 })
  const body = await readBody(event)
  const key =
    body &&
    isCrosswordId(body.id ?? '1') &&
    ['day-before', 'reminder', 'opened'].includes(body.kind)
      ? `crossword-${body.id ?? '1'}-${body.kind}`
      : 'crossword-callback'
  return trackJob(key, 'Krydsordsbesked', () => deliverCrosswordPush(body))
})
