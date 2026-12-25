import { readShopConfig } from '../platform/shop-config'
import {
  SHOP_ITEMS,
  shopConfigWithRecurringOffers,
  shopItemPrice,
  shopNextChange,
} from '../../../shared/utils/shop'
import type { ShopView, ShopPurchase } from '../../../shared/types/shop'
import type { UserRecord } from '../../utils/users'

export async function syncShopPurchases(name: string) {
  const record = await readEconomySlice(name, ['shopPurchases'])
  const pending = Object.values(record?.shopPurchases ?? {}).filter((p) => !p.granted)
  if (!pending.length) return
  const user = await updateUser(nameKey(name), (u) => {
    if (u.deactivatedAt)
      throw createError({ statusCode: 403, statusMessage: 'Brugeren er deaktiveret' })
    for (const p of pending) {
      if (!SHOP_ITEMS.some((i) => i.key === p.key)) continue
      if (p.category === 'frames')
        u.ownedFrames = [
          ...new Set([...(u.ownedFrames ?? []), ...(u.frame ? [u.frame] : []), p.itemId]),
        ]
      else
        u.ownedBanners = [
          ...new Set([...(u.ownedBanners ?? []), ...(u.banner ? [u.banner] : []), p.itemId]),
        ]
    }
  })
  if (!user)
    throw createError({
      statusCode: 503,
      statusMessage: 'Købet er gemt. Dine varer bliver tilføjet, når profilen er tilgængelig igen.',
    })
  await mutateEconomy(
    name,
    (r) => {
      for (const p of pending) if (r.shopPurchases?.[p.key]) r.shopPurchases[p.key]!.granted = true
    },
    { skipUnchanged: true },
  )
  return user
}
export async function shopView(user?: UserRecord, now = Date.now()): Promise<ShopView> {
  const config = shopConfigWithRecurringOffers(await readShopConfig(), now)
  const wallet = user ? await readEconomySlice(user.name, ['shopPurchases']) : null
  const owned = new Set([
    ...(user?.ownedFrames ?? []).map((id) => `frames:${id}`),
    ...(user?.ownedBanners ?? []).map((id) => `banners:${id}`),
    ...(user?.frame ? [`frames:${user.frame}`] : []),
    ...(user?.banner ? [`banners:${user.banner}`] : []),
    ...Object.keys(wallet?.shopPurchases ?? {}),
  ])
  const open = now >= Date.parse(config.opensAt)
  const daily = config.offers.find((offer) => offer.id === 'recurring-daily')
  const weekly = config.offers.find((offer) => offer.id === 'recurring-weekly')
  const items: ShopView['items'] = SHOP_ITEMS.map((item) => ({
    ...item,
    ...shopItemPrice(item, config, now),
    featuredOffer: daily?.targets.some(
      (target) => target.kind === 'item' && target.key === item.key,
    )
      ? 'daily'
      : weekly?.targets.some((target) => target.kind === 'item' && target.key === item.key)
        ? 'weekly'
        : undefined,
    owned: owned.has(item.key),
  }))
  const sales = open
    ? config.sales.filter(
        (s) =>
          Date.parse(s.startsAt) <= now &&
          now < Date.parse(s.endsAt) &&
          items.some((i) => i.saleIds.includes(s.id)),
      )
    : []
  return {
    opensAt: config.opensAt,
    open,
    serverNow: new Date(now).toISOString(),
    nextChangeAt: shopNextChange(config, now),
    items,
    sales,
  }
}
export async function buyShopItem(user: UserRecord, input: unknown, now = Date.now()) {
  const b = input as { key?: unknown; requestId?: unknown; price?: unknown }
  const item = SHOP_ITEMS.find((i) => i.key === b?.key)
  if (!item || typeof b.requestId !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(b.requestId))
    throw createError({ statusCode: 400, statusMessage: 'Vælg en gyldig vare' })
  if (user.deactivatedAt)
    throw createError({ statusCode: 403, statusMessage: 'Brugeren er deaktiveret' })
  const current = await readEconomySlice(user.name, ['shopPurchases'])
  const prior = current?.shopPurchases?.[item.key]
  if (prior) {
    await syncShopPurchases(user.name)
    return { purchase: prior, repeated: true }
  }
  const owns =
    item.category === 'frames'
      ? [...(user.ownedFrames ?? []), user.frame]
      : [...(user.ownedBanners ?? []), user.banner]
  if (owns.includes(item.id))
    throw createError({ statusCode: 409, statusMessage: 'Du ejer allerede denne vare' })
  const config = shopConfigWithRecurringOffers(await readShopConfig(), now)
  if (now < Date.parse(config.opensAt))
    throw createError({ statusCode: 409, statusMessage: 'Shoppen er ikke åbnet endnu' })
  const quote = shopItemPrice(item, config, now)
  if (b.price !== quote.price)
    throw createError({
      statusCode: 409,
      statusMessage: 'Prisen er ændret. Kontrollér den nye pris før du køber.',
    })
  const boundary = shopNextChange(config, now)
  const { result } = await mutateEconomy(
    user.name,
    (r) => {
      const purchases = (r.shopPurchases ??= {})
      const existing = purchases[item.key]
      if (existing) return { purchase: existing, repeated: true }
      if (Object.values(purchases).some((p) => p.requestId === b.requestId))
        throw createError({ statusCode: 409, statusMessage: 'Købsnummeret er allerede brugt' })
      if (r.balance < quote.price)
        throw createError({ statusCode: 400, statusMessage: 'Du har ikke nok bananer' })
      r.balance -= quote.price
      const purchase: ShopPurchase = {
        requestId: b.requestId as string,
        key: item.key,
        category: item.category,
        itemId: item.id,
        price: quote.price,
        at: new Date(now).toISOString(),
      }
      purchases[item.key] = purchase
      r.history.push({
        id: `shop:${item.key}`,
        amount: -quote.price,
        label: `Shop · ${item.name}`,
        at: purchase.at,
      })
      return { purchase, repeated: false }
    },
    boundary ? { before: Date.parse(boundary) } : {},
  )
  await syncShopPurchases(user.name)
  return result
}
