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
