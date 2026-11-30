<script setup lang="ts">
import { marketNumber, marketPercent } from '../../utils/marketPreview'
import { MARKET_RANGES, marketPeriodChange } from '../../../shared/utils/market'
import { marketHours } from '../../../shared/utils/market-hours'
useHead({ title: 'Aktiemarked · Stenbygaard Stickers' })
const m = useMarket(),
  { walletState: state } = useEconomy(),
  route = useRoute()
const filter = useViewState('market-filter', () => 'all'),
  riskFilter = useViewState('market-risk-filter', () => 'all'),
  search = useViewState('market-search', () => ''),
  sort = useViewState('market-sort', () => 'name')
const query = computed(() => (m.demo.value ? { demo: '1' } : {}))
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
      if (sort.value === 'up') return (m.movement(b.id) ?? 0) - (m.movement(a.id) ?? 0)
      if (sort.value === 'down') return (m.movement(a.id) ?? 0) - (m.movement(b.id) ?? 0)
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
const page = computed(() => (route.query.view === 'companies' ? 'companies' : 'portfolio'))
</script>
<template>
  <div class="market-page">
    <PageHeader
      title="Aktiemarked"
      back-to="/"
      ><template #actions
        ><BananaBalance
          v-if="state"
          :balance="state.wallet.balance" /></template></PageHeader
    ><MarketOpening
      :opens-at="m.config.value?.opensAt"
      :demo="m.demo.value"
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
    <nav
      class="market-tabs"
      aria-label="Aktiemarked"
    >
      <NuxtLink
        :to="{ path: '/marked', query }"
        :class="{ active: page === 'portfolio' }"
        >Overblik</NuxtLink
      ><NuxtLink
        :to="{ path: '/marked', query: { ...query, view: 'companies' } }"
        :class="{ active: page === 'companies' }"
        >Firmaer</NuxtLink
      ><NuxtLink :to="{ path: '/marked/historik', query }">Historik</NuxtLink>
    </nav>
    <template v-if="page === 'portfolio'"
      ><section class="market-card portfolio">
        <span class="eyebrow">{{ m.demo.value ? 'Demoportefølje' : 'Din portefølje' }}</span>
        <div class="portfolio-total">
          <div>
            <h2 :class="{ positive: gain > 0, negative: gain < 0 }">{{ marketPercent(gain) }}</h2>
            <small>Samlet afkast</small>
          </div>
          <span>{{ marketNumber(m.value.value) }} 🍌<small>Aktiernes samlede værdi</small></span>
        </div>
        <p class="market-subtle">
          {{ m.holdings.value.length }} firmaer ·
          {{ marketNumber(m.value.value - m.cost.value) }} 🍌 i urealiseret afkast
        </p>
        <div
          class="portfolio-period"
          aria-live="polite"
        >
          <span>Afkast · {{ periodLabel }}</span>
          <b
            v-if="periodGain"
            :class="{ positive: periodGain.percent > 0, negative: periodGain.percent < 0 }"
            >{{ marketPercent(periodGain.percent) }}</b
          >
          <b v-else>—</b>
        </div>
        <MarketChart
          v-model:range="portfolioRange"
          :series="portfolioSeries"
          :opens-at="m.config.value?.opensAt"
          label="Porteføljens udvikling"
          initial-mode="percent"
          performance
        />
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
              >{{ marketPercent(((h.quantity * m.price(h.companyId)) / h.cost - 1) * 100) }}</small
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
          <option value="up">Største stigninger · 24 t.</option>
          <option value="down">Største fald · 24 t.</option>
          <option value="risk-low">Laveste risiko først</option>
          <option value="risk-high">Højeste risiko først</option>
        </select>
      </div>
      <div
        v-for="c in listed"
        :key="c.id"
        class="company-row"
      >
        <NuxtLink :to="{ path: `/marked/firma/${c.id}`, query }"
          ><MarketLogo :company="c" /><span
            ><b>{{ c.name }}</b
            ><small>{{ c.ticker }}</small
            ><MarketRiskBadge :risk="c.risk" /></span
          ><span class="company-price"
            ><b>{{ marketNumber(m.price(c.id)) }} 🍌</b
            ><small
              v-if="m.movement(c.id) !== null"
              :class="{ positive: m.movement(c.id)! >= 0, negative: m.movement(c.id)! < 0 }"
              >{{ marketPercent(m.movement(c.id)!) }}</small
            ><small v-else>Startkurs · handel lukket</small></span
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
      <p
        v-if="!listed.length"
        class="market-subtle"
      >
        Ingen firmaer matcher.
      </p>
    </section>
  </div>
</template>
