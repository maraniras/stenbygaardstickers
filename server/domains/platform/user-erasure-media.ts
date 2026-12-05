import { del, put } from '@vercel/blob'
import { createHash } from 'node:crypto'
import type { H3Event } from 'h3'
import { erasureRules, type ErasureIdentity } from './user-erasure-rules'
import {
  journalArchives,
  packJournalArchive,
  unpackJournalArchive,
  type JournalArchive,
} from '../economy/journal'
import { withLocalEconomyLock } from '../economy/local-lock'

export function erasureBlobPath(url: string, folder: 'backups' | 'journal-archives' | 'avatars') {
  const parsed = new URL(url)
  if (
    parsed.protocol !== 'https:' ||
    !/^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/i.test(parsed.hostname) ||
    !parsed.pathname.startsWith(`/${blobFolder}${folder}/`)
  )
    throw Error('Ugyldig filadresse under sletning.')
  return parsed.pathname.slice(1)
}
export async function eraseBackupFile(
  file: { name: string; url?: string },
  identity: ErasureIdentity,
  event: H3Event,
) {
  const storage = useStorage('data')
  let value: unknown
  if (file.url) {
    erasureBlobPath(file.url, 'backups')
    try {
      value = await $fetch(file.url, { responseType: 'json', timeout: 15000 })
    } catch (error: any) {
      if (error?.statusCode === 404 || error?.response?.status === 404) return
      throw error
    }
  } else value = await storage.getItem(`backups:${file.name}`)
  if (!value) return
  const next = erasureRules(identity).scrub(value)
  if (JSON.stringify(value) === JSON.stringify(next)) return
  if (file.url) {
    await put(`${blobFolder}backups/${file.name}`, JSON.stringify(next), {
      access: 'public',
      addRandomSuffix: true,
      contentType: 'application/json',
      ...blobAuth(event),
    })
    await del(file.url, blobAuth(event))
  } else await storage.setItem(`backups:${file.name}`, next as import('unstorage').StorageValue)
}
export async function erasureArchives() {
  const owners = redisEnabled
    ? ((await redis([['HKEYS', 'economy-journal-archives']]))[0] as string[])
    : (await useStorage('data').getKeys('economy-journal-archives:')).map((k) =>
        decodeURIComponent(k.slice('economy-journal-archives:'.length)),
      )
  return (
    await Promise.all(
      owners.map(async (owner) => (await journalArchives(owner)).map((a) => ({ ...a, owner }))),
    )
  ).flat()
}
export async function eraseArchive(
  entry: { id: string; url?: string; owner: string },
  identity: ErasureIdentity,
  event: H3Event,
) {
  const storage = useStorage('data'),
    own = nameKey(entry.owner) === nameKey(identity.name)
  if (own) {
    if (entry.url) {
      erasureBlobPath(entry.url, 'journal-archives')
      await del(entry.url, blobAuth(event))
    } else await storage.removeItem(`journal-archive:${entry.id}`)
    return
  }
  const archives = await journalArchives(entry.owner),
    current = archives.find((a) => a.id === entry.id)
  if (!current) return
  let bytes: Buffer
  if (current.url) {
    erasureBlobPath(current.url, 'journal-archives')
    bytes = Buffer.from(
      await $fetch<ArrayBuffer>(current.url, { responseType: 'arrayBuffer', timeout: 15000 }),
    )
  } else {
    const raw = await storage.getItem<string>(`journal-archive:${current.id}`)
    if (!raw) throw Error('Transaktionsarkivet mangler.')
    bytes = Buffer.from(raw, 'base64')
  }
  const data = unpackJournalArchive(bytes, await gameSecret())
  const next = erasureRules(identity).scrub(data) as typeof data
  if (JSON.stringify(next) === JSON.stringify(data)) {
    // A previous attempt may have committed the new archive but failed to delete its old blob.
    if (entry.url && entry.url !== current.url) {
      erasureBlobPath(entry.url, 'journal-archives')
      await del(entry.url, blobAuth(event))
    }
    return
  }
  const packed = packJournalArchive(next, await gameSecret()),
    updated: JournalArchive = {
      ...current,
      sha256: createHash('sha256').update(packed).digest('hex'),
    }
  if (current.url)
    updated.url = (
      await put(`${blobFolder}journal-archives/${entry.id}.bin`, packed, {
        access: 'public',
        addRandomSuffix: true,
        ...blobAuth(event),
      })
    ).url
  const commit = async () => {
    for (let attempt = 0; attempt < 12; attempt++) {
      const before = await journalArchives(entry.owner)
      const original = before.find((a) => a.id === entry.id)
      if (JSON.stringify(original) !== JSON.stringify(current))
        throw Error('Arkivet er ændret. Genoptag sletningen.')
      const after = before.map((a) => (a.id === entry.id ? updated : a))
      if (redisEnabled) {
        const ok = await redisEval(
          `-- erasure-archive-cas
if (redis.call('HGET',KEYS[1],ARGV[1]) or '[]') ~= ARGV[2] then return 0 end
redis.call('HSET',KEYS[1],ARGV[1],ARGV[3]);return 1`,
          ['economy-journal-archives'],
          [nameKey(entry.owner), JSON.stringify(before), JSON.stringify(after)],
        )
        if (ok !== 1) continue
      } else {
        await storage.setItem(`journal-archive:${entry.id}`, packed.toString('base64'))
        await storage.setItem(
          `economy-journal-archives:${encodeURIComponent(nameKey(entry.owner))}`,
          after,
        )
      }
      return
    }
    throw Error('Arkivet ændres lige nu. Genoptag sletningen.')
  }
  if (redisEnabled) await commit()
  else await withLocalEconomyLock(entry.owner, commit)
  if (current.url) await del(current.url, blobAuth(event))
}
