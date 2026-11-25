export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const me = await userForToken(readToken(event))
  if (!me) throw createError({ statusCode: 401, statusMessage: 'Log ind for at se din portefølje' })
  return (await readEconomy(me.user.name))?.market ?? { favorites: [], holdings: [], history: [] }
})
