import type { MarketCompany, MarketSeries } from '../types/market'

export const MARKET_INDICES = [
  { id: 'index:all', name: 'Bananbørsen samlet', risk: null },
  { id: 'index:low', name: 'Lav risiko', risk: 'low' },
  { id: 'index:medium', name: 'Mellem risiko', risk: 'medium' },
  { id: 'index:high', name: 'Høj risiko', risk: 'high' },
] as const

/** One equal starting investment per firm. Price levels never determine weights.
 * New listings change the divisor, not the index return at admission. */
export function marketIndexSeries(
  companies: MarketCompany[],
  history: MarketSeries[],
): MarketSeries[] {
  return MARKET_INDICES.map((index) => {
    const members = new Map(
      companies.filter((c) => !index.risk || c.risk === index.risk).map((c) => [c.id, c]),
    )
    const events = new Map<number, Map<string, number>>()
    for (const series of history) {
      const company = members.get(series.id)
      if (!company || !(company.initialPrice > 0)) continue
      for (const point of series.points) {
        if (
          !Number.isFinite(point.at) ||
          !Number.isFinite(point.value) ||
          point.value <= 0 ||
          (company.opensAt && point.at < Date.parse(company.opensAt))
        )
          continue
        const event = events.get(point.at) ?? new Map<string, number>()
        event.set(series.id, point.value / company.initialPrice)
        events.set(point.at, event)
      }
    }
    const prices = new Map<string, number>()
    const points: MarketSeries['points'] = []
    let divisor = 0
    for (const [at, updates] of [...events].sort(([a], [b]) => a - b)) {
      for (const [id, price] of updates) if (prices.has(id)) prices.set(id, price)
      const existing = [...prices.values()].reduce((sum, p) => sum + p, 0)
      const previousIndex = divisor > 0 ? existing / divisor : 100
      let joined = false
      for (const [id, price] of updates)
        if (!prices.has(id)) {
          prices.set(id, price)
          joined = true
        }
      const total = [...prices.values()].reduce((sum, p) => sum + p, 0)
      if (joined) divisor = total / previousIndex
      if (divisor > 0) points.push({ at, value: total / divisor })
    }
    return { id: index.id, name: index.name, points }
  })
}

/** Compare only overlapping dates, with the same timestamps and starting point.
 * Carry the last observed quote forward; never invent future or earlier returns. */
export function marketComparisonSeries(own: MarketSeries[], other?: MarketSeries): MarketSeries[] {
  const primary = own[0]
  if (!primary?.points.length || !other?.points.length) return own
  const from = Math.max(primary.points[0]!.at, other.points[0]!.at)
  const to = Math.min(primary.points.at(-1)!.at, other.points.at(-1)!.at)
  if (from >= to) return own
  const times = [
    ...new Set([
      from,
      to,
      ...[primary, other].flatMap((s) =>
        s.points.map((p) => p.at).filter((at) => at >= from && at <= to),
      ),
    ]),
  ].sort((a, b) => a - b)
  return [primary, other].map((s) => {
    let cursor = 0
    return {
      ...s,
      points: times.map((at) => {
        while (cursor + 1 < s.points.length && s.points[cursor + 1]!.at <= at) cursor++
        return { at, value: s.points[cursor]!.value }
      }),
    }
  })
}
