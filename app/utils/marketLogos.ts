/** Built-in artwork; uploaded company logos always take precedence. */
const COMPANY_LOGOS: Readonly<Record<string, string>> = {
  'faxe-kondi': '/market/companies/faxe-kondi.webp',
  hancock: '/market/companies/hancock.webp',
  bananationalbanken: '/market/companies/bananationalbanken.webp',
  heineken: '/market/companies/heineken.webp',
  balconi: '/market/companies/balconi.webp',
  'mortens-carb-import': '/market/companies/mortens-carb-import.webp',
  klistermaersk: '/market/companies/klistermaersk.webp',
  'propaganda-media-group': '/market/companies/propaganda-media-group.webp',
  'emils-pensionfond': '/market/companies/emils-pensionfond.webp',
  'minimal-indsats-vaekst': '/market/companies/minimal-indsats-vaekst.webp',
  'idas-samtalecenter': '/market/companies/idas-samtalecenter.webp',
  svoemmetransport: '/market/companies/svoemmetransport.webp',
  annakrids: '/market/companies/annakrids.webp',
  'mathias-biogas': '/market/companies/mathias-biogas.webp',
  knae: '/market/companies/knae.webp',
  'nicole-sound-systems': '/market/companies/nicole-sound-systems.webp',
  'norsk-offshore': '/market/companies/norsk-offshore.webp',
  'stenbygaard-casino': '/market/companies/stenbygaard-casino.webp',
  firmaet: '/market/companies/firmaet.webp',
  'bilde-bear': '/market/companies/bilde-bear-v2.webp',
  'mikkel-tours': '/market/companies/mikkel-tours-v2.webp',
  'dinas-klagecenter': '/market/companies/dinas-klagecenter.webp',
  'run-together-aalborg': '/market/companies/run-together-aalborg.webp',
  'stenbygaard-stickers': '/market/companies/stenbygaard-stickers.webp',
}

export function defaultMarketLogo(id: string): string | null {
  return Object.hasOwn(COMPANY_LOGOS, id) ? COMPANY_LOGOS[id]! : null
}
