import { readBananasplitLaunch } from '../../domains/casino/bananasplit-launch'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  return readBananasplitLaunch()
})
