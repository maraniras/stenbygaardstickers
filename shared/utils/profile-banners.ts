export const DOOMSDAY_PROFILE_BANNER = '/games/crossword/marvel/winner-banner.webp'
export const DOOMSDAY_BANNER_ID = 'doomsday-winner'
export interface ProfileBanner {
  id: string
  name: string
  image: string
  description?: string
}
export const SHOP_PROFILE_BANNERS: ProfileBanner[] = [
  {
    id: 'bananboersen',
    name: 'Bananbørsen',
    image: '/shop/banners/bananboersen-v1.webp',
    description: 'En gylden tyr, bananmønter og grønne kurslys på Bananbørsen.',
  },
  {
    id: 'dybhav',
    name: 'Dybhav',
    image: '/shop/banners/dybhav-v1.webp',
    description: 'Selvlysende havliv og en rokke i det mørkeblå dyb.',
  },
  {
    id: 'casino-aften',
    name: 'Casinoaften',
    image: '/shop/banners/casino-aften-v1.webp',
    description: 'Roulette, gyldne jetoner og dybgrøn casinostemning.',
  },
  {
    id: 'bananjack-bord',
    name: 'Bananjack',
    image: '/shop/banners/bananjack-bord-v1.webp',
    description: 'Et es, en konge og bananer på det grønne bord.',
  },
  {
    id: 'hvor-er-emil',
    name: 'Hvor er Emil?',
    image: '/shop/banners/hvor-er-emil-v1.webp',
    description: 'På jagt efter Emil med globus, kort og forstørrelsesglas.',
  },
  {
    id: 'sticker-samling',
    name: 'Stickerbande',
    image: '/shop/banners/sticker-samling-v1.webp',
    description: 'Emil-stickers med hvide kanter og en sticker, der er klar til at blive sat op.',
  },
  {
    id: 'bananparadis',
    name: 'Bananparadis',
    image: '/shop/banners/bananparadis-v1.webp',
    description: 'Gyldent aftenlys, bananer og frodige tropiske blade.',
  },
  {
    id: 'nordlys',
    name: 'Nordlys',
    image: '/shop/banners/nordlys-v1.webp',
    description: 'Turkis og violet nordlys over en stille bjergsø.',
  },
]
export const PROFILE_BANNERS = [
  ...SHOP_PROFILE_BANNERS,
  {
    id: 'crossword-4-winner',
    name: 'På Tværs #4 · Vinder',
    image: '/games/crossword-4/winner-banner.webp',
  },
  {
    id: 'crossword-3-winner',
    name: 'På Tværs #3 · Vinder',
    image: '/games/crossword-3/winner-banner.webp',
  },
  {
    id: 'crossword-christmas-winner',
    name: 'På Tværs: Jule Special · Vinder',
    image: '/games/crossword-christmas/winner-banner.webp',
  },
  {
    id: 'crossword-2-winner',
    name: 'På Tværs #2 · Vinder',
    image: '/games/crossword-2/winner-banner.webp',
  },
  {
    id: 'original-winner',
    name: 'På Tværs #1 · Vinder',
    image: '/games/crossword/original/winner-banner.webp',
  },
  {
    id: DOOMSDAY_BANNER_ID,
    name: 'Doomsday Special · Vinder',
    image: DOOMSDAY_PROFILE_BANNER,
  },
] as const

export function profileBanner(id: unknown) {
  return PROFILE_BANNERS.find((item) => item.id === id)
}
export function ownedProfileBanners(user: { ownedBanners?: string[]; banner?: string }) {
  return [...new Set([...(user.ownedBanners || []), ...(user.banner ? [user.banner] : [])])].filter(
    (id) => !!profileBanner(id),
  )
}
export function equippedProfileBanner(user: {
  ownedBanners?: string[]
  banner?: string
  bannerHidden?: boolean
}): string | undefined {
  if (user.bannerHidden) return undefined
  const owned = ownedProfileBanners(user)
  return user.banner && owned.includes(user.banner)
    ? user.banner
    : owned.length === 1
      ? owned[0]
      : undefined
}
export function profileBannerFor(user?: {
  ownedBanners?: string[]
  banner?: string
  bannerHidden?: boolean
}) {
  return profileBanner(user && equippedProfileBanner(user))?.image
}
export interface ProfileBannerInventory {
  owned: string[]
  equipped: string | null
}
