import { createHash, randomUUID } from 'node:crypto'
import type { UserRecord } from '../../utils/users'
import type { PushMessage } from '../../utils/push'
import { wants, type NotifyType } from '../../../shared/utils/notify'
import { addActivity } from '../../utils/activity'
export interface QueuedNotification {
  id: string
  type: NotifyType
  message: PushMessage
  createdAt: string
  attempts: number
  nextAttemptAt: string
  lease?: { id: string; until: string }
  failed?: true
}
export function queueUserNotifications(
  user: UserRecord,
  messages: { type: NotifyType; message: PushMessage }[],
  now = new Date(),
  activity = true,
) {
  for (const { type, message } of messages) {
    if (activity) addActivity(user, message, type, now)
    if (!wants(user.notify, type) || user.deactivatedAt) continue
    const id = createHash('sha256')
      .update(JSON.stringify([now.toISOString().slice(0, 13), type, message]))
      .digest('hex')
    user.pendingNotifications ??= {}
    user.pendingNotifications[id] ??= {
      id,
      type,
      message,
      createdAt: now.toISOString(),
      attempts: 0,
      nextAttemptAt: now.toISOString(),
    }
  }
}
export async function drainUserNotifications(
  key: string,
  send: (user: UserRecord, job: QueuedNotification) => Promise<void>,
  now = new Date(),
) {
  let sent = 0
  for (let i = 0; i < 5; i++) {
    const token = randomUUID()
    const claimed = await updateUser(key, (user) => {
      const job = Object.values(user.pendingNotifications ?? {}).find(
        (j) =>
          !j.failed &&
          Date.parse(j.nextAttemptAt) <= now.getTime() &&
          (!j.lease || Date.parse(j.lease.until) <= now.getTime()),
      )
      if (job) {
        job.attempts++
        job.lease = { id: token, until: new Date(now.getTime() + 60000).toISOString() }
      }
    })
    const job = Object.values(claimed?.pendingNotifications ?? {}).find(
      (j) => j.lease?.id === token,
    )
    if (!claimed || !job) break
    try {
      const latest = await findUser(claimed.name)
      if (latest?.user.pendingNotifications?.[job.id]?.lease?.id !== token) continue
      if (!latest.user.deactivatedAt && wants(latest.user.notify, job.type))
        await send(latest.user, job)
      await updateUser(key, (user) => {
        if (user.pendingNotifications?.[job.id]?.lease?.id === token)
          delete user.pendingNotifications[job.id]
      })
      sent++
    } catch {
      await updateUser(key, (user) => {
        const current = user.pendingNotifications?.[job.id]
        if (current?.lease?.id !== token) return
        delete current.lease
        current.nextAttemptAt = new Date(
          now.getTime() + Math.min(3600000, 30000 * 2 ** Math.min(current.attempts, 7)),
        ).toISOString()
        if (current.attempts >= 10) current.failed = true
      })
      break
    }
  }
  return sent
}
