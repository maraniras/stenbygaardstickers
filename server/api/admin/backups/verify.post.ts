import { restoreBackupToEmptyStore } from '../../../utils/backup-restore'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const backup = await createBackup(),
    isolated = new Map<string, unknown>()
  return restoreBackupToEmptyStore(backup, {
    getKeys: async () => [...isolated.keys()],
    setItem: async (k, v) => {
      isolated.set(k, v)
    },
    getItem: async (k) => isolated.get(k),
  })
})
