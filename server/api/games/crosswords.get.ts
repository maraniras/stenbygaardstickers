export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const found = await userForToken(readToken(event))
  if (found?.user.deactivatedAt) requireActivePlayer(found.user)
  return readCrosswordMenu(found?.user.name)
})
