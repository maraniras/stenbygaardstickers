import type { MarketAccount, MarketSeries, MarketTradeReceipt } from '../types/market'
export function marketEquity(account: MarketAccount, prices: Record<string, number>) {
  return account.holdings.reduce((sum, h) => {
    const price = prices[h.companyId]
    if (!Number.isFinite(price) || price! <= 0) throw Error('En beholdning mangler en gyldig kurs')
    return sum + h.quantity * price!
  }, 0)
}
/** Absolute profit excludes deposits/withdrawals, but includes fees and wallet rounding. */
export function marketReturnAmounts(
  account: MarketAccount,
  history: MarketSeries[],
  prices: Record<string, number>,
  from: number,
  to: number,
) {
  const trades = (account.ledger ?? []).filter((t) => Date.parse(t.at) <= to)
  const flow = (t: MarketTradeReceipt) =>
    t.side === 'buy' ? t.total + (t.rounding ?? 0) : -t.total
  const totalAmount = marketEquity(account, prices) - trades.reduce((sum, t) => sum + flow(t), 0)
  const quantities: Record<string, number> = {}
  const startingPrices: Record<string, { at: number; value: number }> = {}
  for (const t of trades.filter((t) => Date.parse(t.at) <= from)) {
    quantities[t.companyId] =
      (quantities[t.companyId] ?? 0) + (t.side === 'buy' ? t.quantity : -t.quantity)
    const at = Date.parse(t.at)
    if (!startingPrices[t.companyId] || at >= startingPrices[t.companyId]!.at)
      startingPrices[t.companyId] = { at, value: t.price }
  }
  for (const s of history)
    for (const p of s.points)
      if (p.at <= from && (!startingPrices[s.id] || p.at >= startingPrices[s.id]!.at))
        startingPrices[s.id] = p
  const startingEquity = Object.entries(quantities).reduce(
    (sum, [id, quantity]) => sum + quantity * (startingPrices[id]?.value ?? 0),
    0,
  )
  const periodFlow = trades
    .filter((t) => Date.parse(t.at) > from)
    .reduce((sum, t) => sum + flow(t), 0)
  return { totalAmount, periodAmount: marketEquity(account, prices) - startingEquity - periodFlow }
}
/** Unit accounting: deposits/withdrawals do not count as investment returns. Fees/rounding do. */
export function settleMarketPerformance(
  before: MarketAccount,
  after: MarketAccount,
  trade: MarketTradeReceipt,
  prices: Record<string, number>,
) {
  const equity = marketEquity(before, prices)
  const previous = before.performance ?? { units: equity / 100, nav: 100 }
  let units = previous.units,
    nav = units > 0 ? equity / units : previous.nav
  const nextEquity = marketEquity(after, prices)
  if (trade.side === 'buy') {
    units += (trade.total + (trade.rounding ?? 0)) / nav
    nav = nextEquity / units
  } else {
    const loss = trade.quantity * trade.price - trade.total
    nav = units > 0 ? Math.max(1e-12, (equity - loss) / units) : nav
    units = nextEquity > 1e-9 && nav > 0 ? nextEquity / nav : 0
  }
  if (!Number.isFinite(units) || !Number.isFinite(nav) || nav <= 0)
    throw Error('Porteføljeafkastet kan ikke beregnes')
  after.performance = { units, nav }
  trade.units = units
  trade.nav = nav
}
export function marketPerformanceSeries(
  account: MarketAccount,
  series: MarketSeries[],
  from: number,
  to: number,
) {
  const events = new Map<number, { prices: Record<string, number>; trades: MarketTradeReceipt[] }>()
  for (const s of series)
    for (const p of s.points) {
      const e = events.get(p.at) ?? { prices: {}, trades: [] }
      e.prices[s.id] = p.value
      events.set(p.at, e)
    }
  for (const trade of account.ledger ?? []) {
    const at = Date.parse(trade.at)
    const e = events.get(at) ?? { prices: {}, trades: [] }
    e.trades.push(trade)
    events.set(at, e)
  }
  const quantities: Record<string, number> = {},
    prices: Record<string, number> = {}
  let units = 0,
    nav = 100
  const points: { at: number; value: number }[] = []
  for (const [at, e] of [...events].sort(([a], [b]) => a - b)) {
    if (at > to) break
    Object.assign(prices, e.prices)
    for (const t of e.trades) {
      quantities[t.companyId] =
        (quantities[t.companyId] ?? 0) + (t.side === 'buy' ? t.quantity : -t.quantity)
      prices[t.companyId] = t.price
      units = t.units ?? units
      nav = t.nav ?? nav
    }
    if (
      !e.trades.length &&
      units > 0 &&
      Object.entries(quantities).every(([id, q]) => q === 0 || prices[id] !== undefined)
    )
      nav =
        Object.entries(quantities).reduce((sum, [id, q]) => sum + q * (prices[id] ?? 0), 0) / units
    if (at >= from && Number.isFinite(nav) && nav > 0) points.push({ at, value: nav })
  }
  return { id: 'portfolio', name: 'Dit afkast', points }
}
