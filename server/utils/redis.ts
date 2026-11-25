// Upstash Redis (Vercel Marketplace) via REST. Uden nøgler bruger stjerner og
// stickers Nitros lokale storage i `.data/`, så det også virker under `npm run dev`.

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN

export const redisEnabled = Boolean(url && token)

// Dev-siden (Vercel Preview) deler database med prod, men alle dens nøgler får
// "dev:" foran, så den aldrig kan læse eller ændre prod's data. Alle kommandoer
// vi bruger har nøglen som første argument.
export const isPreview = process.env.VERCEL_ENV === 'preview'

// Source changes and their revision advance are indivisible to other workers.
// Increment first so a runtime command error also invalidates an older snapshot.
const SOURCE_WRITE = `redis.call('INCR', KEYS[1])
local results = {}
for i, command in ipairs(cjson.decode(ARGV[1])) do
  local result = redis.call(unpack(command))
  results[i] = result or false
end
return results`
const SOURCE_KEYS = /^(stickers|rated|commented|rating:.*|comments:.*|comment-likes:.*)$/
const SOURCE_WRITES = new Set(['HSET', 'HSETNX', 'HDEL', 'SET', 'DEL', 'SADD', 'SREM'])

/** Lua keys are prefixed explicitly: EVAL's first argument is the script, not a key. */
export async function redisEval(script: string, keys: string[], args: string[]) {
  const prefixed = keys.map((k) => (isPreview ? `dev:${k}` : k))
  const response = await $fetch<{ result: unknown; error?: string }[]>(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    timeout: 15_000,
    body: [['EVAL', script, keys.length, ...prefixed, ...args]],
  })
  if (response[0]?.error) throw new Error(response[0].error)
  return response[0]?.result
}

export async function redis(cmds: (string | number)[][]) {
  const body = isPreview ? cmds.map(([cmd, key, ...rest]) => [cmd!, `dev:${key}`, ...rest]) : cmds
  const sourceChange = cmds.some(
    ([cmd, key]) => SOURCE_WRITES.has(String(cmd)) && SOURCE_KEYS.test(String(key)),
  )
  if (sourceChange) {
    const keys = [
      ...new Set([
        isPreview ? 'dev:reward-context:revision' : 'reward-context:revision',
        ...body.map((command) => String(command[1])),
      ]),
    ]
    const response = await $fetch<{ result: unknown[]; error?: string }[]>(`${url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      timeout: 15_000,
      body: [['EVAL', SOURCE_WRITE, keys.length, ...keys, JSON.stringify(body)]],
    })
    if (response[0]?.error) throw new Error(response[0].error)
    return response[0]!.result
  }
  const res = await $fetch<{ result: unknown; error?: string }[]>(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
  })
  return res.map((r) => {
    if (r.error) throw new Error(r.error)
    return r.result
  })
}
