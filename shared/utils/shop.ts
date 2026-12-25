import { gameDay, nextGameReset } from './game-day'
import { SHOP_PROFILE_FRAMES } from './profile-frames'
import { SHOP_PROFILE_BANNERS } from './profile-banners'
import type { ShopConfig, ShopItem, ShopOffer, ShopTarget, ShopListing } from '../types/shop'

export const SHOP_TIERS = { frames: [1000, 1500, 2000], banners: [750, 1000, 1250] } as const
export const SHOP_ITEMS: ShopItem[] = [
  ...SHOP_PROFILE_FRAMES.map((f) => ({
    ...f,
    key: `frames:${f.id}`,
    category: 'frames' as const,
    basePrice: ['boersbaron', 'bananjack'].includes(f.id)
      ? 2000
      : ['casino-royal', 'kursstorm'].includes(f.id)
        ? 1500
        : 1000,
  })),
  ...SHOP_PROFILE_BANNERS.map((b) => ({
    ...b,
    key: `banners:${b.id}`,
    category: 'banners' as const,
    basePrice: ['bananboersen', 'hvor-er-emil'].includes(b.id)
      ? 1250
      : ['sticker-samling', 'bananjack-bord'].includes(b.id)
        ? 1000
        : 750,
  })),
]
export function defaultShopConfig(): ShopConfig {
  return {
    revision: 0,
    opensAt: '2026-12-20T03:00:00.000Z',
    sales: [
      {
        id: 'opening-2026',
        name: 'Åbningsudsalg',
        startsAt: '2026-12-20T03:00:00.000Z',
        endsAt: '2026-12-31T23:00:00.000Z',
        banner: 'christmas',
      },
    ],
    offers: [
      {
        id: 'opening-all-2026',
        name: '15 % på alt',
        percent: 15,
        saleId: 'opening-2026',
        startsAt: '2026-12-20T03:00:00.000Z',
        endsAt: '2026-12-31T23:00:00.000Z',
        targets: [
          { kind: 'category', category: 'frames' },
          { kind: 'category', category: 'banners' },
        ],
      },
    ],
  }
}
/** Add the same rotating offers to display prices and purchase quotes. */
export function shopConfigWithRecurringOffers(config: ShopConfig, now: number): ShopConfig {
  if (
    now < Date.parse(config.opensAt) ||
    config.sales.some((sale) => Date.parse(sale.startsAt) <= now && now < Date.parse(sale.endsAt))
  )
    return config

  const clock = new Date(now)
  const day = Date.parse(gameDay(clock) + 'T12:00:00Z')
  const dayNumber = Math.floor((day - Date.UTC(1970, 0, 5, 12)) / 86400000)
  const weekNumber = Math.floor(dayNumber / 7)
  const weekday = ((dayNumber % 7) + 7) % 7
  const weekly =
    SHOP_ITEMS[((weekNumber % SHOP_ITEMS.length) + SHOP_ITEMS.length) % SHOP_ITEMS.length]!
  const dailyPool = SHOP_ITEMS.filter((item) => item.key !== weekly.key)
  const daily = dailyPool[((dayNumber % dailyPool.length) + dailyPool.length) % dailyPool.length]!
  const startsAt = clock.toISOString()
  const offer = (
    kind: 'daily' | 'weekly',
    item: ShopItem,
    percent: number,
    endsAt: string,
  ): ShopOffer => ({
    id: 'recurring-' + kind,
    name: kind === 'daily' ? 'Dagens tilbud' : 'Ugens tilbud',
    percent,
    saleId: null,
    startsAt,
    endsAt,
    targets: [{ kind: 'item', key: item.key }],
  })
  return {
    ...config,
    offers: [
      ...config.offers,
      offer('daily', daily, 5, nextGameReset(clock)),
      offer('weekly', weekly, 7.5, nextGameReset(new Date(day + (6 - weekday) * 86400000))),
    ],
  }
}

export function shopOfferPeriod(offer: ShopOffer, config: ShopConfig) {
  return offer.saleId ? config.sales.find((s) => s.id === offer.saleId) : offer
}
export function shopTargetMatches(target: ShopTarget, item: ShopItem) {
  return target.kind === 'item'
    ? target.key === item.key
    : target.category === item.category &&
        (target.kind === 'category' || target.prices.includes(item.basePrice))
}
export function shopItemPrice(item: ShopItem, config: ShopConfig, now = Date.now()) {
  const active = config.offers
    .flatMap((offer) => {
      const period = shopOfferPeriod(offer, config)
      return period &&
        Date.parse(period.startsAt) <= now &&
        now < Date.parse(period.endsAt) &&
        offer.targets.some((t) => shopTargetMatches(t, item))
        ? [{ offer, endsAt: period.endsAt }]
        : []
    })
    .sort(
      (a, b) =>
        b.offer.percent - a.offer.percent ||
        a.endsAt.localeCompare(b.endsAt) ||
        a.offer.id.localeCompare(b.offer.id),
    )
  const best = active[0]
  return {
    price: best ? Math.ceil((item.basePrice * (100 - best.offer.percent)) / 100) : item.basePrice,
    discount: best?.offer.percent ?? 0,
    offerEndsAt: best?.endsAt ?? null,
    saleIds: [...new Set(active.flatMap((a) => (a.offer.saleId ? [a.offer.saleId] : [])))],
  }
}
export function shopCountdown(endsAt: string, now = Date.now()) {
  const ms = Date.parse(endsAt) - now
  if (ms <= 0) return ''
  if (ms >= 48 * 3600000) return `${Math.ceil(ms / 86400000)} dage`
  if (ms >= 3600000) return `${Math.ceil(ms / 3600000)} timer`
  return `${Math.ceil(ms / 60000)} min.`
}
export function sortShopItems(items: ShopListing[]) {
  return [...items].sort(
    (a, b) => b.price - a.price || b.basePrice - a.basePrice || a.name.localeCompare(b.name, 'da'),
  )
}
export function shopNextChange(config: ShopConfig, now = Date.now()) {
  const dates = [
    config.opensAt,
    ...config.sales.flatMap((s) => [s.startsAt, s.endsAt]),
    ...config.offers.flatMap((o) => {
      const p = shopOfferPeriod(o, config)
      return p ? [p.startsAt, p.endsAt] : []
    }),
  ]
    .map(Date.parse)
    .filter((n) => n > now)
  return dates.length ? new Date(Math.min(...dates)).toISOString() : null
}
