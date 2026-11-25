import type { MarketCompany, MarketSeries } from '../../shared/types/market'
export const previewCompanies: MarketCompany[] = Array.from({ length: 20 }, (_, i) => ({
  id: `preview-${i + 1}`,
  name: i === 11 ? 'Minimal Indsats & Vækst A/S' : `Firma ${String(i + 1).padStart(2, '0')}`,
  ticker: i === 11 ? 'MIV' : `AKT${String(i + 1).padStart(2, '0')}`,
  logo: null,
  initialPrice: [1, 2, 3, 4, 5, 7, 10, 13, 16, 20, 25, 30, 38, 45, 52, 60, 70, 80, 90, 100][i]!,
  risk: (['low', 'medium', 'high'] as const)[i % 3]!,
}))
/** Presentation fixtures only. Never used by the server or the selected algorithm. */
export function marketPreviewSeries(companies: MarketCompany[], now: number): MarketSeries[] {
  const end = Math.floor(now / 600000) * 600000
  return companies.map((c, i) => ({
    id: c.id,
    name: c.ticker,
    points: Array.from({ length: 1009 }, (_, n) => ({
      at: end - (1008 - n) * 600000,
      value:
        c.initialPrice *
        Math.exp(
          ((i % 2 ? -0.09 : 0.14) * n) / 1008 +
            0.06 * Math.sin(n / 65 + i) +
            0.025 * Math.cos(n / 17 + i * 2),
        ),
    })),
  }))
}
export const marketNumber = (v: number, digits = 2) =>
  v.toLocaleString('da-DK', { maximumFractionDigits: digits })
export const marketPercent = (v: number) => (v > 0 ? '+' : '') + marketNumber(v) + ' %'
