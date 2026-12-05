export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const id = crosswordRequestId(event)
  const { user } = await economyUser(event)
  if (getQuery(event).preview === '1')
    throw createError({
      statusCode: 403,
      statusMessage: 'Livlinjer kan ikke købes i forhåndsvisning.',
    })
  return buyCrosswordLifeline(await readCrossword(id), user.name, await readBody(event))
})
