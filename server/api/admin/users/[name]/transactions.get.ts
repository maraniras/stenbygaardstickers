import type { AdminTransactions } from '../../../../../shared/types/admin-transactions'
import { readJournalPage } from '../../../../domains/economy/journal'

export default defineEventHandler(async (event): Promise<AdminTransactions> => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const found = await findUser(getRouterParam(event, 'name') ?? '')
  if (!found) throw createError({ statusCode: 404, statusMessage: 'Brugeren findes ikke' })
  const query = getQuery(event),
    limit = Number(query.limit ?? 100)
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 250 ||
    typeof query.search === 'object' ||
    typeof query.cursor === 'object'
  )
    throw createError({ statusCode: 400, statusMessage: 'Ugyldig historikforespørgsel' })
  const wallet = await readEconomySlice(found.user.name, ['balance'])
  const page = await readJournalPage(found.user.name, {
    limit,
    cursor: typeof query.cursor === 'string' ? query.cursor : undefined,
    search: typeof query.search === 'string' ? query.search.slice(0, 160) : undefined,
  })
  return {
    name: found.user.name,
    balance: wallet?.balance ?? 0,
    total: page.total,
    nextCursor: page.nextCursor,
    history: page.history.map(({ id, amount, label, at }) => ({ id, amount, label, at })),
  }
})
