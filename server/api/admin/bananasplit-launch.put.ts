import { saveBananasplitLaunch } from '../../domains/casino/bananasplit-launch'
import { ensureBananasplitLaunchPush } from '../../domains/casino/bananasplit-launch-push'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const config = await saveBananasplitLaunch(await readBody(event))
  const pushStatus = await ensureBananasplitLaunchPush().catch(() => 'failed')
  return { ...config, pushStatus }
})
