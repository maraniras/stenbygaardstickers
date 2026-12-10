import { requireBananasplitOpen } from '../../domains/casino/bananasplit-launch'
import type { SplitRequest } from '../../../shared/types/banansplit'
import { playSplit, splitResponse } from '../../utils/banansplit'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  if (!useRuntimeConfig(event).public.banansplitEnabled)
    throw createError({ statusCode: 403, statusMessage: 'Bananasplit kommer snart.' })
  const { user } = await economyUser(event)
  await requireBananasplitOpen()
  const body = await readBody<SplitRequest>(event)
  const context = await economyContext()
  const now = new Date()
  const { record } = await mutateEconomy(user.name, (record) => {
    settleEconomy(record, user.name, context)
    playSplit(record, body, now)
    settleEconomy(record, user.name, context)
  })
  await syncBadgesLater(event, [user.name])
  return splitResponse(record, now)
})
