const queues = new Map<string, Promise<void>>()
export async function waitForLocalEconomy(name: string) {
  await queues.get(nameKey(name))
}
export async function waitForLocalEconomies() {
  await Promise.all(queues.values())
}
export async function withLocalEconomyLock<T>(name: string, work: () => Promise<T>) {
  const key = nameKey(name),
    before = queues.get(key) ?? Promise.resolve()
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
      release = resolve
    }),
    tail = before.then(() => gate)
  queues.set(key, tail)
  await before
  try {
    return await work()
  } finally {
    release()
    if (queues.get(key) === tail) queues.delete(key)
  }
}
