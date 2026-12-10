import { requireBananasplitOpen } from '../../domains/casino/bananasplit-launch'
import { splitResponse } from '../../utils/banansplit'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  if (!useRuntimeConfig(event).public.banansplitEnabled)
    throw createError({ statusCode: 403, statusMessage: 'Bananasplit kommer snart.' })
  const { user } = await economyUser(event)
  await requireBananasplitOpen()
  return splitResponse(await syncEconomy(user.name))
})
