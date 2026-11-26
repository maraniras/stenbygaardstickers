import { personalPrizes } from '../../domains/economy/prizes'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const found = await userForToken(readToken(event))
  if (!found)
    throw createError({ statusCode: 401, statusMessage: 'Log ind for at se dine præmier.' })
  const [wallet, draw, crossword] = await Promise.all([
    readEconomySlice(found.user.name, ['advent', 'parcelRewards']),
    readAdventDraw(),
    readCrossword('1'),
  ])
  return { prizes: personalPrizes(found.user.name, wallet, draw, crossword) }
})
