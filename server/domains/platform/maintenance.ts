import type { H3Event } from 'h3'
import { archiveJournal } from '../economy/journal'
import { processEconomyEffects } from '../economy/effects'
export async function maintainJournals(event: H3Event) {
  const users = (await listUsers()).sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name)))
  if (!users.length) return
  const key = 'journal-archive-cursor'
  let cursor =
    Number(
      redisEnabled ? (await redis([['GET', key]]))[0] : await useStorage('data').getItem(key),
    ) || 0
  const started = Date.now()
  for (let i = 0; i < Math.min(3, users.length) && Date.now() - started < 15000; i++) {
    const user = users[cursor % users.length]!
    cursor++
    try {
      await archiveJournal(user.name, event)
    } catch {
      await recordOperation('Journal', 'error', 'Arkivering af journal afventer genforsøg')
    }
  }
  if (redisEnabled) await redis([['SET', key, String(cursor % users.length)]])
  else await useStorage('data').setItem(key, cursor % users.length)
}
export async function recoverBackgroundTasks() {
  if (process.env.VERCEL_ENV !== 'production') return
  await processEconomyEffects()
  for (const user of await listUsers())
    if (Object.keys(user.pendingNotifications ?? {}).length)
      await deliverQueuedUserNotifications(nameKey(user.name))
}
