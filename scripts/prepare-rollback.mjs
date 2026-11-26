// Offline only: never connects to Redis or writes into an active app store.
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createJiti } from 'jiti'
const [input, output] = process.argv.slice(2)
if (!input || !output)
  throw Error('Brug: node scripts/prepare-rollback.mjs backup.json rollback.json')
if (resolve(input) === resolve(output)) throw Error('Output skal være en anden fil end backuppen.')
const { backupRestoreEntries } = await createJiti(import.meta.url, { fsCache: false }).import(
  '../server/utils/backup-restore.ts',
)
const backup = JSON.parse(await readFile(resolve(input), 'utf8'))
const storage = backupRestoreEntries(backup, 'legacy')
const redisEconomyCommands = Object.entries(backup.economy).map(([name, record]) => [
  'HSET',
  'economy',
  name,
  JSON.stringify(record),
])
await writeFile(
  resolve(output),
  JSON.stringify(
    {
      format: 'stenbygaard-local-restore-v1',
      createdAt: new Date().toISOString(),
      sourceCreatedAt: backup.createdAt,
      storage,
      redisEconomyCommands,
    },
    null,
    2,
  ),
  { flag: 'wx' },
)
console.log('Tilbageførselsdata er gemt. Ingen aktiv database er ændret.')
