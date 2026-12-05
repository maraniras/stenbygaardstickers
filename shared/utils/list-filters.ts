import type { MarketTrade } from '../types/market'
import type { ActivityItem } from '../types/activity'

/** Calendar dates must agree with the app even when the device uses another timezone. */
export function appDateKey(at: string | number) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Copenhagen',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(at))
}
export function filterTrades(
  history: MarketTrade[],
  filter: { company: string; side: string; from: string; to: string },
) {
  return history
    .filter((t) => {
      const date = appDateKey(t.at)
      return (
        (!filter.company || t.companyId === filter.company) &&
        (filter.side === 'all' || t.side === filter.side) &&
        (!filter.from || date >= filter.from) &&
        (!filter.to || date <= filter.to)
      )
    })
    .sort((a, b) => b.at.localeCompare(a.at))
}
export function activityGroups(
  items: ActivityItem[],
  filter: { unread: boolean; type: string },
  now: number,
) {
  const today = appDateKey(now)
  // Calendar subtraction, independent of DST day length.
  const d = new Date(`${today}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  const yesterday = appDateKey(d.toISOString())
  const groups = new Map<string, { key: string; label: string; items: ActivityItem[] }>()
  for (const item of [...items]
    .filter(
      (i) => (!filter.unread || !i.readAt) && (filter.type === 'all' || i.type === filter.type),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const key = appDateKey(item.createdAt)
    if (!groups.has(key))
      groups.set(key, {
        key,
        label:
          key === today
            ? 'I dag'
            : key === yesterday
              ? 'I går'
              : new Date(item.createdAt).toLocaleDateString('da-DK', {
                  timeZone: 'Europe/Copenhagen',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }),
        items: [],
      })
    groups.get(key)!.items.push(item)
  }
  return [...groups.values()]
}
