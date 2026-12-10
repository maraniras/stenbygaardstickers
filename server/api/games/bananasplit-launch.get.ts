import { readBananasplitLaunch } from '../../domains/casino/bananasplit-launch'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  return { ...(await readBananasplitLaunch()), serverTime: new Date().toISOString() }
})
