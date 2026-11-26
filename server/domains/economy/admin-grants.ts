import type { EconomyRecord } from '../../../shared/types/economy'
export function validateBananaGrant(input: unknown) {
  const body = input as { id?: unknown; amount?: unknown; reason?: unknown } | null
  if (
    !body ||
    typeof body.id !== 'string' ||
    !/^[a-zA-Z0-9_-]{16,80}$/.test(body.id) ||
    typeof body.amount !== 'number' ||
    !Number.isSafeInteger(body.amount) ||
    body.amount <= 0 ||
    typeof body.reason !== 'string' ||
    !body.reason.trim() ||
    body.reason.trim().length > 160
  )
    throw createError({
      statusCode: 400,
      statusMessage: 'Angiv et positivt helt antal bananer og en begrundelse på højst 160 tegn.',
    })
  return { id: `admin-grant:${body.id}`, amount: body.amount, reason: body.reason.trim() }
}
export function applyBananaGrant(
  record: EconomyRecord,
  grant: ReturnType<typeof validateBananaGrant>,
) {
  if (record.claims[grant.id]) return false
  if (!Number.isSafeInteger(record.balance + grant.amount))
    throw createError({ statusCode: 400, statusMessage: 'Beløbet er for stort.' })
  return creditBananas(record, grant.id, grant.amount, `Admin · ${grant.reason}`)
}
