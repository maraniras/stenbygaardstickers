import type { EconomyRecord } from '../../../shared/types/economy'
import type { MarketProgress } from '../../../shared/types/market-achievements'
import { marketBalanceAfterBuy, marketBuyTotal, wholeShares } from '../../../shared/utils/market'
import { settleMarketPerformance } from '../../../shared/utils/market-performance'

function progress(record: EconomyRecord): MarketProgress {
  return (record.marketProgress ??= {
    version: 1,
    companies: [...new Set(record.market?.holdings.map((h) => h.companyId) ?? [])],
    // Holdings without a verified purchase date never receive invented holding time.
    lots: (record.market?.holdings ?? []).map((h) => ({
      ...h,
      id: `legacy:${h.companyId}`,
      boughtAt: null,
    })),
    stats: {
      buys: 0,
      sells: 0,
      companyCount: record.market?.holdings.length ?? 0,
      bestSaleReturn: 0,
      worstSaleReturn: 0,
      realizedProfit: 0,
      peakRealizedProfit: 0,
      holdingLevel: 0,
      paperHands: false,
      concentrated: false,
    },
  })
}

function monthsAfter(at: Date, months: number) {
  const target = new Date(at)
  target.setUTCDate(1)
  target.setUTCMonth(target.getUTCMonth() + months)
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(at.getUTCDate(), last))
  return target.getTime()
}

/** Quotes must be server-authoritative and cover every holding; demo prices are never passed here. */
export function syncMarketAchievements(
  record: EconomyRecord,
  now = new Date(),
  prices?: Record<string, number>,
) {
  if (!record.marketProgress && !record.market?.holdings.length) return
  const p = progress(record)
  for (const lot of p.lots) {
    if (lot.quantity <= 0 || !lot.boughtAt) continue
    const bought = new Date(lot.boughtAt)
    const thresholds = [
      bought.getTime() + 14 * 86400000,
      ...[1, 3, 6, 12].map((m) => monthsAfter(bought, m)),
    ]
    p.stats.holdingLevel = Math.max(
      p.stats.holdingLevel,
      thresholds.filter((at) => now.getTime() >= at).length,
    )
  }
  const holdings = record.market?.holdings ?? []
  if (!prices || holdings.length < 3 || holdings.reduce((sum, h) => sum + h.cost, 0) < 1000) return
  if (holdings.some((h) => !Number.isFinite(prices[h.companyId]) || prices[h.companyId]! <= 0))
    return
  const values = holdings.map((h) => h.quantity * prices[h.companyId]!)
  if (Math.max(...values) / values.reduce((a, b) => a + b, 0) >= 0.9 - 1e-12)
    p.stats.concentrated = true
}

export interface ConfirmedMarketTrade {
  id: string
  companyId: string
  side: 'buy' | 'sell'
  quantity: number
  price: number
}

/** Internal settlement hook, called inside mutateEconomy only after the price engine verifies a quote.
 * The public route verifies opening, current quote and expiry before invoking this hook.
 */
