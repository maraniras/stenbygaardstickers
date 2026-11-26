export interface JobHealth {
  id: string
  label: string
  expectedAt?: string
  startedAt?: string
  succeededAt?: string
  failedAt?: string
}
const KEY = 'jobs:health'
export async function jobHealth(): Promise<JobHealth[]> {
  if (!redisEnabled)
    return Object.values((await useStorage('data').getItem<Record<string, JobHealth>>(KEY)) ?? {})
  const [flat] = (await redis([['HGETALL', KEY]])) as [string[]]
  const jobs: Record<string, JobHealth> = {}
  for (let i = 0; i < flat.length; i += 2) {
    const [id, field] = flat[i]!.split('|')
    const job = (jobs[id!] ??= { id: id!, label: id! })
    Object.assign(job, { [field!]: flat[i + 1] })
  }
  return Object.values(jobs)
}
let tail = Promise.resolve()
async function save(id: string, fields: Partial<JobHealth>) {
  if (redisEnabled) {
    await redis([
      ['HSET', KEY, ...Object.entries(fields).flatMap(([k, v]) => [`${id}|${k}`, String(v)])],
    ])
    return
  }
  const job = tail
    .catch(() => {})
    .then(async () => {
      const store = useStorage('data'),
        jobs = (await store.getItem<Record<string, JobHealth>>(KEY)) ?? {}
      jobs[id] = { ...jobs[id], id, label: id, ...fields }
      await store.setItem(KEY, jobs)
    })
  tail = job
  await job
}
export async function expectJob(id: string, label: string, at: string) {
  await save(id, { label, expectedAt: at })
}
export async function trackJob<T>(id: string, label: string, run: () => Promise<T>) {
  const startedAt = new Date().toISOString()
  // Observability failures must not prevent an otherwise valid scheduled job.
  await save(id, { label, startedAt }).catch(() => {})
  try {
    const result = await run()
    await save(id, { succeededAt: new Date().toISOString() }).catch(() => {})
    return result
  } catch (error) {
    await save(id, { failedAt: new Date().toISOString() }).catch(() => {})
    throw error
  }
}
export function evaluateJob(job: JobHealth, now = Date.now()) {
  const success = Date.parse(job.succeededAt ?? '') || 0,
    failed = Date.parse(job.failedAt ?? '') || 0
  if (failed > success) return 'failed'
  const expected = Date.parse(job.expectedAt ?? '') || 0
  if (expected && expected < now - 5 * 60000 && success < expected) return 'overdue'
  if (
    (Date.parse(job.startedAt ?? '') || 0) > success &&
    now - Date.parse(job.startedAt!) > 5 * 60000
  )
    return 'overdue'
  return success ? 'ok' : 'pending'
}
