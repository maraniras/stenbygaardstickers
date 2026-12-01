import type { MarketPoint } from '../types/market'
const HOUR = 3600000
const DAY = 24 * HOUR
const localDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Copenhagen',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const localHour = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Copenhagen',
  hour: '2-digit',
  hourCycle: 'h23',
})
const sessions = new Map<number, { opensAt: number; closesAt: number }>()
function session(day: number) {
  let value = sessions.get(day)
  if (!value) {
    // DST changes occur before 08:00; the offset at noon applies to both boundaries.
    const offset = (Number(localHour.format(day + 12 * HOUR)) - 12) * HOUR
    value = { opensAt: day + 8 * HOUR - offset, closesAt: day + 20 * HOUR - offset }
    if (sessions.size > 800) sessions.clear()
    sessions.set(day, value)
  }
  return value
}
export function marketHours(at = Date.now()) {
  const parts = localDate.formatToParts(at)
  const part = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  const day = Date.UTC(part('year'), part('month') - 1, part('day'))
  const today = session(day)
  return {
    ...today,
    open: at >= today.opensAt && at < today.closesAt,
    nextOpensAt: at < today.opensAt ? today.opensAt : session(day + DAY).opensAt,
    lastQuoteAt: at < today.opensAt ? session(day - DAY).closesAt : Math.min(at, today.closesAt),
    chartTime: (day / DAY) * 12 * HOUR + Math.max(0, Math.min(12 * HOUR, at - today.opensAt)),
  }
}
/** Collapse 20:00–08:00 on charts while retaining real timestamps for labels and receipts. */
export const marketChartTime = (at: number) => marketHours(at).chartTime

export function marketReopeningLabel(at = Date.now()) {
  const next = marketHours(at).nextOpensAt
  const day = localDate.format(at) === localDate.format(next) ? 'i dag' : 'i morgen'
  return `Åbner igen ${day} kl. 08.00 dansk tid.`
}

/** A launch date always means 08:00 in Denmark, independent of device timezone and DST. */
export function marketStartAt(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('Vælg en gyldig startdato')
  const day = Date.parse(date + 'T00:00:00Z')
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== date)
    throw Error('Vælg en gyldig startdato')
  return new Date(session(day).opensAt).toISOString()
}
export function marketStartDate(opensAt: string | null) {
  return opensAt ? localDate.format(Date.parse(opensAt)) : ''
}

/** Latest trading session, including yesterday until today's 08:00 opening. */
export function marketMovementSession(at = Date.now()) {
  const end = marketHours(at).lastQuoteAt
  return { from: marketHours(end).opensAt, to: end }
}

/** Opening gaps count towards the day: use the previous close when available. */
export function marketSessionMovement(points: MarketPoint[], at = Date.now()) {
  const { from, to } = marketMovementSession(at)
  const current = points.filter((p) => p.at >= from && p.at <= to)
  const first = points.findLast((p) => p.at < from) ?? current[0]
  const last = current.at(-1)
  return first && last && first.value > 0 ? (last.value / first.value - 1) * 100 : null
}
