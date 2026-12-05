import { withLocalEconomyLock } from '../economy/local-lock'
const KEY = 'privacy:erasure-owner'
export async function acquirePrivacyLease(owner: string) {
  if (redisEnabled) {
    await redis([['SET', KEY, owner, 'NX', ...(owner.startsWith('backup:') ? ['EX', 120] : [])]])
    if ((await redis([['GET', KEY]]))[0] === owner) return
  } else {
    const ok = await withLocalEconomyLock(KEY, async () => {
      const store = useStorage('data'),
        raw = await store.getItem<{ owner: string; until?: number }>(KEY)
      if (raw && raw.owner !== owner && (!raw.until || raw.until > Date.now())) return false
      await store.setItem(KEY, {
        owner,
        ...(owner.startsWith('backup:') ? { until: Date.now() + 120000 } : {}),
      })
      return true
    })
    if (ok) return
  }
  throw createError({
    statusCode: 409,
    statusMessage:
      'En backup eller brugersletning er allerede i gang. Genoptag sletningen om lidt.',
  })
}
export async function releasePrivacyLease(owner: string) {
  if (redisEnabled)
    await redisEval(
      "if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",
      [KEY],
      [owner],
    )
  else
    await withLocalEconomyLock(KEY, async () => {
      const store = useStorage('data')
      if ((await store.getItem<{ owner: string }>(KEY))?.owner === owner)
        await store.removeItem(KEY)
    })
}
