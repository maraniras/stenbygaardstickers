import { randomUUID } from 'node:crypto'
import { withLocalEconomyLock } from './local-lock'
import { syncShopPurchases } from './shop'
export async function pendingEconomyEffects(): Promise<Record<string, string>> {
  if (redisEnabled) {
    const [flat] = (await redis([['HGETALL', 'economy-effects']])) as [string[]]
    return Object.fromEntries(
      flat.filter((_, i) => i % 2 === 0).map((name, i) => [name, flat[i * 2 + 1]!]),
    )
  }
  const store = useStorage('data'),
    keys = await store.getKeys('economy:'),
    result: Record<string, string> = {}
  for (const key of keys) {
    const value = await store.getItem<any>(key),
      record = typeof value === 'string' ? JSON.parse(value) : value
    if (record?.localEffect) result[decodeURIComponent(key.slice(8))] = record.localEffect
  }
  return result
}
export async function acknowledgeEconomyEffect(name: string, revision: string) {
  if (redisEnabled) {
    await redisEval(
      "if redis.call('HGET',KEYS[1],ARGV[1]) == ARGV[2] then return redis.call('HDEL',KEYS[1],ARGV[1]) end return 0",
      ['economy-effects'],
      [name, revision],
    )
    return
  }
  await withLocalEconomyLock(name, async () => {
    const store = useStorage('data'),
      key = `economy:${encodeURIComponent(nameKey(name))}`,
      raw = await store.getItem<any>(key),
      record = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (record?.localEffect === revision) {
      delete record.localEffect
      await store.setItem(key, JSON.stringify(record))
    }
  })
}
export async function processEconomyEffects(limit = 10) {
  const pending = await pendingEconomyEffects()
  let processed = 0
  for (const [name, revision] of Object.entries(pending).slice(0, limit)) {
    const token = randomUUID(),
      lock = `economy-effects-lock:${encodeURIComponent(name)}`
    if (redisEnabled && !(await redis([['SET', lock, token, 'NX', 'PX', 30000]]))[0]) continue
    try {
      const found = await findUser(name)
      if (found && !found.user.deactivatedAt) await syncBadges([found.user.name], { strict: true })
      if (found && !found.user.deactivatedAt) await syncShopPurchases(found.user.name)
      await acknowledgeEconomyEffect(name, revision)
      processed++
    } catch {
      await recordOperation('Baggrundsopgaver', 'error', 'Badgeopdatering afventer genforsøg')
    } finally {
      if (redisEnabled)
        await redisEval(
          "if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",
          [lock],
          [token],
        )
    }
  }
  return processed
}
