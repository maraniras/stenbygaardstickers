<script setup lang="ts">
import type { MarketSeries } from '../../../shared/types/market'
import {
  MARKET_INDICES,
  marketIndexSeries,
  marketComparisonSeries,
} from '../../../shared/utils/market-comparison'
import { marketNumber, marketPercent } from '../../utils/marketFormat'
import { MARKET_RANGES, marketPeriodChange } from '../../../shared/utils/market'
import { marketHours } from '../../../shared/utils/market-hours'
useHead({ title: 'Bananbørsen · Stenbygaard Stickers' })
const m = useMarket(),
  route = useRoute()
const launchPreview = computed(() =>
  import.meta.dev && ['soon', 'countdown', 'preopening'].includes(String(route.query.launchPreview))
    ? String(route.query.launchPreview)
    : '',
)
const previewOpening = new Date(marketHours().nextOpensAt + 3 * 86400000).toISOString()
const previewBrowsingOpening = new Date(marketHours().nextOpensAt).toISOString()
const filter = useViewState('market-filter', () => 'all'),
  riskFilter = useViewState('market-risk-filter', () => 'all'),
  search = useViewState('market-search', () => ''),
  sort = useViewState('market-sort', () => 'name')
const query = computed(() => (m.demo.value ? { demo: '1' } : {}))
const activeFilters = computed(() => [
  ...(search.value.trim() ? [{ id: 'search', label: `Søg: ${search.value.trim()}` }] : []),
  ...(filter.value === 'favorites' ? [{ id: 'favorites', label: 'Favoritter' }] : []),
  ...(riskFilter.value !== 'all'
    ? [
        {
          id: 'risk',
          label:
            (
              { low: 'Lav risiko', medium: 'Mellem risiko', high: 'Høj risiko' } as Record<
                string,
                string
              >
            )[riskFilter.value] ?? riskFilter.value,
        },
      ]
    : []),
])
function removeFilter(id: string) {
  if (id === 'search') search.value = ''
  if (id === 'favorites') filter.value = 'all'
  if (id === 'risk') riskFilter.value = 'all'
}
function resetFilters() {
  search.value = ''
  filter.value = 'all'
  riskFilter.value = 'all'
}
const sessionLabel = computed(() =>
  marketHours(m.now.value).open ? 'i dag' : 'seneste handelsdag',
)
const portfolioSeries = computed(() =>
  m.demo.value
    ? [
        {
          id: 'portfolio',
          name: 'Din portefølje',
          points: m.series.value[0]!.points.map((p, i) => ({
            at: p.at,
            value: m.holdings.value.reduce(
              (sum, h) =>
                sum +
                h.quantity *
                  (m.series.value.find((s) => s.id === h.companyId)?.points[i]?.value ?? 0),
              0,
            ),
          })),
        },
      ]
    : m.performance.value.series,
)
const comparison = useViewState('market-portfolio-comparison', () => '')
const comparisonCompanies = computed(() =>
  [...m.companies.value].sort((a, b) => a.name.localeCompare(b.name, 'da')),
)
const { name: currentInvestor } = useUser()
const comparisonInvestors = computed(() =>
  m.portfolios.value
    .filter(
      (p) => p.name.toLocaleLowerCase('da') !== currentInvestor.value?.toLocaleLowerCase('da'),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'da')),
)
const comparisonInvestorNames = computed(() =>
  comparisonInvestors.value.map((p) => p.name).join('\0'),
)
const indices = computed(() => marketIndexSeries(m.companies.value, m.series.value))
const investorSeries = ref<MarketSeries>()
const comparisonLoading = ref(false)
const comparisonError = ref('')
watch(
  [comparison, m.range, m.now, currentInvestor, m.demo, comparisonInvestorNames],
  async (_value, _old, onCleanup) => {
    let stale = false
    onCleanup(() => {
      stale = true
    })
    investorSeries.value = undefined
    comparisonLoading.value = false
    comparisonError.value = ''
    if (!comparison.value.startsWith('investor:')) return
    const name = comparison.value.slice('investor:'.length)
    if (!comparisonInvestors.value.some((p) => p.name === name)) return
    comparisonLoading.value = true
    try {
      if (m.demo.value) {
        const portfolio = m.portfolios.value.find((p) => p.name === name)!
        investorSeries.value = {
          id: comparison.value,
          name,
          points: (m.series.value[0]?.points ?? []).map((point) => ({
            at: point.at,
            value: portfolio.holdings.reduce(
              (sum, h) =>
                sum +
                h.quantity *
                  (m.series.value
                    .find((s) => s.id === h.companyId)
                    ?.points.find((p) => p.at === point.at)?.value ?? 0),
              0,
            ),
          })),
        }
      } else {
        const response = await $fetch<{ series: MarketSeries[] }>('/api/market/performance', {
          query: { name, range: m.range.value },
          timeout: 15000,
          retry: 0,
        })
        if (stale) return
        const series = response.series[0]
        if (series?.points.length) investorSeries.value = { ...series, id: comparison.value, name }
        else comparisonError.value = 'Investoren har endnu ingen afkastdata i perioden.'
      }
    } catch {
      if (!stale) comparisonError.value = 'Sammenligningen kunne ikke hentes. Prøv at vælge igen.'
    } finally {
      if (!stale) comparisonLoading.value = false
    }
  },
  { immediate: true },
)
const portfolioChartSeries = computed(() => {
  const other = comparison.value.startsWith('investor:')
    ? investorSeries.value
    : [...m.series.value, ...indices.value].find((s) => s.id === comparison.value)
  return marketComparisonSeries(portfolioSeries.value, other)
})
const riskOrder = { low: 0, medium: 1, high: 2 } as const
const listed = computed(() =>
  m.companies.value
    .filter(
      (c) =>
        (filter.value !== 'favorites' || m.favorites.value.includes(c.id)) &&
        (riskFilter.value === 'all' || c.risk === riskFilter.value) &&
        `${c.name} ${c.ticker}`
          .toLocaleLowerCase('da')
          .includes(search.value.toLocaleLowerCase('da')),
    )
    .sort((a, b) => {
      const byName = a.name.localeCompare(b.name, 'da')
      if (sort.value === 'risk-low') return riskOrder[a.risk] - riskOrder[b.risk] || byName
      if (sort.value === 'risk-high') return riskOrder[b.risk] - riskOrder[a.risk] || byName
      if (sort.value === 'up')
        return (m.sessionMovement(b.id) ?? 0) - (m.sessionMovement(a.id) ?? 0)
      if (sort.value === 'down')
        return (m.sessionMovement(a.id) ?? 0) - (m.sessionMovement(b.id) ?? 0)
      return byName
    }),
)
const movers = computed(() => {
  const sorted = [...m.companies.value].sort(
    (a, b) => (m.sessionMovement(b.id) ?? 0) - (m.sessionMovement(a.id) ?? 0),
  )
  return [
    ...sorted.filter((c) => (m.sessionMovement(c.id) ?? 0) > 0).slice(0, 2),
    ...sorted
      .filter((c) => (m.sessionMovement(c.id) ?? 0) < 0)
      .slice(-2)
      .reverse(),
  ]
})
const gain = computed(() =>
  m.demo.value
    ? m.cost.value > 0
      ? (m.value.value / m.cost.value - 1) * 100
      : 0
    : m.performance.value.totalReturn,
)
const portfolioRange = m.range
const periodLabel = computed(
  () => MARKET_RANGES.find((r) => r.id === portfolioRange.value)?.label ?? '7 dage',
)
const periodGain = computed(() =>
  marketPeriodChange(portfolioSeries.value[0]?.points ?? [], portfolioRange.value),
)
const gainAmount = computed(() =>
  m.demo.value ? m.value.value - m.cost.value : (m.performance.value.totalAmount ?? 0),
)
const periodAmount = computed(() =>
  m.demo.value
    ? periodGain.value
      ? m.value.value - m.value.value / (1 + periodGain.value.percent / 100)
      : 0
    : (m.performance.value.periodAmount ?? 0),
)
const signedBananas = (amount: number) =>
  `${amount >= 0.005 ? '+' : ''}${marketNumber(Math.abs(amount) < 0.005 ? 0 : amount)} 🍌`
