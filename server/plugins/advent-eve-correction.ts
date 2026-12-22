import type { AdventDraw } from '../domains/christmas/advent-draw'
import {
  ADVENT_EVE_CORRECTION_DEADLINE,
  correctAdventEve,
} from '../domains/christmas/advent-eve-correction'

const KEY = 'advent:2026:draw'
const SAVE = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
return 1
`
let pending: Promise<void> | undefined
let complete = false

async function applyCorrection() {
  const active = (await listUsers()).filter((user) => !user.deactivatedAt && !user.deletion)
  const nicolas = active.filter((user) => /^nicolas(?: |$)/i.test(user.name))
  const frederik = active.find((user) => nameKey(user.name) === 'frederik prip')
  const strandsbjerg = active.find((user) => nameKey(user.name) === 'strandsbjerg')
  if (
    !frederik ||
    !strandsbjerg ||
    nicolas.length !== 1 ||
    nameKey(nicolas[0]!.name) !== 'nicolas deletaille'
  )
    throw Error('De tre aktive modtagere kunne ikke bekræftes')
  const names = {
    frederik: frederik.name,
    nicolas: nicolas[0]!.name,
    strandsbjerg: strandsbjerg.name,
  }
  const wallets = await Promise.all(Object.values(names).map((name) => readEconomy(name)))
  if (wallets.some((wallet) => wallet?.advent?.['2026']?.['24']))
    throw Error('En af lågerne er allerede åbnet')

  for (let attempt = 0; attempt < 4; attempt++) {
    const [raw] = (await redis([['GET', KEY]])) as [string | null]
    if (!raw) throw Error('Julekalenderlodtrækningen mangler')
    const draw = JSON.parse(raw) as AdventDraw
    if (!correctAdventEve(draw, names)) return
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
      getQuery(event).calendarCorrection !== '2026-12-24'
    )
      return
    if (complete) {
      setHeader(event, 'X-Advent-Eve-Correction', 'complete')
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
    setHeader(event, 'X-Advent-Eve-Correction', 'complete')
  })
})
