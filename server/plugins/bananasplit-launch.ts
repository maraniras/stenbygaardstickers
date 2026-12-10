import { checkBananasplitLaunchPush } from '../domains/casino/bananasplit-launch-push'
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('request', async () => {
    await checkBananasplitLaunchPush()
  })
})
