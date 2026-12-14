import type { MarketChartTrade, MarketSeries } from '../types/market'
import { marketPeriodPoints } from './market'
/** Exact execution prices, transformed using the same baseline as the visible company line. */
export function marketTradeMarkers(
  series: MarketSeries[],
  trades: MarketChartTrade[],
  range: string,
  mode: string,
  asOf = Date.now(),
) {
  if (series.length !== 1) return []
  const company = series[0]!,
    points = marketPeriodPoints(company.points, range),
    first = points[0],
    last = points.at(-1)
  if (!first || !last || first.value <= 0) return []
  return trades
    .filter((t) => t.companyId === company.id)
    .flatMap((t) => {
      const at = Date.parse(t.at)
      if (
        !Number.isFinite(at) ||
        at < first.at ||
        at > Math.max(last.at, asOf) ||
        !Number.isFinite(t.price) ||
        t.price <= 0
      )
        return []
      const value =
        mode === 'price'
          ? t.price
          : mode === 'percent'
            ? (t.price / first.value - 1) * 100
            : (t.price / first.value) * 100
      return [{ ...t, at, value }]
    })
}
