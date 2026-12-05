import { walletResponse } from '../../domains/economy/wallet-view'
export default defineEventHandler(async (event) => {
  const { user } = await economyUser(event)
  return walletResponse(
    await syncEconomy(user.name, undefined, { appOpenedAt: new Date(), profile: user }),
  )
})
