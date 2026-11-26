import { recordOperation } from '../utils/operations'
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('afterResponse', (event) => {
    const status = getResponseStatus(event)
    if (status < 500 || !event.path.startsWith('/api/')) return
    const path = event.path.split('?')[0]!
    const feature =
      path.includes('push') || path.includes('/cron/crossword')
        ? 'Push'
        : path.includes('backup')
          ? 'Backup'
          : path.includes('upload')
            ? 'Upload'
            : path.includes('crossword')
              ? 'På Tværs'
              : path.includes('market')
                ? 'Aktiemarked'
                : path.includes('/games/')
                  ? 'Spil'
                  : 'System'
    const job = recordOperation(feature, 'error', `Forespørgslen fejlede (${status})`, path)
    if (event.waitUntil) event.waitUntil(job)
    else return job
  })
})
