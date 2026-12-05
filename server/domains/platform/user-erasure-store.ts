import { erasureRules, type ErasureIdentity } from './user-erasure-rules'
import { withLocalEconomyLock } from '../economy/local-lock'

export function erasureScansKey(key: string) {
  return !/^(?:privacy:|backups:|journal-archive:|uploads:|market:(?:history|engine|config)|market-config|push:vapid|games:secret|users:erased)/.test(
    key,
  )
}
const CAS = `-- user-erasure-cas
local old=ARGV[1];local field=ARGV[2];local op=ARGV[3];local value=ARGV[4]
if op == 'hash' then
 if (redis.call('HGET',KEYS[1],field) or '') ~= old then return 0 end
 if ARGV[5] == 'delete' then redis.call('HDEL',KEYS[1],field) else redis.call('HSET',KEYS[1],field,value) end
else
 if (redis.call('GET',KEYS[1]) or '') ~= old then return 0 end
 if ARGV[5] == 'delete' then redis.call('DEL',KEYS[1]) else redis.call('SET',KEYS[1],value,'KEEPTTL') end
end
return 1`
export async function eraseDataKey(key: string, identity: ErasureIdentity) {
  const rules = erasureRules(identity)
  if (!redisEnabled) {
    if (key === 'users') return // Auth and profile records use their own user lock.
    const storage = useStorage('data')
    const erase = async () => {
      if (rules.ownsKey(key)) {
        await storage.removeItem(key)
        return
      }
      const value = await storage.getItem<unknown>(key)
      if (typeof value === 'string' && rules.owns(value)) {
        await storage.removeItem(key)
        return
      }
      const changed = rules.scrub(value)
      if (JSON.stringify(value) !== JSON.stringify(changed))
        await storage.setItem(key, changed as import('unstorage').StorageValue)
    }
    const owner = key.startsWith('economy:') ? decodeURIComponent(key.slice(8)) : `erasure:${key}`
    await withLocalEconomyLock(owner, erase)
    return
  }
  if (rules.ownsKey(key)) {
    await redis([['DEL', key]])
    return
  }
  const [type] = await redis([['TYPE', key]])
  if (type === 'hash') {
    const [flat] = (await redis([['HGETALL', key]])) as [string[]]
    for (let i = 0; i < flat.length; i += 2) {
      const field = flat[i]!
      if (key === 'users' && rules.owns(field)) continue
      for (let attempt = 0; attempt < 12; attempt++) {
        const [raw] = (await redis([['HGET', key, field]])) as [string | null]
        if (raw === null) break
        const remove = rules.ownsIndex(field) || (key === 'user-tokens' && rules.owns(raw))
        const changed = remove ? '' : String(rules.scrub(raw))
        if (!remove && changed === raw) break
        if (
          (await redisEval(
            CAS,
            [key],
            [raw, field, 'hash', changed, remove ? 'delete' : 'keep'],
          )) === 1
        )
          break
        if (attempt === 11) throw Error('Data ændres lige nu. Genoptag sletningen.')
      }
    }
  } else if (type === 'string') {
    for (let attempt = 0; attempt < 12; attempt++) {
      const [raw] = (await redis([['GET', key]])) as [string | null]
      if (raw === null) return
      const remove = rules.owns(raw),
        changed = remove ? '' : String(rules.scrub(raw))
      if (!remove && changed === raw) return
      if (
        (await redisEval(CAS, [key], [raw, '', 'string', changed, remove ? 'delete' : 'keep'])) ===
        1
      )
        return
    }
    throw Error('Data ændres lige nu. Genoptag sletningen.')
  } else if (type === 'set' || type === 'zset') {
    const [members] = (await redis([
      [type === 'set' ? 'SMEMBERS' : 'ZRANGE', key, ...(type === 'set' ? [] : [0, -1])],
    ])) as [string[]]
    const remove = members.filter(rules.owns)
    if (remove.length) await redis([[type === 'set' ? 'SREM' : 'ZREM', key, ...remove]])
  } else if (type !== 'none') throw Error(`Sletning understøtter ikke datatypen ${String(type)}.`)
}
