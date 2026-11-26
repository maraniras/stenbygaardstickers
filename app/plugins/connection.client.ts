export default defineNuxtPlugin((app) => {
  const { online, reads } = useConnectionHealth()
  const update = () => {
    online.value = navigator.onLine
  }
  update()
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
  const original = globalThis.$fetch
  const path = (request: unknown) =>
    typeof request === 'string' && request.startsWith('/api/') && !request.startsWith('/api/admin/')
      ? request.split('?')[0]!
      : null
  const fail = (request: unknown) => {
    const key = path(request)
    if (key) reads.value[key] = { at: reads.value[key]?.at ?? null, failed: true }
  }
  const tracked = original.create({
    onResponse({ request, response, options }) {
      if (options.method && options.method.toUpperCase() !== 'GET') return
      const key = path(request)
      if (key && response.ok) reads.value[key] = { at: Date.now(), failed: false }
    },
    onResponseError({ request, response, options }) {
      if ((!options.method || options.method.toUpperCase() === 'GET') && response.status >= 500)
        fail(request)
    },
    onRequestError({ request, options }) {
      if (!options.method || options.method.toUpperCase() === 'GET') fail(request)
    },
  })
  globalThis.$fetch = tracked
  const cleanup = () => {
    window.removeEventListener('online', update)
    window.removeEventListener('offline', update)
    if (globalThis.$fetch === tracked) globalThis.$fetch = original
  }
  app.vueApp.onUnmount(cleanup)
  if (import.meta.hot) import.meta.hot.dispose(cleanup)
})
