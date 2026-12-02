import type {
  AdventPhysicalWinner,
  AdventAdminUser,
  AdventAdminCalendar,
} from '../../shared/types/advent'
import type { EconomyRecord } from '../../shared/types/economy'
import { buildAdventPlan, type AdventDraw } from './advent-draw'
import { ADVENT_YEAR } from '../data/advent'
import { adventPrizeAmount } from '../../shared/utils/advent-rewards'

export function adventAdminUsers(
  draw: AdventDraw | undefined,
  wallets: Record<string, EconomyRecord>,
  users: { name: string; deactivatedAt?: string }[],
): AdventAdminUser[] {
  const people = new Map<string, { name: string; deactivatedAt?: string }>()
  for (const name of [...Object.keys(wallets), ...(draw?.participants ?? [])])
    people.set(nameKey(name), { name })
  for (const user of users) people.set(nameKey(user.name), user)
  const accounts = new Map(Object.entries(wallets).map(([name, wallet]) => [nameKey(name), wallet]))
  return [...people.values()]
    .map((user) => ({
      name: user.name,
      deactivated: !!user.deactivatedAt,
      opened: Object.keys(
        accounts.get(nameKey(user.name))?.advent?.[String(draw?.year ?? ADVENT_YEAR)] ?? {},
      ).length,
    }))
    .sort(
      (a, b) => Number(a.deactivated) - Number(b.deactivated) || a.name.localeCompare(b.name, 'da'),
    )
}

/** Read-only projection. Never creates a draw, stores a plan or claims a reward. */
export function adventAdminCalendar(
  name: string,
  draw: AdventDraw | undefined,
  wallet?: EconomyRecord | null,
): AdventAdminCalendar {
  const year = draw?.year ?? ADVENT_YEAR
  const plan =
    draw?.plans[nameKey(name)] ??
    wallet?.adventPlans?.[String(year)] ??
    (draw ? buildAdventPlan(name, draw) : [])
  const days = Array.from({ length: 24 }, (_, i) => {
    const day = i + 1
    const opening = wallet?.advent?.[String(year)]?.[String(day)] ?? null
    const config = plan.find((entry) => entry.day === day)
    return {
      day,
      prize: opening?.prize ?? config?.prize ?? null,
      extras: opening ? (opening.extras ?? []) : (config?.extras ?? []),
      opening,
    }
  })
  const received = days.reduce((sum, day) => sum + (day.opening?.amount ?? 0), 0)
  const remaining = days.reduce(
    (sum, day) =>
      sum +
      (day.opening
        ? 0
        : (day.prize ? adventPrizeAmount(day.prize) : 0) +
          day.extras.reduce((amount, prize) => amount + adventPrizeAmount(prize), 0)),
    0,
  )
  return {
    name,
    year,
    days,
    bananas: { total: received + remaining, received, remaining },
  }
}

/** Admin-only summary; reading it never creates a draw or opens a door. */
export function adventPhysicalWinners(
  draw: AdventDraw | undefined,
  wallets: Record<string, EconomyRecord>,
): AdventPhysicalWinner[] {
  if (!draw) return []
  const owners = new Map(Object.entries(wallets).map(([name, wallet]) => [nameKey(name), wallet]))
  return draw.awards.flatMap((award, index) => {
    const prize = draw.catalog[award.reward]
    if (prize?.kind !== 'physical') return []
    const opening = owners.get(nameKey(award.winner))?.advent?.[String(draw.year)]?.[
      String(award.day)
    ]
    const found =
      opening &&
      [opening.prize, ...(opening.extras ?? [])].some(
        (item) => item.kind === 'physical' && item.reward === award.reward,
      )
    return [
      {
        id: `${draw.year}:${index}`,
        prize,
        winner: award.winner,
        day: award.day,
        openedAt: found ? opening.openedAt : null,
        deliveredAt: found ? (opening.deliveries?.[`${draw.year}:${index}`] ?? null) : null,
      },
    ]
  })
}

export function setAdventPrizeDelivery(
  wallet: EconomyRecord,
  draw: AdventDraw,
  id: string,
  delivered: boolean,
  now = new Date(),
) {
  const award = adventPhysicalWinners(draw, {}).find((entry) => entry.id === id)
  if (!award) throw createError({ statusCode: 404, statusMessage: 'Præmien findes ikke.' })
  const rows = adventPhysicalWinners(draw, { [award.winner]: wallet })
  const row = rows.find((entry) => entry.id === id)!
  if (!row.openedAt)
    throw createError({ statusCode: 409, statusMessage: 'Vinderen har ikke fundet præmien endnu.' })
  const opening = wallet.advent![String(draw.year)]![String(award.day)]!
  const deliveries = (opening.deliveries ??= {})
  if (delivered) deliveries[id] ??= now.toISOString()
  else delete deliveries[id]
  const sameDoor = rows.filter(
    (entry) => sameName(entry.winner, award.winner) && entry.day === award.day,
  )
  opening.fulfilment = sameDoor.every((entry) => deliveries[entry.id]) ? 'delivered' : 'pending'
}
