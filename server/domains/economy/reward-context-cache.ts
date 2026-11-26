/** Shared immutable inputs only. Never cache a wallet, private vote or game outcome. */
export function createRewardContextRead<T>() {
  let memory: { revision: string; until: number; value: T } | undefined
  let pending: Promise<T> | undefined
  return async (load: () => Promise<T>): Promise<T> => {
    if (!redisEnabled) return load()
    if (!pending) {
      pending = (async () => {
        for (let attempt = 0; attempt < 4; attempt++) {
          const revision = String((await redis([['GET', 'reward-context:revision']]))[0] ?? '0')
          if (memory?.revision === revision && memory.until > Date.now()) return memory.value
          const key = 'reward-context:snapshot:v1'
          const raw = (await redis([['GET', key]]).catch(() => [null]))[0] as string | null
          if (raw) {
            try {
              const snapshot = JSON.parse(raw) as { revision: string; value: T }
              if (snapshot.revision === revision) {
                memory = { revision, value: snapshot.value, until: Date.now() + 60_000 }
                return snapshot.value
              }
            } catch {
              /* Derived cache can always be rebuilt. */
            }
          }
          const value = await load()
          const after = String((await redis([['GET', 'reward-context:revision']]))[0] ?? '0')
          if (after !== revision) continue
          await redis([['SET', key, JSON.stringify({ revision, value }), 'EX', 300]]).catch(
            () => {},
          )
          memory = { revision, value, until: Date.now() + 60_000 }
          return value
        }
        // A busy stream of edits must not prevent a user reading their balance.
        return load()
      })().finally(() => {
        pending = undefined
      })
    }
    return structuredClone(await pending)
  }
}
