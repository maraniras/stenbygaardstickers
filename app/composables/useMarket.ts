import type {
  MarketAccount,
  MarketSnapshot,
  MarketHolding,
  MarketSeries,
} from '../../shared/types/market'
import {
  marketPreviewPortfolios,
  marketPreviewSeries,
  previewCompanies,
} from '../utils/marketPreview'
import { marketRanges, marketPreopeningPreview } from '../../shared/utils/market'
import { marketHours, marketSessionMovement } from '../../shared/utils/market-hours'
export function useMarket(
  options: { includePortfolios?: boolean; performanceOwner?: () => string } = {},
) {
  const route = useRoute(),
    { name } = useUser()
  const demo = computed(() => import.meta.dev && route.query.demo === '1')
  const storedConfig = useState<MarketSnapshot | null>('market-config', () => null)
  const demoOpening = new Date(Date.now() - 7 * 86400000).toISOString()
  const config = computed<MarketSnapshot | null>(() =>
    demo.value
      ? {
          revision: 0,
          opensAt: demoOpening,
          companies: previewCompanies,
          tradingEnabled: false,
          serverNow: new Date(now.value).toISOString(),
          quoteAt: new Date(now.value).toISOString(),
          prices: {},
        }
      : storedConfig.value,
  )
  const range = useViewState('market-range', () => '7d')
  const performanceOwner = computed(() => options.performanceOwner?.() ?? name.value)
  const savedSeries = useState<MarketSeries[]>('market-series', () => [])
  const daySeries = useState<MarketSeries[]>('market-day-series', () => [])
  const performance = useState<{
    series: MarketSeries[]
    totalReturn: number
    totalAmount?: number
    periodAmount?: number
  }>(
    options.performanceOwner
      ? `market-investor-performance:${performanceOwner.value}`
      : 'market-performance',
    () => ({ series: [], totalReturn: 0 }),
  )
  const account = useState<MarketAccount | null>('market-account', () => null)
  const portfolios = useState<{ name: string; holdings: MarketHolding[] }[]>(
    'market-portfolios',
    () => [],
  )
  const busy = useState('market-loading', () => false),
    error = useState('market-error', () => '')
  const now = useState('market-now', () => Date.now())
  const tradingClock = ref(Date.now())
  const demoFavorites = useState<string[]>('market-demo-favorites', () => [])
  const companies = computed(() => config.value?.companies ?? [])
  const series = computed(() =>
    demo.value ? marketPreviewSeries(companies.value, now.value) : savedSeries.value,
  )
  const tradingEnabled = computed(
    () => !demo.value && !!config.value?.tradingEnabled && marketHours(tradingClock.value).open,
  )
  const hasOpened = computed(() => !!config.value?.quoteAt)
  const preopeningPreview = computed(() =>
    marketPreopeningPreview(config.value?.opensAt, tradingClock.value),
  )
  const canExplore = computed(() => demo.value || hasOpened.value || preopeningPreview.value)
  const holdings = computed(() =>
    demo.value
      ? companies.value.slice(0, 3).map((c, i) => ({
          companyId: c.id,
          quantity: [20, 10, 5][i]!,
          cost: c.initialPrice * [20, 10, 5][i]!,
        }))
      : (account.value?.holdings ?? []),
  )
  const favorites = computed(() =>
    demo.value ? demoFavorites.value : (account.value?.favorites ?? []),
  )
  const price = (id: string) =>
    !demo.value && config.value?.prices?.[id] !== undefined
      ? config.value.prices[id]!
      : Math.round(
          (series.value.find((s) => s.id === id)?.points.at(-1)?.value ??
            companies.value.find((c) => c.id === id)?.initialPrice ??
            0) * 100,
        ) / 100
  const canFavorite = (id: string) =>
    demo.value || !!config.value?.companies.some((c) => c.id === id)
  const movement = (id: string) => {
    const points = (demo.value ? series.value : daySeries.value).find((s) => s.id === id)?.points
    if (!points?.length) return null
    const last = points.at(-1)!,
      first = points.find((p) => p.at >= last.at - 86400000)!
    return (last.value / first.value - 1) * 100
  }
  const sessionMovement = (id: string) =>
    marketSessionMovement(
      (demo.value ? series.value : daySeries.value).find((s) => s.id === id)?.points ?? [],
      tradingClock.value,
    )
  const value = computed(() =>
    holdings.value.reduce((sum, h) => sum + h.quantity * price(h.companyId), 0),
  )
  const cost = computed(() => holdings.value.reduce((sum, h) => sum + h.cost, 0))
  async function loadHistory() {
    if (demo.value) return
    if (options.includePortfolios === false) return
    if (!hasOpened.value) {
      savedSeries.value = []
      return
    }
    const owner = name.value,
      target = performanceOwner.value,
      requested = range.value,
      token = userToken()
    const [history, daily, p] = await Promise.all([
      $fetch<MarketSeries[]>('/api/market/history', { query: { range: requested } }),
      requested === '24h'
        ? Promise.resolve(null)
        : $fetch<MarketSeries[]>('/api/market/history', { query: { range: '24h' } }),
      target
        ? $fetch<typeof performance.value>('/api/market/performance', {
            query: { range: requested, ...(options.performanceOwner ? { name: target } : {}) },
            headers: { 'x-user-token': token },
          })
        : Promise.resolve(null),
    ])
    if (
      demo.value ||
      range.value !== requested ||
      owner !== name.value ||
      target !== performanceOwner.value ||
      token !== userToken()
    )
      return
    savedSeries.value = history
    daySeries.value = daily ?? history
    if (p) performance.value = p
  }
  async function refresh() {
    if (demo.value) return
    if (busy.value) return
    busy.value = true
    error.value = ''
    const owner = name.value
    try {
      const snapshot = await $fetch<MarketSnapshot>('/api/market')
      if (demo.value) return
      storedConfig.value = snapshot
      if (!marketRanges(snapshot.opensAt).some((r) => r.id === range.value)) range.value = '7d'
      now.value = Date.now()
      const [a, p] = await Promise.all([
        owner
          ? $fetch<MarketAccount>('/api/market/account', {
              headers: { 'x-user-token': userToken() },
            })
          : Promise.resolve(null),
        options.includePortfolios === false
          ? Promise.resolve(null)
          : $fetch<typeof portfolios.value>('/api/market/portfolios'),
      ])
      if (demo.value) return
      if (owner === name.value) account.value = a
      if (p) portfolios.value = p
      await loadHistory()
    } catch (err: any) {
      error.value = err?.data?.statusMessage || 'Kunne ikke hente Bananbørsen. Prøv igen.'
    } finally {
      busy.value = false
      if (owner !== name.value) queueMicrotask(refresh)
    }
  }
  async function favorite(id: string) {
    if (!canFavorite(id)) return
    const ids = favorites.value.includes(id)
      ? favorites.value.filter((x) => x !== id)
      : [...favorites.value, id]
    if (demo.value) {
      demoFavorites.value = ids
      return
    }
    if (!name.value) {
      error.value = 'Log ind for at gemme favoritter'
      return
    }
    const owner = name.value
    try {
      const result = await $fetch<{ favorites: string[] }>('/api/market/favorites', {
        method: 'PUT',
        headers: { 'x-user-token': userToken() },
        body: { ids },
      })
      if (owner === name.value && account.value) account.value.favorites = result.favorites
    } catch (err: any) {
      error.value = err?.data?.statusMessage || 'Kunne ikke gemme favoritten'
    }
  }
  watch(name, () => {
    if (demo.value) return
    account.value = null
    performance.value = { series: [], totalReturn: 0 }
    void refresh()
  })
  if (options.performanceOwner)
    watch(performanceOwner, () => {
      if (demo.value) return
      performance.value = { series: [], totalReturn: 0 }
      void loadHistory().catch(() => {
        error.value = 'Grafen kunne ikke hentes. Prøv igen.'
      })
    })
  onMounted(refresh)
  watch(range, () => {
    void loadHistory().catch(() => {
      error.value = 'Grafen kunne ikke hentes. Prøv igen.'
    })
  })
  let poll: ReturnType<typeof setInterval> | undefined
  let clockTimer: ReturnType<typeof setInterval> | undefined
  watch(
    () => `${marketHours(tradingClock.value).open}:${preopeningPreview.value}`,
    () => {
      void refresh()
    },
  )
  const visibleRefresh = () => {
    now.value = Date.now()
    if (document.visibilityState === 'visible') void refresh()
  }
  onMounted(() => {
    poll = setInterval(visibleRefresh, 60000)
    clockTimer = setInterval(() => {
      tradingClock.value = Date.now()
    }, 1000)
    document.addEventListener('visibilitychange', visibleRefresh)
  })
  onBeforeUnmount(() => {
    clearInterval(poll)
    clearInterval(clockTimer)
    document.removeEventListener('visibilitychange', visibleRefresh)
  })
  return {
    demo,
    config,
    account: computed(() => (demo.value ? null : account.value)),
    portfolios: computed(() =>
      demo.value ? marketPreviewPortfolios(companies.value) : portfolios.value,
    ),
    busy,
    error,
    now,
    companies,
    series,
    holdings,
    favorites,
    price,
    movement,
    sessionMovement,
    value,
    cost,
    refresh,
    favorite,
    canFavorite,
    range,
    performance: computed(() =>
      demo.value
        ? { series: [], totalReturn: 0, totalAmount: 0, periodAmount: 0 }
        : performance.value,
    ),
    tradingEnabled,
    hasOpened,
    preopeningPreview,
    canExplore,
  }
}
