import { FEATURES, FEATURE_MODES, type FeatureConfig } from '../../../shared/utils/features'
const KEY = 'features:v1'
const CAS =
  "if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return 0 end redis.call('SET', KEYS[1], ARGV[2]); return 1"
let tail = Promise.resolve()
let cached: FeatureConfig | undefined,
  expiresAt = 0
let pending: Promise<FeatureConfig> | undefined
async function rawFeatures() {
  const value = redisEnabled
    ? (await redis([['GET', KEY]]))[0]
    : await useStorage('data').getItem(KEY)
  return value ? (typeof value === 'string' ? value : JSON.stringify(value)) : ''
}
export async function readFeatureConfig(): Promise<FeatureConfig> {
  if (cached && Date.now() < expiresAt) return structuredClone(cached)
  pending ??= rawFeatures()
    .then((raw) => {
      cached = raw ? JSON.parse(raw) : { revision: 0, rules: {} }
      expiresAt = Date.now() + 5000
      return cached!
    })
    .finally(() => {
      pending = undefined
    })
  return structuredClone(await pending)
}
export async function saveFeatureConfig(input: unknown) {
  const previous = tail
  let release = () => {}
  tail = new Promise<void>((resolve) => {
    release = resolve
  })
  await previous
  try {
    const raw = await rawFeatures(),
      current: FeatureConfig = raw ? JSON.parse(raw) : { revision: 0, rules: {} }
    const body = input as FeatureConfig
    if (!body || body.revision !== current.revision)
      throw createError({
        statusCode: 409,
        statusMessage: 'Indstillingerne er ændret. Genindlæs først.',
      })
    if (!body.rules || Object.keys(body.rules).some((id) => !FEATURES.some((f) => f.id === id)))
      throw createError({ statusCode: 400, statusMessage: 'Ukendt område' })
    for (const rule of Object.values(body.rules))
      if (
        !rule ||
        !Object.hasOwn(FEATURE_MODES, rule.mode) ||
        (rule.opensAt !== null &&
          (typeof rule.opensAt !== 'string' || !Number.isFinite(Date.parse(rule.opensAt)))) ||
        (rule.mode === 'scheduled' && !rule.opensAt)
      )
        throw createError({
          statusCode: 400,
          statusMessage: 'Vælg en gyldig status og åbningstid.',
        })
    const next: FeatureConfig = {
      revision: current.revision + 1,
      rules: Object.fromEntries(
        Object.entries(body.rules).map(([id, r]) => [
          id,
          { mode: r.mode, opensAt: r.opensAt ? new Date(r.opensAt).toISOString() : null },
        ]),
      ),
    }
    if (redisEnabled) {
      if ((await redisEval(CAS, [KEY], [raw, JSON.stringify(next)])) !== 1)
        throw createError({
          statusCode: 409,
          statusMessage: 'En anden admin har gemt. Genindlæs først.',
        })
    } else await useStorage('data').setItem(KEY, next)
    cached = next
    expiresAt = Date.now() + 5000
    return structuredClone(next)
  } finally {
    release()
  }
}