const page = computed(() => (route.query.view === 'companies' ? 'companies' : 'portfolio'))
</script>
<template>
  <div class="market-page">
    <PageHeader
      title="Bananbørsen"
      back-to="/"
      ><template #actions><MarketBalance :portfolio-value="m.value.value" /></template></PageHeader
    ><MarketOpening
      v-if="m.config.value || m.demo.value || !m.error.value || launchPreview"
      :loading="!m.config.value && !m.demo.value && !launchPreview"
      :opens-at="
        launchPreview
          ? launchPreview === 'preopening'
            ? previewBrowsingOpening
            : launchPreview === 'countdown'
              ? previewOpening
              : null
          : m.config.value?.opensAt
      "
      :demo="m.demo.value"
      :quote-at="launchPreview ? null : m.config.value?.quoteAt"
      :paused-at="launchPreview ? null : m.config.value?.pausedAt"
    />
    <p
      v-if="m.error.value"
      class="err"
      role="alert"
    >
      {{ m.error.value }}
      <button
        class="chip"
        @click="m.refresh"
      >
        Prøv igen
      </button>
    </p>
    <template v-if="!launchPreview && m.canExplore.value">
      <MarketTabs />
      <MarketWelcome />
      <MarketEmptyState
        v-if="!m.busy.value && !m.error.value && !m.holdings.value.length && page === 'portfolio'"
        title="Du har ingen aktier lige nu"
        description="Udforsk firmaerne, se deres risiko og vælg, hvor du vil investere. Du kan købe på firmasiden, når Bananbørsen er åben."
      >
        <NuxtLink
          class="btn"
          :to="{ path: '/marked', query: { ...query, view: 'companies' } }"
          >Udforsk firmaer</NuxtLink
        >
      </MarketEmptyState>
      <template v-if="page === 'portfolio'"
        ><section class="market-card portfolio">
          <span class="eyebrow">{{ m.demo.value ? 'Demoportefølje' : 'Din portefølje' }}</span>
          <div class="portfolio-total">
            <div>
              <h2 :class="{ positive: gain > 0, negative: gain < 0 }">{{ marketPercent(gain) }}</h2>
              <small>Samlet afkast</small>
            </div>
            <span
              >{{ marketNumber(m.value.value) }} 🍌
              <span
                class="return-bananas"
                :class="{ positive: gainAmount > 0, negative: gainAmount < 0 }"
                >{{ signedBananas(gainAmount) }}</span
              >
              <small>Aktiernes samlede værdi</small>
            </span>
          </div>
          <p class="market-subtle">{{ m.holdings.value.length }} firmaer</p>
          <div
            class="portfolio-period"
            aria-live="polite"
          >
            <span>Afkast · {{ periodLabel }}</span>
            <b
              v-if="periodGain"
              :class="{ positive: periodGain.percent > 0, negative: periodGain.percent < 0 }"
              >{{ marketPercent(periodGain.percent)
              }}<small
                class="period-bananas"
                :class="{ positive: periodAmount > 0, negative: periodAmount < 0 }"
                >{{ signedBananas(periodAmount) }}</small
              ></b
            >
            <b v-else>—</b>
          </div>
          <MarketChart
            v-model:range="portfolioRange"
            :series="portfolioChartSeries"
            :opens-at="m.config.value?.opensAt"
            label="Porteføljens udvikling"
            initial-mode="percent"
            performance
          />
          <label class="portfolio-comparison">
            <span>Sammenlign med</span>
            <select v-model="comparison">
              <option value="">Ingen – kun min portefølje</option>
              <optgroup label="Indeks">
                <option
                  v-for="index in MARKET_INDICES"
                  :key="index.id"
                  :value="index.id"
                >
                  {{ index.name }}
                </option>
              </optgroup>
              <optgroup
                v-if="comparisonInvestors.length"
                label="Investorer"
              >
                <option
                  v-for="investor in comparisonInvestors"
                  :key="investor.name"
                  :value="'investor:' + investor.name"
                >
                  {{ investor.name }}
                </option>
              </optgroup>
              <optgroup label="Firmaer">
                <option
                  v-for="c in comparisonCompanies"
                  :key="c.id"
                  :value="c.id"
                >
                  {{ c.name }} ({{ c.ticker }})
                </option>
              </optgroup>
            </select>
          </label>
          <p
            v-if="comparisonLoading"
            class="comparison-note"
            role="status"
          >
            Henter investorens afkast…
          </p>
          <p
            v-else-if="comparisonError"
            class="comparison-note"
            role="status"
          >
            {{ comparisonError }}
          </p>
          <p
            v-else-if="comparison.startsWith('index:')"
            class="comparison-note"
          >
            Et lige stort startbeløb i hvert firma. Nye firmaer medregnes fra deres børsåbning uden
            et kunstigt kurshop. Indekset er kun til sammenligning.
          </p>
        </section>
        <section
          v-if="m.holdings.value.length"
          class="market-card"
        >
          <h2>Dine aktier</h2>
          <NuxtLink
            v-for="h in m.holdings.value"
            :key="h.companyId"
            class="holding-row"
            :to="{ path: `/marked/firma/${h.companyId}`, query }"
            ><span
              >{{ m.companies.value.find((c) => c.id === h.companyId)?.ticker
              }}<small
                >{{ h.quantity }} aktier · snit {{ marketNumber(h.cost / h.quantity) }} 🍌</small
              ></span
            ><span
              >{{ marketNumber(h.quantity * m.price(h.companyId)) }} 🍌<small
                :class="{
                  positive: h.quantity * m.price(h.companyId) >= h.cost,
                  negative: h.quantity * m.price(h.companyId) < h.cost,
                }"
                >{{
                  marketPercent(((h.quantity * m.price(h.companyId)) / h.cost - 1) * 100)
                }}</small
              ></span
            ></NuxtLink
          >
        </section>
        <section
          v-if="movers.length"
          class="market-card"
        >
          <h2>Største bevægelser · {{ sessionLabel }}</h2>
          <div class="mover-grid">
            <NuxtLink
              v-for="c in movers"
              :key="c.id"
              :to="{ path: `/marked/firma/${c.id}`, query }"
              ><div class="mover-heading">
                <b>{{ c.ticker }}</b
                ><MarketLogo :company="c" />
              </div>
              <MarketRiskBadge :risk="c.risk" />
              <span class="mover-name">{{ c.name }}</span
              ><span
                class="mover-change"
                :class="{
                  positive: (m.sessionMovement(c.id) ?? 0) >= 0,
                  negative: (m.sessionMovement(c.id) ?? 0) < 0,
                }"
                >{{ marketPercent(m.sessionMovement(c.id) ?? 0) }}</span
              ></NuxtLink
            >
          </div>
        </section>
        <section class="market-card">
          <MarketChart
            v-model:range="m.range.value"
            :series="m.series.value"
            :opens-at="m.config.value?.opensAt"
            label="Alle firmaer"
            initial-mode="indexed"
          />
        </section>
        <section class="market-card">
          <h2>Investorernes porteføljer</h2>
          <NuxtLink
            v-for="p in m.portfolios.value"
            :key="p.name"
            class="holding-row"
            :to="{ path: `/marked/portefolje/${encodeURIComponent(p.name)}`, query }"
            ><span>{{ p.name }}</span
            ><span>{{ p.holdings.length }} firmaer →</span></NuxtLink
          >
          <p
            v-if="!m.portfolios.value.length"
            class="market-subtle"
          >
            Her vises investorer, når de ejer aktier.
          </p>
        </section></template
      >
      <section class="market-card">
        <div class="company-list-heading">
          <h2>{{ page === 'companies' ? 'Alle firmaer' : 'Udforsk firmaerne' }}</h2>
          <span>{{ listed.length }} / {{ m.companies.value.length }} firmaer</span>
        </div>
        <input
          v-model="search"
          class="market-search"
          type="search"
          placeholder="Søg firma eller ticker"
          aria-label="Søg firma eller ticker"
        />
        <div class="company-controls">
          <button
            :aria-pressed="filter === 'all'"
            class="chip"
            @click="filter = 'all'"
          >
            Alle</button
          ><button
            :aria-pressed="filter === 'favorites'"
            class="chip"
            @click="filter = 'favorites'"
          >
            ★ Favoritter</button
          ><select
            v-model="riskFilter"
            aria-label="Filtrér firmaer efter risiko"
          >
            <option value="all">Alle risici</option>
            <option value="high">Høj risiko</option>
            <option value="medium">Mellem risiko</option>
            <option value="low">Lav risiko</option>
          </select>
          <select
            v-model="sort"
            aria-label="Sortér firmaer"
          >
            <option value="name">Navn</option>
            <option value="up">Største stigninger · i dag</option>
            <option value="down">Største fald · i dag</option>
            <option value="risk-low">Laveste risiko først</option>
            <option value="risk-high">Højeste risiko først</option>
          </select>
        </div>
        <ActiveFilters
          :filters="activeFilters"
          @remove="removeFilter"
          @reset="resetFilters"
        />
        <div
          v-for="c in listed"
          :key="c.id"
          class="company-row"
        >
          <NuxtLink :to="{ path: `/marked/firma/${c.id}`, query }"
            ><MarketLogo :company="c" /><b class="company-name">{{ c.name }}</b
            ><span class="company-details"
              ><small>{{ c.ticker }}</small
              ><MarketRiskBadge :risk="c.risk" /><MarketListingBadge
                :company="c"
                :now="m.now.value" /></span
            ><span class="company-price"
              ><b>{{ marketNumber(m.price(c.id)) }} 🍌</b
              ><small
                v-if="m.sessionMovement(c.id) !== null"
                :class="{
                  positive: m.sessionMovement(c.id)! >= 0,
                  negative: m.sessionMovement(c.id)! < 0,
                }"
                >{{ marketPercent(m.sessionMovement(c.id)!) }}</small
              ><small v-else>Lukket</small></span
            ></NuxtLink
          ><button
            class="favorite-button"
            :disabled="!m.canFavorite(c.id)"
            :aria-label="`${m.favorites.value.includes(c.id) ? 'Fjern' : 'Tilføj'} ${c.name} ${m.favorites.value.includes(c.id) ? 'fra' : 'til'} favoritter`"
            :aria-pressed="m.favorites.value.includes(c.id)"
            @click="m.favorite(c.id)"
          >
            {{ m.favorites.value.includes(c.id) ? '★' : '☆' }}
          </button>
        </div>
        <MarketEmptyState
          v-if="!listed.length && !m.busy.value && !m.error.value"
          :title="
            filter === 'favorites' && !m.favorites.value.length
              ? 'Dine favoritter starter her'
              : 'Ingen firmaer matcher'
          "
          :description="
            filter === 'favorites' && !m.favorites.value.length
              ? 'Tryk på stjernen ved et firma for at samle dine favoritter her.'
              : 'Prøv en anden søgning, eller fjern filtrene for at se alle firmaer.'
          "
        >
          <button
            type="button"
            class="chip"
            @click="resetFilters"
          >
            Vis alle firmaer
          </button>
        </MarketEmptyState>
      </section>
    </template>
  </div>
</template>

<style scoped>
.comparison-note {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
  margin: 8px 0 0;
}
</style>
