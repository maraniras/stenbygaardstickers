import { trackJob } from '../../domains/platform/jobs'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  if (!crosswordMorningAuthorized(getHeader(event, 'authorization')))
    throw createError({ statusCode: 401 })
  return trackJob('crossword-morning', 'På Tværs · morgenbesked', () => deliverCrosswordMorning())
})
