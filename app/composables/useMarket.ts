import type { MarketAccount, MarketConfig, MarketHolding } from '../../shared/types/market'
import { marketPreviewSeries, previewCompanies } from '../utils/marketPreview'
export function useMarket(options: { includePortfolios?: boolean } = {}) {
  const route = useRoute(),
    { name } = useUser()
  const demo = computed(() => import.meta.dev && route.query.demo === '1')
  const config = useState<MarketConfig | null>('market-config', () => null)
  const account = useState<MarketAccount | null>('market-account', () => null)
  const portfolios = useState<{ name: string; holdings: MarketHolding[] }[]>(
    'market-portfolios',
    () => [],
  )
  const busy = useState('market-loading', () => false),
    error = useState('market-error', () => '')
  const now = useState('market-now', () => Date.now())
  const demoFavorites = useState<string[]>('market-demo-favorites', () => [])
  const companies = computed(() =>
    config.value?.companies.length ? config.value.companies : previewCompanies,
  )
  const series = computed(() => (demo.value ? marketPreviewSeries(companies.value, now.value) : []))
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
    Math.round(
      (series.value.find((s) => s.id === id)?.points.at(-1)?.value ??
        companies.value.find((c) => c.id === id)?.initialPrice ??
        0) * 100,
    ) / 100
  const canFavorite = (id: string) =>
    demo.value || !!config.value?.companies.some((c) => c.id === id)
  const movement = (id: string) => {
    const points = series.value.find((s) => s.id === id)?.points
    if (!points?.length) return null
    const last = points.at(-1)!,
      first = points.find((p) => p.at >= last.at - 86400000)!
    return (last.value / first.value - 1) * 100
  }
  const value = computed(() =>
    holdings.value.reduce((sum, h) => sum + h.quantity * price(h.companyId), 0),
  )
  const cost = computed(() => holdings.value.reduce((sum, h) => sum + h.cost, 0))
  async function refresh() {
    if (busy.value) return
    busy.value = true
    error.value = ''
    const owner = name.value
    try {
      config.value = await $fetch<MarketConfig>('/api/market')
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
      if (owner === name.value) account.value = a
      if (p) portfolios.value = p
    } catch (err: any) {
      error.value = err?.data?.statusMessage || 'Kunne ikke hente aktiemarkedet. Prøv igen.'
    } finally {
      busy.value = false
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
    account.value = null
    void refresh()
  })
  onMounted(refresh)
  return {
    demo,
    config,
    account,
    portfolios,
    busy,
    error,
    now,
    companies,
    series,
    holdings,
    favorites,
    price,
    movement,
    value,
    cost,
    refresh,
    favorite,
    canFavorite,
  }
}
