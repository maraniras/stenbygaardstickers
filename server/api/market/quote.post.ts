import { marketBalanceAfterBuy, wholeShares } from '../../../shared/utils/market'
import { marketSnapshot } from '../../domains/market/market-engine'
import { applyConfirmedMarketTrade } from '../../domains/market/market-achievements'
export default defineEventHandler(async (event) => {
  const { user } = await economyUser(event)
  const body = await readBody(event)
  if (
    !wholeShares(body?.quantity) ||
    !['buy', 'sell'].includes(body?.side) ||
    typeof body?.companyId !== 'string'
  )
    throw createError({ statusCode: 400, statusMessage: 'Vælg et helt antal aktier' })
  const snapshot = await marketSnapshot()
  if (!snapshot.tradingEnabled)
    throw createError({
      statusCode: 409,
      statusMessage: snapshot.pausedAt
        ? 'Bananbørsen er sat på pause.'
        : snapshot.quoteAt
          ? 'Bananbørsen er lukket. Du kan handle kl. 08–20.'
          : 'Handel er ikke åbnet endnu',
    })
  const price = snapshot.prices[body.companyId]
  if (
    snapshot.companies.some(
      (c) => c.id === body.companyId && c.opensAt && Date.parse(c.opensAt) > Date.now(),
    )
  )
    throw createError({ statusCode: 409, statusMessage: 'Firmaet er ikke åbnet for handel endnu.' })
  if (!price) throw createError({ statusCode: 400, statusMessage: 'Firmaet findes ikke' })
  const original = (await readEconomy(user.name)) ?? freshEconomy()
  const copy = structuredClone(original)
  copy.balance = 1000000000000
  try {
    applyConfirmedMarketTrade(
      copy,
      {
        id: 'preview-quote-only',
        companyId: body.companyId,
        side: body.side,
        quantity: body.quantity,
        price,
      },
      new Date(),
      snapshot.prices,
    )
  } catch (error) {
    throw createError({ statusCode: 400, statusMessage: (error as Error).message })
  }
  const receipt = copy.market!.ledger!.at(-1)!
  const canAfford = body.side === 'sell' || original.balance >= receipt.total
  return {
    quoteAt: snapshot.quoteAt,
    price,
    total: receipt.total,
    fee: receipt.fee,
    basis: receipt.basis,
    canAfford,
    balanceAfter:
      body.side === 'buy' && canAfford
        ? marketBalanceAfterBuy(original.balance, receipt.total)
        : null,
  }
})
