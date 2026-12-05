import { wholeShares } from '../../../shared/utils/market'
import { marketSnapshot } from '../../domains/market/market-engine'
import { applyConfirmedMarketTrade } from '../../domains/market/market-achievements'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const { user } = await economyUser(event)
  const body = await readBody(event)
  if (
    !body ||
    typeof body.id !== 'string' ||
    !/^[a-zA-Z0-9_-]{16,80}$/.test(body.id) ||
    typeof body.companyId !== 'string' ||
    !['buy', 'sell'].includes(body.side) ||
    !wholeShares(body.quantity)
  )
    throw createError({
      statusCode: 400,
      statusMessage: 'Vælg et firma, køb/salg og et helt antal aktier.',
    })
  const existing = (await readEconomySlice(user.name, ['market']))?.market?.ledger?.find(
    (t) => t.id === body.id,
  )
  if (existing) {
    if (
      existing.companyId !== body.companyId ||
      existing.side !== body.side ||
      existing.quantity !== body.quantity
    )
      throw createError({ statusCode: 409, statusMessage: 'Handelsnummeret er allerede brugt.' })
    return { trade: existing, repeated: true }
  }
  const quote = await marketSnapshot()
  if (!quote.tradingEnabled)
    throw createError({
      statusCode: 409,
      statusMessage: quote.pausedAt
        ? 'Bananbørsen er sat på pause.'
        : quote.quoteAt
          ? 'Bananbørsen er lukket. Du kan handle kl. 08–20.'
          : 'Handel er ikke åbnet endnu',
    })
  const price = quote.prices[body.companyId]
  if (
    quote.companies.some(
      (c) => c.id === body.companyId && c.opensAt && Date.parse(c.opensAt) > Date.now(),
    )
  )
    throw createError({ statusCode: 409, statusMessage: 'Firmaet er ikke åbnet for handel endnu.' })
  if (!price) throw createError({ statusCode: 400, statusMessage: 'Firmaet findes ikke' })
  if (body.quoteAt !== quote.quoteAt || body.price !== price)
    throw createError({
      statusCode: 409,
      statusMessage: 'Kursen er ændret. Kontrollér den nye handelsbekræftelse.',
    })
  const expires = Date.parse(quote.quoteAt!) + 60000
  const { record } = await mutateEconomy(
    user.name,
    (wallet) => {
      if (Date.now() >= expires)
        throw createError({ statusCode: 409, statusMessage: 'Kursen er udløbet. Prøv igen.' })
      const prior = wallet.market?.ledger?.find((t) => t.id === body.id)
      if (
        prior &&
        (prior.companyId !== body.companyId ||
          prior.side !== body.side ||
          prior.quantity !== body.quantity)
      )
        throw createError({ statusCode: 409, statusMessage: 'Handelsnummeret er allerede brugt.' })
      try {
        applyConfirmedMarketTrade(
          wallet,
          {
            id: body.id,
            companyId: body.companyId,
            side: body.side,
            quantity: body.quantity,
            price,
          },
          new Date(),
          quote.prices,
        )
      } catch (error) {
        throw createError({ statusCode: 400, statusMessage: (error as Error).message })
      }
    },
    { before: expires },
  )
  await syncBadgesLater(event, [user.name])
  return { trade: record.market!.ledger!.find((t) => t.id === body.id), repeated: false }
})
