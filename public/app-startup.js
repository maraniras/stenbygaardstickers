// Runs before the app bundle, so a failed bundle still leaves a usable recovery button.
;(() => {
  if (document.documentElement.dataset.startupBound) return
  document.documentElement.dataset.startupBound = '1'
  try {
    const choice = localStorage.getItem('stenbygaard-appearance')
    document.documentElement.dataset.appearance = choice === 'dark' ||
      (choice !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'
  } catch {}
  let mounted = false
  let timer
  const revealRetry = () => {
    const retry = document.getElementById('startup-retry')
    if (retry && !mounted) retry.hidden = false
  }
  const startupTimer = setTimeout(revealRetry, 15000)
  window.addEventListener('stenbygaard:mounted', () => {
    mounted = true
    clearTimeout(startupTimer)
  })
  document.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('#startup-reload')) window.location.reload()
  })
  const checkEmptyApp = () => {
    if (!mounted || document.visibilityState !== 'visible' || navigator.onLine === false) return
    if (/^\/(upload|admin)(\/|$)/.test(window.location.pathname)) return
    if (document.querySelector('dialog[open], input:focus, textarea:focus, [contenteditable="true"]:focus')) return
    const root = document.getElementById('__nuxt')
    const content = root && root.querySelector('.content')
    if (root && root.children.length && (!content || content.children.length)) return
    // At most one automatic recovery a minute, including across reloads. If storage is
    // blocked, leave recovery to the visible retry button rather than risk a reload loop.
    try {
      const last = Number(sessionStorage.getItem('stenbygaard-empty-recovery') || 0)
      if (Date.now() - last < 60000) return
      sessionStorage.setItem('stenbygaard-empty-recovery', String(Date.now()))
    } catch { return }
    window.location.reload()
  }
  const resume = () => {
    if (document.visibilityState !== 'visible') return
    clearTimeout(timer)
    timer = setTimeout(checkEmptyApp, 1500)
    if (!mounted) revealRetry()
  }
  document.addEventListener('visibilitychange', resume)
  document.addEventListener('resume', resume)
  window.addEventListener('pageshow', event => { if (event.persisted || mounted) resume() })
})()
