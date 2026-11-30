import { MARKET_MAX_COMPANIES } from '../../shared/utils/market'
import { marketHours } from '../../shared/utils/market-hours'
import type { MarketCompany, MarketHolding, MarketSeries } from '../../shared/types/market'

/** Fixed demo holdings, normalized to an index so the chart represents returns. */
export function marketPreviewPortfolioPerformance(
  holdings: MarketHolding[],
  series: MarketSeries[],
): MarketSeries[] {
  if (!holdings.length || !series[0]?.points.length) return []
  const values = series[0].points.map((p, i) => ({
    at: p.at,
    value: holdings.reduce(
      (sum, h) =>
        sum + h.quantity * (series.find((s) => s.id === h.companyId)?.points[i]?.value ?? 0),
      0,
    ),
  }))
  const base = values[0]?.value ?? 0
  return base > 0
    ? [
        {
          id: 'portfolio',
          name: 'Afkast',
          points: values.map((p) => ({ ...p, value: (p.value / base) * 100 })),
        },
      ]
    : []
}

/** Local demo investors; never stored in accounts or returned by the server. */
export function marketPreviewPortfolios(companies: MarketCompany[]) {
  return [
    { name: 'Mathias', count: 5, offset: 0 },
    { name: 'Anna', count: 3, offset: 5 },
    { name: 'Norsk', count: 7, offset: 8 },
    { name: 'Emil', count: 2, offset: 15 },
  ].map((investor) => ({
    name: investor.name,
    holdings: companies
      .slice(investor.offset, investor.offset + investor.count)
      .map((company, i): MarketHolding => ({
        companyId: company.id,
        quantity: (i + 1) * 5,
        cost: company.initialPrice * (i + 1) * 5,
      })),
  }))
}
export const previewCompanies: MarketCompany[] = Array.from(
  { length: MARKET_MAX_COMPANIES },
  (_, i) => ({
    id: `preview-${i + 1}`,
    name: i === 11 ? 'Minimal Indsats & Vækst A/S' : `Firma ${String(i + 1).padStart(2, '0')}`,
    ticker: i === 11 ? 'MIV' : `AKT${String(i + 1).padStart(2, '0')}`,
    logo: null,
    initialPrice: [
      1, 2, 3, 4, 5, 7, 10, 13, 16, 20, 25, 30, 38, 45, 52, 60, 70, 80, 90, 100, 18, 40, 65, 75,
    ][i]!,
    risk: (['low', 'medium', 'high'] as const)[i % 3]!,
  }),
)
/** Presentation fixtures only. Never used by the server or the selected algorithm. */
export function marketPreviewSeries(companies: MarketCompany[], now: number): MarketSeries[] {
  const end = Math.floor(now / 600000) * 600000
  const start = marketHours(end - 1008 * 600000).chartTime
  const span = marketHours(end).chartTime - start || 1
  const samples = Array.from({ length: 1009 }, (_, n) => {
    const at = end - (1008 - n) * 600000
    const hours = marketHours(at)
    return {
      at,
      phase: ((hours.chartTime - start) / span) * 1008,
      visible: hours.open || at === hours.closesAt,
    }
  }).filter((p) => p.visible)
  return companies.map((c, i) => ({
    id: c.id,
    name: c.ticker,
    points: samples.map(({ at, phase }) => ({
      at,
      value:
        c.initialPrice *
        Math.exp(
          ((i % 2 ? -0.09 : 0.14) * phase) / 1008 +
            0.06 * Math.sin(phase / 65 + i) +
            0.025 * Math.cos(phase / 17 + i * 2),
        ),
    })),
  }))
}
export const marketNumber = (v: number, digits = 2) =>
  v.toLocaleString('da-DK', { maximumFractionDigits: digits })
export const marketPercent = (v: number) => {
  const displayed = Math.abs(v) < 0.005 ? 0 : v
  return (displayed > 0 ? '+' : '') + marketNumber(displayed) + ' %'
}
