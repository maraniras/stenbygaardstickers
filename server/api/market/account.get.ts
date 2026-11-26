export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const me = await userForToken(readToken(event))
  if (!me) throw createError({ statusCode: 401, statusMessage: 'Log ind for at se din portefølje' })
  return (
    (await readEconomySlice(me.user.name, ['market']))?.market ?? {
      favorites: [],
      holdings: [],
      history: [],
    }
  )
})
