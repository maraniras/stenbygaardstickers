import { stealCrosswordLetter } from '../../../utils/crossword-steal'
import { crosswordDefinition } from '../../../../shared/utils/crosswords'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const id = crosswordRequestId(event)
  const { user } = await economyUser(event)
  if (getQuery(event).preview === '1')
    throw createError({
      statusCode: 403,
      statusMessage: 'Du kan ikke stjæle bogstaver i en forhåndsvisning.',
    })
  const body = await readBody<{ cell?: unknown; from?: unknown; request?: unknown }>(event)
  if (typeof body?.from !== 'string')
    throw createError({ statusCode: 400, statusMessage: 'Vælg en ven.' })
  const friend = (await listUsers()).find(
    (u) => !u.deactivatedAt && nameKey(u.name) === nameKey(body.from as string),
  )
  if (!friend)
    throw createError({
      statusCode: 404,
      statusMessage: 'Brugeren findes ikke eller er deaktiveret.',
    })
  const wallet = await readEconomy(user.name)
  if (typeof body.cell === 'string' && wallet?.crosswordLetterPurchases?.[id]?.includes(body.cell))
    throw createError({
      statusCode: 409,
      statusMessage: 'Du har allerede købt det rigtige bogstav til feltet.',
    })
  const { result } = await mutateCrossword(
    (state) => stealCrosswordLetter(state, user.name, friend.name, body.cell, body.request),
    id,
  )
  if (result.newly)
    await notifyUser(
      friend.name,
      {
        title: `🕵️ ${user.name} stjal et bogstav fra dig`,
        body: `${crosswordDefinition(id).title}: Dit bogstav står nu også hos ${user.name}. Du beholder selv bogstavet.`,
        url: `/spil/krydsord?id=${id}`,
        tag: `crossword-steal:${id}:${nameKey(user.name)}:${body.request}`,
      },
      'crossword',
    )
  const { newly: _newly, ...response } = result
  return response
})
