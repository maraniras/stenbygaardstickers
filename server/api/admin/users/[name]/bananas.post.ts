import { validateBananaGrant, applyBananaGrant } from '../../../../domains/economy/admin-grants'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const grant = validateBananaGrant(await readBody(event))
  const found = await findUser(getRouterParam(event, 'name') ?? '')
  if (!found) throw createError({ statusCode: 404, statusMessage: 'Brugeren findes ikke' })
  const { record, result } = await mutateEconomy(
    found.user.name,
    (record) => applyBananaGrant(record, grant),
    { skipUnchanged: true },
  )
  return { balance: record.balance, applied: result }
})
