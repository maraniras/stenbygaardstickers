import type { MarketPoint } from '../types/market'

export const MARKET_MINUTE = 60_000
export const MARKET_DAY = 86_400_000
export const MARKET_HISTORY_LEVELS = [
  { id: 'minute', step: 1, days: 7 },
  { id: 'quarter', step: 15, days: 30 },
  { id: 'hour', step: 60, days: 365 },
] as const
export type MarketHistoryLevel = (typeof MARKET_HISTORY_LEVELS)[number]
export interface MarketPriceTick {
  at: number
  prices: Record<string, number>
}
export interface MarketHistoryRef {
  level: MarketHistoryLevel
  day: number
  key: string
  expiresAt: number
}
export interface MarketHistoryBlock {
  version: 1
  day: number
  step: number
  /** Company id -> [minute offset within UTC day, price]. Last real minute in each bucket wins. */
  companies: Record<string, [number, number][]>
}
export function marketHistoryRef(level: MarketHistoryLevel, at: number): MarketHistoryRef {
  const day = Math.floor(at / MARKET_DAY)
  return {
    level,
    day,
    key: `market:history:${level.id}:${day}`,
    expiresAt: (day + 1 + level.days) * MARKET_DAY,
  }
}
export function marketHistoryRefs(from: number, now: number) {
  const refs: MarketHistoryRef[] = []
  MARKET_HISTORY_LEVELS.forEach((level, i) => {
    const start = Math.max(from, now - level.days * MARKET_DAY)
    const end = now - (MARKET_HISTORY_LEVELS[i - 1]?.days ?? 0) * MARKET_DAY
    if (start >= end) return
    for (let at = Math.floor(start / MARKET_DAY) * MARKET_DAY; at <= end; at += MARKET_DAY)
      refs.push(marketHistoryRef(level, at))
  })
  return refs
}
export function marketHistoryLevel(at: number, now: number) {
  return MARKET_HISTORY_LEVELS.find((level) => at >= now - level.days * MARKET_DAY)
}
/** Preserve first and last plus local extrema, instead of hiding spikes in long charts. */
export function compactMarketChart(points: MarketPoint[], limit = 720): MarketPoint[] {
  if (points.length <= limit) return points
  const buckets = Math.floor((limit - 2) / 2)
  if (buckets < 1) throw Error('Grafgrænsen er for lille')
  const selected: MarketPoint[] = [points[0]!]
  for (let i = 0; i < buckets; i++) {
    const start = 1 + Math.floor((i * (points.length - 2)) / buckets)
    const end = 1 + Math.floor(((i + 1) * (points.length - 2)) / buckets)
    let low = points[start]!,
      high = low
    for (let j = start + 1; j < end; j++) {
      const p = points[j]!
      if (p.value < low.value) low = p
      if (p.value > high.value) high = p
    }
    if (low.at > high.at) [low, high] = [high, low]
    selected.push(low)
    if (high.at !== low.at) selected.push(high)
  }
  selected.push(points.at(-1)!)
  return selected
}
