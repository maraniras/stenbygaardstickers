export interface OperationEvent {
  at: string
  feature: string
  level: 'error' | 'info'
  message: string
  path?: string
}
const recent = new Map<string, number>()
let localTail = Promise.resolve()
export async function recordOperation(
  feature: string,
  level: OperationEvent['level'],
  message: string,
  path?: string,
) {
  const event: OperationEvent = {
    at: new Date().toISOString(),
    feature: feature.slice(0, 30),
    level,
    message: message.slice(0, 160),
    ...(path ? { path: path.split('?')[0]!.slice(0, 160) } : {}),
  }
  const key = JSON.stringify([event.feature, event.level, event.message, event.path]),
    now = Date.now()
  if (now - (recent.get(key) ?? 0) < 60000) return
  for (const [k, at] of recent) if (now - at > 60000) recent.delete(k)
  recent.set(key, now)
  try {
    if (redisEnabled)
      await redis([
        ['LPUSH', 'ops:events', JSON.stringify(event)],
        ['LTRIM', 'ops:events', 0, 99],
        ['EXPIRE', 'ops:events', 30 * 86400],
      ])
    else {
      const job = localTail
        .catch(() => {})
        .then(async () => {
          const storage = useStorage('data'),
            events = (await storage.getItem<OperationEvent[]>('ops:events')) ?? []
          await storage.setItem('ops:events', [event, ...events].slice(0, 100))
        })
      localTail = job
      await job
    }
  } catch {
    /* Logging may never prevent gameplay or notifications. */
  }
}
export async function operationEvents(): Promise<OperationEvent[]> {
  if (redisEnabled)
    return ((await redis([['LRANGE', 'ops:events', 0, 99]]))[0] as string[]).map((value) =>
      JSON.parse(value),
    )
  await localTail.catch(() => {})
  return (await useStorage('data').getItem<OperationEvent[]>('ops:events')) ?? []
}
