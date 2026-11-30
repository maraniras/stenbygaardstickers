import { MARKET_MAX_COMPANIES } from '../../../shared/utils/market'
export default defineEventHandler(async (event) => {
  const me = await userForToken(readToken(event))
  if (!me) throw createError({ statusCode: 401, statusMessage: 'Log ind for at gemme favoritter' })
  const body = await readBody(event),
    config = await readMarketConfig()
  if (
    !Array.isArray(body?.ids) ||
    body.ids.length > MARKET_MAX_COMPANIES ||
    body.ids.some(
      (id: unknown) => typeof id !== 'string' || !config.companies.some((c) => c.id === id),
    )
  )
    throw createError({ statusCode: 400, statusMessage: 'Ugyldige favoritter' })
  const ids = [...new Set<string>(body.ids)]
  await mutateEconomy(me.user.name, (record) => {
    record.market ??= { favorites: [], holdings: [], history: [] }
    record.market.favorites = ids
  })
  return { favorites: ids }
})
