export const FEATURES = [
  { id: 'stickers', label: 'Stickers' },
  { id: 'daily', label: 'Daglige spil' },
  { id: 'casino', label: 'Casino' },
  { id: 'crosswords', label: 'På Tværs' },
  { id: 'market', label: 'Bananbørsen' },
  { id: 'shop', label: 'Shop' },
  { id: 'christmas', label: 'Julespil' },
  { id: 'sport', label: 'Sport' },
] as const
export type FeatureId = (typeof FEATURES)[number]['id']
export const FEATURE_MODES = {
  existing: 'Følg eksisterende regler',
  hidden: 'Skjult',
  preview: 'Forhåndsvisning',
  scheduled: 'Planlagt åbning',
  open: 'Åben',
  paused: 'Midlertidigt lukket',
} as const
export interface FeatureRule {
  mode: keyof typeof FEATURE_MODES
  opensAt: string | null
}
export interface FeatureConfig {
  revision: number
  rules: Partial<Record<FeatureId, FeatureRule>>
}
export function featureState(config: FeatureConfig | undefined, id: FeatureId, now = Date.now()) {
  const rule = config?.rules[id] ?? { mode: id === 'sport' ? 'hidden' : 'existing', opensAt: null }
  const open =
    rule.mode === 'existing' ||
    rule.mode === 'open' ||
    (rule.mode === 'scheduled' && !!rule.opensAt && Date.parse(rule.opensAt) <= now)
  return { ...rule, open, visible: rule.mode !== 'hidden' }
}
export function featureForPath(path: string): FeatureId | undefined {
  if (/^\/(api\/)?market(?:\/|$)/.test(path) || /^\/marked(?:\/|$)/.test(path)) return 'market'
  if (/^\/shop(?:\/|$)/.test(path)) return 'shop'
  if (/^\/sport(?:\/|$)/.test(path)) return 'sport'
  if (/^\/(?:api\/games\/crossword|spil\/(?:krydsord|oevrige))(?:\/|$)/.test(path))
    return 'crosswords'
  if (
    /^\/(?:api\/games\/(?:bananjack|bananasplit|banansplit|slots|roulette)|spil\/(?:casino|bananjack|bananasplit|banansplit|bananditten|roulette))(?:\/|$)/.test(
      path,
    )
  )
    return 'casino'
  if (
    /^\/(?:api\/games\/(?:advent|parcel|boxes)|spil\/(?:jul|julekalender|pakkeleg|bokse))(?:\/|$)/.test(
      path,
    )
  )
    return 'christmas'
  if (/^\/(?:api\/games\/(?:city|wordle|wheel)|spil\/(?:byen|wordle|hjulet))(?:\/|$)/.test(path))
    return 'daily'
  if (path === '/' || /^\/(liste|lande|upload|sticker)(?:\/|$)/.test(path)) return 'stickers'
}
