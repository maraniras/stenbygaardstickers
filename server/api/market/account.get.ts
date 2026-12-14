import { marketSnapshot } from '../../domains/market/market-engine'
import { syncMarketAchievements } from '../../domains/market/market-achievements'
import type { EconomyRecord } from '../../../shared/types/economy'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const me = await userForToken(readToken(event))
  if (!me) throw createError({ statusCode: 401, statusMessage: 'Log ind for at se din portefølje' })
  const slice = await readEconomySlice(me.user.name, ['market', 'marketProgress'])
  let account = slice?.market ?? {
    favorites: [],
    holdings: [],
    history: [],
  }
  if (!me.user.deactivatedAt && account.holdings.length) {
    const snapshot = await marketSnapshot()
    if (snapshot.tradingEnabled || snapshot.quoteAt) {
      const next = structuredClone(slice) as EconomyRecord
      syncMarketAchievements(next, new Date(snapshot.serverNow), snapshot.prices)
      if (JSON.stringify(next.marketProgress) !== JSON.stringify(slice?.marketProgress)) {
        const result = await mutateEconomy(
          me.user.name,
          (wallet) => syncMarketAchievements(wallet, new Date(snapshot.serverNow), snapshot.prices),
          { skipUnchanged: true },
        )
        account = result.record.market!
        await syncBadgesLater(event, [me.user.name])
      }
    }
  }
  return {
    ...account,
    ledger: undefined,
    chartTrades: (account.ledger ?? account.history).map(
      ({ id, companyId, side, price, quantity, at }) => ({
        id,
        companyId,
        side,
        price,
        quantity,
        at,
      }),
    ),
  }
})
