import { wholeShares } from '../../../shared/utils/market'
export default defineEventHandler(async (event) => {
  if (!(await userForToken(readToken(event))))
    throw createError({ statusCode: 401, statusMessage: 'Log ind for at handle' })
  const body = await readBody(event)
  if (!wholeShares(body?.quantity))
    throw createError({ statusCode: 400, statusMessage: 'Vælg et helt antal aktier' })
  throw createError({ statusCode: 409, statusMessage: 'Handel er ikke åbnet endnu' })
})
