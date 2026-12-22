import type { AdventDraw } from './advent-draw'

export const ADVENT_EVE_CORRECTION_DEADLINE = Date.UTC(2026, 11, 24, 3)

export function correctAdventEve(
  draw: AdventDraw,
  names: {
    frederik: string
    nicolas: string
    strandsbjerg: string
  },
) {
  if (draw.year !== 2026) throw Error('Forkert kalenderår')
  const door = (name: string) => {
    const row = draw.plans[name.toLocaleLowerCase('da')]?.find((p) => p.day === 24)
    if (!row?.published || !row.prize) throw Error('Låge 24 mangler en præmie')
    return row
  }
  const frederik = door(names.frederik)
  const nicolas = door(names.nicolas)
  const strandsbjerg = door(names.strandsbjerg)
  const award = draw.awards.find((a) => a.day === 24 && a.reward === 'uno-x-bottle')
  if (!award) throw Error('Uno-X-præmien mangler')
  const mix = draw.catalog['mix-max']
  if (mix?.kind !== 'physical') throw Error('Mix Max-præmien mangler')
  const hasMix = (p: typeof strandsbjerg.prize) => p?.kind === 'physical' && p.reward === 'mix-max'
  const mixAwards = draw.awards.filter(
    (a) => a.day === 24 && a.winner === names.strandsbjerg && a.reward === 'mix-max',
  )
  const alreadySwapped =
    frederik.prize?.reward === 'elf' &&
    nicolas.prize?.kind === 'physical' &&
    nicolas.prize.reward === 'uno-x-bottle' &&
    award.winner === names.nicolas
  if (alreadySwapped && strandsbjerg.extras?.filter(hasMix).length === 1 && mixAwards.length === 1)
    return false

  if (
    award.winner !== names.frederik ||
    frederik.prize?.kind !== 'physical' ||
    frederik.prize.reward !== 'uno-x-bottle' ||
    nicolas.prize?.reward !== 'elf' ||
    frederik.extras?.length ||
    nicolas.extras?.length ||
    hasMix(strandsbjerg.prize) ||
    strandsbjerg.extras?.some(hasMix) ||
    mixAwards.length
  )
    throw Error('Gaveplanen afviger fra den forventede fordeling')

  const original = frederik.prize
  frederik.prize = nicolas.prize
  nicolas.prize = original
  award.winner = names.nicolas
  strandsbjerg.extras = [...(strandsbjerg.extras ?? []), structuredClone(mix)]
  draw.awards.push({ day: 24, reward: 'mix-max', winner: names.strandsbjerg })
  return true
}
