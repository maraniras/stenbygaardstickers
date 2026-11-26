import { archiveJournal } from '../../../../domains/economy/journal'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const found = await findUser(getRouterParam(event, 'name') ?? '')
  if (!found) throw createError({ statusCode: 404, statusMessage: 'Brugeren findes ikke' })
  return archiveJournal(found.user.name, event)
})
