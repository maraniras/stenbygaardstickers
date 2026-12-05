const THEME_OVERRIDE_KEY = 'stenbygaard-admin-theme'
export type ThemeOverride = Theme | 'auto'
const THEME_CHOICES: ThemeOverride[] = ['auto', 'normal', 'paaske', 'halloween', 'jul']

// Sæsontema efter dato med et personligt, lokalt adminvalg. Temaet sættes som data-theme på
// <html> (app.vue), og farver og pynt styres af CSS (main.css + ThemeDecor.vue).
export function useTheme() {
  const { admin, check } = useAdmin()
  const themeOverride = useState<ThemeOverride>('admin-theme', () => {
    try {
      const saved = localStorage.getItem(THEME_OVERRIDE_KEY) as ThemeOverride
      return THEME_CHOICES.includes(saved) ? saved : 'auto'
    } catch {
      return 'auto'
    }
  })
  const theme = useState<Theme>('theme', () => {
    // Fjern et evt. valg fra den gamle midlertidige tema-knap
    try {
      localStorage.removeItem('stenbygaard-theme')
    } catch {}
    return themeForDate()
  })
  if (import.meta.client) {
    let timer: ReturnType<typeof setInterval> | undefined
    const refresh = () => {
      theme.value =
        admin.value && themeOverride.value !== 'auto' ? themeOverride.value : themeForDate()
    }
    watch([admin, themeOverride], refresh)
    onMounted(async () => {
      timer = setInterval(refresh, 30_000)
      document.addEventListener('visibilitychange', refresh)
      window.addEventListener('focus', refresh)
      refresh()
      if (themeOverride.value !== 'auto' && admin.value === null)
        await callOnce('theme-admin-check', check)
    })
    onBeforeUnmount(() => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    })
  }
  function setThemeOverride(value: ThemeOverride) {
    if (!admin.value || !THEME_CHOICES.includes(value)) return
    themeOverride.value = value
    try {
      localStorage.setItem(THEME_OVERRIDE_KEY, value)
    } catch {}
  }
  return { theme, themeOverride, setThemeOverride }
}
