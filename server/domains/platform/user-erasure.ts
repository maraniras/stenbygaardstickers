import { randomUUID } from 'node:crypto'
import { del } from '@vercel/blob'
import type { H3Event } from 'h3'
import { erasureFingerprint, erasureRules } from './user-erasure-rules'
import { eraseDataKey, erasureScansKey } from './user-erasure-store'
import {
  eraseArchive,
  eraseBackupFile,
  erasureArchives,
  erasureBlobPath,
} from './user-erasure-media'
import { acquirePrivacyLease, releasePrivacyLease } from './user-erasure-lock'

export async function erasedUserDates(): Promise<Record<string, string>> {
  if (!redisEnabled)
    return (await useStorage('data').getItem<Record<string, string>>('users:erased')) ?? {}
  const [flat] = (await redis([['HGETALL', 'users:erased']])) as [string[]]
  return Object.fromEntries(
    flat.filter((_, i) => i % 2 === 0).map((key, i) => [key, flat[i * 2 + 1]!]),
  )
}
/** Old snapshots never revive a deleted account. Registry contains only digests and cut-off dates. */
export async function scrubErasedBackup<
  T extends {
    users?: {
      name: string
      createdAt: string
      devices: Record<string, { push?: { endpoint: string } }>
    }[]
  },
>(backup: T): Promise<T> {
  const erased = await erasedUserDates()
  let result = backup
  for (const user of backup.users ?? []) {
    const cutoff = erased[erasureFingerprint(user.name)]
    if (cutoff && user.createdAt <= cutoff)
      result = erasureRules({
        name: user.name,
        tokens: Object.keys(user.devices),
        endpoints: Object.values(user.devices).flatMap((d) => (d.push ? [d.push.endpoint] : [])),
      }).scrub(result) as T
  }
  return result
}
export async function eraseUserStep(name: string, event: H3Event) {
  const token = randomUUID(),
    key = nameKey(name),
    user = await beginUserDeletion(key, token)
  if (!user?.deletion)
    throw createError({ statusCode: 404, statusMessage: 'Brugeren findes ikke.' })
  const job = structuredClone(user.deletion)
  const identity = {
    name: user.name,
    tokens: Object.keys(user.devices),
    endpoints: Object.values(user.devices).flatMap((d) => (d.push ? [d.push.endpoint] : [])),
  }
  try {
    await acquirePrivacyLease(`erase:${erasureFingerprint(user.name)}`)
    if (job.stage === 'init') {
      const fingerprint = erasureFingerprint(user.name)
      if (redisEnabled) await redis([['HSET', 'users:erased', fingerprint, job.startedAt]])
      else {
        const erased = await erasedUserDates()
        erased[fingerprint] = job.startedAt
        await useStorage('data').setItem('users:erased', erased)
      }
      job.keys = (redisEnabled ? await redisDataKeys() : await useStorage('data').getKeys()).filter(
        erasureScansKey,
      )
      job.backups = (await listBackups(event)).map(({ name, url }) => ({
        name,
        ...(url ? { url } : {}),
      }))
      job.archives = await erasureArchives()
      job.stage = 'data'
      job.cursor = 0
    } else if (job.stage === 'data') {
      for (const storageKey of job.keys.slice(job.cursor, job.cursor + 8))
        await eraseDataKey(storageKey, identity)
      job.cursor += 8
      if (job.cursor >= job.keys.length) {
        job.stage = 'backups'
        job.cursor = 0
      }
    } else if (job.stage === 'backups') {
      const file = job.backups[job.cursor]
      if (file) await eraseBackupFile(file, identity, event)
      job.cursor++
      if (job.cursor >= job.backups.length) {
        job.stage = 'assets'
        job.cursor = 0
      }
    } else if (job.stage === 'assets') {
      const archive = job.archives[job.cursor]
      if (archive) await eraseArchive(archive, identity, event)
      job.cursor++
      if (job.cursor >= job.archives.length) {
        job.stage = 'finish'
        job.cursor = 0
      }
    } else {
      if (!redisEnabled) await scrubLocalUserReferences(key, erasureRules(identity).scrub)
      if (user.avatar) {
        if (user.avatar.startsWith('/api/media/') && isAvatarFile(user.avatar))
          await useStorage('data').removeItem(`uploads:${user.avatar.split('/').pop()}`)
        else if (isAvatarFile(user.avatar)) {
          erasureBlobPath(user.avatar, 'avatars')
          await del(user.avatar, blobAuth(event))
        }
      }
      if (redisEnabled) await redis([['INCR', 'reward-context:revision']])
      await releasePrivacyLease(`erase:${erasureFingerprint(user.name)}`)
      await deleteUser(key, token)
      return { done: true, stage: 'finish' }
    }
    delete job.lease
    await updateUser(
      key,
      (current) => {
        if (current.deletion?.lease?.token !== token) throw Error('Sletningen blev overtaget.')
        current.deletion = job
      },
      { allowDeleting: true },
    )
    return { done: false, stage: job.stage }
  } catch (error) {
    await updateUser(
      key,
      (current) => {
        if (current.deletion?.lease?.token === token) delete current.deletion.lease
      },
      { allowDeleting: true },
    )
    throw error
  }
}
