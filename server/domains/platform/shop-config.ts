import type { ShopConfig, ShopTarget } from '../../../shared/types/shop'
import { defaultShopConfig, SHOP_ITEMS, SHOP_TIERS } from '../../../shared/utils/shop'
const KEY = 'shop:config:v1'
const CAS = `-- shop-config-cas
if (redis.call('GET',KEYS[1]) or '') ~= ARGV[1] then return 0 end
redis.call('SET',KEYS[1],ARGV[2]); return 1`
let tail = Promise.resolve()
async function raw() {
  if (redisEnabled) return String((await redis([['GET', KEY]]))[0] ?? '')
  const data = await useStorage('data').getItem<ShopConfig | string>(KEY)
  return data ? (typeof data === 'string' ? data : JSON.stringify(data)) : ''
}
export async function readShopConfig(): Promise<ShopConfig> {
  const value = await raw()
  return value ? JSON.parse(value) : defaultShopConfig()
}
const date = (v: unknown) =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}T.*Z$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString() === v
const id = (v: unknown) => typeof v === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(v)
export function cleanShopConfig(input: unknown, revision: number): ShopConfig {
  const b = input as ShopConfig
  if (
    !b ||
    !date(b.opensAt) ||
    Date.parse(b.opensAt) % 60000 !== 0 ||
    !Array.isArray(b.sales) ||
    !Array.isArray(b.offers) ||
    b.sales.length > 100 ||
    b.offers.length > 200
  )
    throw Error('Ugyldige shopindstillinger')
  const ids = new Set<string>()
  const sales = b.sales.map((s) => {
    if (
      !s ||
      !id(s.id) ||
      ids.has(s.id) ||
      typeof s.name !== 'string' ||
      !s.name.trim() ||
      s.name.length > 100 ||
      !date(s.startsAt) ||
      !date(s.endsAt) ||
      Date.parse(s.endsAt) <= Date.parse(s.startsAt) ||
      !['christmas', 'classic'].includes(s.banner)
    )
      throw Error('Kontrollér udsalgets navn, start og slut')
    ids.add(s.id)
    return { ...s, name: s.name.trim() }
  })
  ids.clear()
  const offers = b.offers.map((o) => {
    if (
      !o ||
      !id(o.id) ||
      ids.has(o.id) ||
      typeof o.name !== 'string' ||
      !o.name.trim() ||
      o.name.length > 100 ||
      !Number.isInteger(o.percent) ||
      o.percent < 1 ||
      o.percent > 99 ||
      !Array.isArray(o.targets) ||
      !o.targets.length ||
      o.targets.length > 200
    )
      throw Error('Tilbud kræver navn, 1–99 % rabat og mindst ét mål')
    ids.add(o.id)
    const sale = o.saleId === null ? null : sales.find((s) => s.id === o.saleId)
    if (o.saleId !== null && !sale) throw Error('Vælg et eksisterende udsalg')
    const period = sale ?? o
    if (
      !date(period.startsAt) ||
      !date(period.endsAt) ||
      Date.parse(period.endsAt) <= Date.parse(period.startsAt)
    )
      throw Error('Tilbuddet skal slutte efter det starter')
    const targets = o.targets.map((t): ShopTarget => {
      if (t?.kind === 'item' && SHOP_ITEMS.some((i) => i.key === t.key))
        return { kind: 'item', key: t.key }
      if (t && 'category' in t && (t.category === 'frames' || t.category === 'banners')) {
        if (t.kind === 'category') return { kind: 'category', category: t.category }
        if (
          t.kind === 'tier' &&
          Array.isArray(t.prices) &&
          t.prices.length &&
          t.prices.every((p) => (SHOP_TIERS[t.category] as readonly number[]).includes(p))
        )
          return { kind: 'tier', category: t.category, prices: [...new Set(t.prices)] }
      }
      throw Error('Ugyldig vare, kategori eller prisgruppe')
    })
    return {
      id: o.id,
      name: o.name.trim(),
      percent: o.percent,
      saleId: o.saleId,
      startsAt: period.startsAt,
      endsAt: period.endsAt,
      targets,
    }
  })
  return { revision, opensAt: new Date(b.opensAt).toISOString(), sales, offers }
}
export async function saveShopConfig(input: unknown) {
  const previous = tail
  let release = () => {}
  tail = new Promise<void>((r) => {
    release = r
  })
  await previous
  try {
    const before = await raw(),
      current: ShopConfig = before ? JSON.parse(before) : defaultShopConfig()
    if ((input as ShopConfig)?.revision !== current.revision)
      throw createError({
        statusCode: 409,
        statusMessage: 'Shoppen er ændret. Genindlæs og prøv igen.',
      })
    let next: ShopConfig
    try {
      next = cleanShopConfig(input, current.revision + 1)
    } catch (e) {
      throw createError({ statusCode: 400, statusMessage: (e as Error).message })
    }
    if (redisEnabled) {
      if ((await redisEval(CAS, [KEY], [before, JSON.stringify(next)])) !== 1)
        throw createError({ statusCode: 409, statusMessage: 'En anden admin har gemt. Genindlæs.' })
    } else await useStorage('data').setItem(KEY, next)
    return next
  } finally {
    release()
  }
}
