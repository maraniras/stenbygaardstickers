import type { BananasplitLaunch } from '../../../shared/types/bananasplit-launch'
import { crosswordOpeningTime } from '../../../shared/utils/crossword'
const KEY = 'bananasplit:launch:v1'
const CAS = `-- bananasplit-launch-cas
if (redis.call('GET',KEYS[1]) or '') ~= ARGV[1] then return 0 end
redis.call('SET',KEYS[1],ARGV[2]); return 1`
let tail = Promise.resolve()
async function raw() {
  if (redisEnabled) return String((await redis([['GET', KEY]]))[0] ?? '')
  const value = await useStorage('data').getItem<BananasplitLaunch | string>(KEY)
  return value ? (typeof value === 'string' ? value : JSON.stringify(value)) : ''
}
export async function readBananasplitLaunch(): Promise<BananasplitLaunch> {
  const value = await raw()
  return value ? JSON.parse(value) : { revision: 0, opensAt: null }
}
export async function requireBananasplitOpen(now = Date.now()) {
  const config = await readBananasplitLaunch()
  if (!config.opensAt || Date.parse(config.opensAt) > now)
    throw createError({ statusCode: 403, statusMessage: 'Bananasplit kommer snart.' })
}
export async function saveBananasplitLaunch(input: unknown, now = Date.now()) {
  const previous = tail
  let release = () => {}
  tail = new Promise<void>((resolve) => {
    release = resolve
  })
  await previous
  try {
    const before = await raw()
    const current: BananasplitLaunch = before ? JSON.parse(before) : { revision: 0, opensAt: null }
    const body = input as { revision?: unknown; opensAt?: unknown } | null
    if (!body || body.revision !== current.revision)
      throw createError({
        statusCode: 409,
        statusMessage: 'Indstillingerne er ændret. Hent dem igen.',
      })
    let opensAt: string | null
    try {
      opensAt = crosswordOpeningTime(body.opensAt)
    } catch {
      throw createError({ statusCode: 400, statusMessage: 'Vælg en gyldig dato og et klokkeslæt.' })
    }
    if (current.opensAt && Date.parse(current.opensAt) <= now)
      throw createError({
        statusCode: 409,
        statusMessage: 'Bananasplit er allerede åbnet. Åbningstiden kan ikke ændres.',
      })
    if (
      opensAt &&
      (Date.parse(opensAt) < now + 60000 || Date.parse(opensAt) > now + 366 * 86400000)
    )
      throw createError({
        statusCode: 400,
        statusMessage: 'Vælg et tidspunkt mindst ét minut fremme og højst ét år fra nu.',
      })
    const next: BananasplitLaunch = { revision: current.revision + 1, opensAt }
    if (redisEnabled) {
      if ((await redisEval(CAS, [KEY], [before, JSON.stringify(next)])) !== 1)
        throw createError({
          statusCode: 409,
          statusMessage: 'En anden admin har gemt. Hent indstillingerne igen.',
        })
    } else await useStorage('data').setItem(KEY, next)
    return next
  } finally {
    release()
  }
}
