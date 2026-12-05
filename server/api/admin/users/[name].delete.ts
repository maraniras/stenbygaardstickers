import { eraseUserStep } from '../../../domains/platform/user-erasure'
/** Explicit, resumable erasure after at least 30 days of deactivation. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const name = decodeURIComponent(getRouterParam(event, 'name') ?? '')
  const body = await readBody<{ confirmName?: unknown }>(event)
  if (typeof body?.confirmName !== 'string' || nameKey(body.confirmName.trim()) !== nameKey(name))
    throw createError({
      statusCode: 400,
      statusMessage: 'Skriv brugerens navn for at bekræfte sletningen.',
    })
  return eraseUserStep(name, event)
})
