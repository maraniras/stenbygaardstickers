import { recoverBackgroundTasks } from '../domains/platform/maintenance'
export default defineNitroPlugin((nitro) => {
  let next = 0,
    pending: Promise<void> | undefined
  nitro.hooks.hook('afterResponse', (event) => {
    if (
      process.env.VERCEL_ENV !== 'production' ||
      Date.now() < next ||
      pending ||
      !event.path.startsWith('/api/')
    )
      return
    next = Date.now() + 60000
    pending = recoverBackgroundTasks()
      .catch(() => {})
      .finally(() => {
        pending = undefined
      })
    if (event.waitUntil) event.waitUntil(pending)
    else return pending
  })
})
