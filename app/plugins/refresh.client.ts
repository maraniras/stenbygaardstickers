import { refreshVisibleData } from '../utils/refresh'

export default defineNuxtPlugin((app) => {
  const foreground = () => refreshVisibleData(true)
  document.addEventListener('visibilitychange', foreground)
  window.addEventListener('focus', foreground)
  app.hook('page:finish', foreground)
  const timer = setInterval(() => refreshVisibleData(), 15_000)
  if (import.meta.hot)
    import.meta.hot.dispose(() => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', foreground)
      window.removeEventListener('focus', foreground)
    })
})
