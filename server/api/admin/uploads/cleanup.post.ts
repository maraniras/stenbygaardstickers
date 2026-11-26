import { cleanupUploads } from '../../../utils/upload-guard'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const body = await readBody(event)
  return cleanupUploads(event, body?.dryRun !== false)
})
