export default defineEventHandler(async (event) => {
  const { user } = await economyUser(event)
  const body = await readBody<{ day?: unknown; spin?: unknown }>(event)
  const day = gameDay()
  if (body?.day !== day)
    throw createError({
      statusCode: 409,
      statusMessage: 'Dagens spil er skiftet. Hent siden igen.',
    })
  const context = await economyContext()
  const spin = body?.spin ?? 0
  if (typeof spin !== 'number' || !Number.isInteger(spin) || spin < 0 || spin > 1)
    throw createError({ statusCode: 400, statusMessage: 'Ugyldigt spin.' })
  const jackpot = await dailyWheelJackpot(day)
  const { record } = await mutateEconomy(user.name, (r) => {
    settleEconomy(r, user.name, context)
    applyWheelSpin(r, day, user.name, context, new Date(), undefined, jackpot, spin)
  })
  await syncBadgesLater(event, [user.name])
  return dailyResponse(record, day)
})