export function applyConfirmedMarketTrade(
  record: EconomyRecord,
  trade: ConfirmedMarketTrade,
  now = new Date(),
  prices?: Record<string, number>,
) {
  if (
    !/^[a-zA-Z0-9_-]{16,80}$/.test(trade.id) ||
    !trade.companyId ||
    !['buy', 'sell'].includes(trade.side) ||
    !wholeShares(trade.quantity) ||
    !Number.isFinite(trade.price) ||
    trade.price <= 0 ||
    !Number.isFinite(now.getTime())
  )
    throw new Error('Ugyldig bekræftet handel')
  const receipt = `market-trade:${trade.id}`
  if (record.claims[receipt]) return false
  // Validate and settle on a copy: a rejected trade cannot leave partial progress or debit.
  const next = structuredClone(record)
  const account = (next.market ??= { favorites: [], holdings: [], history: [] })
  const p = progress(next)
  syncMarketAchievements(next, now, prices)
  let holding = account.holdings.find((h) => h.companyId === trade.companyId)
  let fee = 0
  let basis = 0
  let total: number
  let rounding = 0
  if (trade.side === 'buy') {
    total = marketBuyTotal(trade.quantity, trade.price)
    if (next.balance < total) throw new Error('Ikke nok bananer')
    if (!holding) {
      holding = { companyId: trade.companyId, quantity: 0, cost: 0 }
      account.holdings.push(holding)
    }
    holding.quantity += trade.quantity
    holding.cost += total
    if (
      !Number.isSafeInteger(holding.quantity) ||
      !Number.isFinite(holding.cost) ||
      holding.cost > Number.MAX_SAFE_INTEGER
    )
      throw new Error('Handlen er for stor')
    p.lots.push({
      id: trade.id,
      companyId: trade.companyId,
      quantity: trade.quantity,
      cost: total,
      boughtAt: now.toISOString(),
    })
    p.companies = [...new Set([...p.companies, trade.companyId])]
    p.stats.companyCount = p.companies.length
    p.stats.buys++
    const balanceAfter = marketBalanceAfterBuy(next.balance, total)
    rounding = Math.max(0, next.balance - balanceAfter - total)
    next.balance = balanceAfter
  } else {
    if (!holding || holding.quantity < trade.quantity) throw new Error('Ikke nok aktier')
    let remaining = trade.quantity
    for (const lot of p.lots.filter((l) => l.companyId === trade.companyId)) {
      const sold = Math.min(remaining, lot.quantity)
      if (!sold) continue
      const cost = (lot.cost * sold) / lot.quantity
      basis += cost
      lot.quantity -= sold
      lot.cost -= cost
      remaining -= sold
      const age = lot.boughtAt ? now.getTime() - Date.parse(lot.boughtAt) : Infinity
      if (age >= 0 && age < 3600000) p.stats.paperHands = true
    }
    if (remaining || basis <= 0) throw new Error('Købsgrundlag mangler')
    const gross = trade.quantity * trade.price
    fee = Math.max(0, gross - basis) * 0.05
    total = Math.floor(gross - fee + 1e-9)
    if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(next.balance + total))
      throw new Error('Handlen er for stor')
    const profit = total - basis
    const percent = (profit / basis) * 100
    p.stats.sells++
    p.stats.bestSaleReturn = Math.max(p.stats.bestSaleReturn, percent)
    p.stats.worstSaleReturn = Math.min(p.stats.worstSaleReturn, percent)
    p.stats.realizedProfit += profit
    p.stats.peakRealizedProfit = Math.max(p.stats.peakRealizedProfit, p.stats.realizedProfit)
    holding.quantity -= trade.quantity
    holding.cost = Math.max(0, holding.cost - basis)
    account.holdings = account.holdings.filter((h) => h.quantity > 0)
    p.lots = p.lots.filter((l) => l.quantity > 0)
    next.balance += total
  }
  next.peakBalance = Math.max(next.peakBalance, next.balance)
  next.claims[receipt] = true
  next.history.unshift({
    id: receipt,
    amount: trade.side === 'buy' ? -(total + rounding) : total,
    label: `Aktier · ${trade.side === 'buy' ? 'køb' : 'salg'} · ${trade.companyId}`,
    at: now.toISOString(),
  })
  next.history = next.history.slice(0, 250)
  account.history.unshift({ ...trade, fee, total, rounding, at: now.toISOString() })
  account.history = account.history.slice(0, 250)
  const receiptDetails = { ...trade, fee, total, rounding, basis, at: now.toISOString() }
  if (prices)
    settleMarketPerformance(
      record.market ?? { favorites: [], holdings: [], history: [] },
      account,
      receiptDetails,
      prices,
    )
  ;(account.ledger ??= []).push(receiptDetails)
  syncMarketAchievements(next, now, prices)
  Object.assign(record, next)
  return true
}
