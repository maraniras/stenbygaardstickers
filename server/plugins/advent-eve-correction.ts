import type { AdventDraw } from '../domains/christmas/advent-draw'

const ADVENT_EVE_CORRECTION_DEADLINE = Date.UTC(2026, 11, 24, 3)
const KEY = 'advent:2026:draw'
const SAVE = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
return 1
`
let pending: Promise<void> | undefined
let complete = false

function promoteMixMax(draw: AdventDraw, name: string) {
  const door = draw.plans[nameKey(name)]?.find((row) => row.day === 24)
  const awards = draw.awards.filter(
    (award) => award.day === 24 && nameKey(award.winner) === nameKey(name),
  )
  if (
    draw.year !== 2026 ||
    !door?.published ||
    !door.prize ||
    awards.length !== 1 ||
    awards[0]?.reward !== 'mix-max'
  )
    throw Error('Strandsbjergs Mix Max kunne ikke bekræftes')
  if (door.prize.kind === 'physical' && door.prize.reward === 'mix-max' && !door.extras?.length)
    return false
  const mix = door.extras?.[0]
  if (
    door.prize.reward !== 'banana-large' ||
    door.extras?.length !== 1 ||
    mix?.kind !== 'physical' ||
    mix.reward !== 'mix-max'
  )
    throw Error('Strandsbjergs gaveplan afviger fra det forventede')
  door.prize = mix
  delete door.extras
  return true
}

async function applyCorrection() {
  const found = await findUser('Strandsbjerg')
  if (!found || found.user.deactivatedAt || found.user.deletion)
    throw Error('Strandsbjergs aktive konto kunne ikke bekræftes')
  const name = found.user.name
  const wallet = await readEconomy(name)
  if (wallet?.advent?.['2026']?.['24']) throw Error('Lågen er allerede åbnet')

  for (let attempt = 0; attempt < 4; attempt++) {
    const [raw] = (await redis([['GET', KEY]])) as [string | null]
    if (!raw) throw Error('Julekalenderlodtrækningen mangler')
    const draw = JSON.parse(raw) as AdventDraw
    if (!promoteMixMax(draw, name)) return
    if (Date.now() >= ADVENT_EVE_CORRECTION_DEADLINE - 60000)
      throw Error('For sent at rette låge 24')
    if ((await redisEval(SAVE, [KEY], [raw, JSON.stringify(draw)])) === 1) return
  }
  throw Error('Gaveplanen blev ændret samtidig')
}

export default defineNitroPlugin((nitro) => {
  if (process.env.VERCEL_ENV !== 'production' || !redisEnabled) return
  nitro.hooks.hook('request', async (event) => {
    if (
      Date.now() >= ADVENT_EVE_CORRECTION_DEADLINE ||
      event.path.split('?')[0] !== '/api/games/advent' ||
      getQuery(event).calendarCorrection !== '2026-12-24-strandsbjerg'
    )
      return
    if (complete) {
      setHeader(event, 'X-Advent-Strandsbjerg-Correction', 'complete')
      return
    }
    pending ??= applyCorrection()
      .then(() => {
        complete = true
      })
      .finally(() => {
        pending = undefined
      })
    await pending
    setHeader(event, 'X-Advent-Strandsbjerg-Correction', 'complete')
  })
})
