export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const name = getQuery(event).name
  if (typeof name !== 'string' || !name.trim() || name.length > 100)
    throw createError({ statusCode: 400, statusMessage: 'Vælg en bruger.' })
  const [users, draw] = await Promise.all([listUsers(), readAdventDraw()])
  const owner =
    users.find((user) => nameKey(user.name) === nameKey(name))?.name ??
    draw?.participants.find((person) => nameKey(person) === nameKey(name))
  const wallet = await readEconomy(owner ?? name)
  if (!owner && !wallet)
    throw createError({ statusCode: 404, statusMessage: 'Brugeren findes ikke.' })
  return adventAdminCalendar(owner ?? name, draw, wallet)
})
