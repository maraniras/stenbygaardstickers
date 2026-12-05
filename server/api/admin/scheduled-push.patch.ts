import { changeScheduledPush } from '../../domains/platform/scheduled-push'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const body = await readBody(event)
  if (typeof body?.id !== 'string') throw createError({ statusCode: 400 })
  await changeScheduledPush(body.id, body.action)
  return { ok: true }
})
