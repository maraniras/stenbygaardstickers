export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const body = await readBody(event)
  if (!['pause', 'resume'].includes(body?.action)) throw createError({ statusCode: 400 })
  const current = await readMarketConfig()
  if (body.revision !== current.revision)
    throw createError({
      statusCode: 409,
      statusMessage: 'Indstillingerne er ændret. Genindlæs siden.',
    })
  return saveMarketConfig(current, body.action)
})
