<script setup lang="ts">
import { marketNumber, marketPercent } from '../../../utils/marketFormat'
const m = useMarket(),
  route = useRoute()
const company = computed(() => m.companies.value.find((c) => c.id === route.params.id))
useHead({ title: computed(() => `${company.value?.name ?? 'Firma'} · Aktiemarked`) })
const holding = computed(() => m.holdings.value.find((h) => h.companyId === company.value?.id))
const side = ref<'buy' | 'sell' | null>(null)
watch(m.tradingEnabled, (enabled) => {
  if (!enabled) side.value = null
})
const chart = computed(() => m.series.value.filter((s) => s.id === company.value?.id))
const owners = computed(() =>
  m.portfolios.value.filter((p) => p.holdings.some((h) => h.companyId === company.value?.id)),
)
const back = computed(() => ({ path: '/marked', query: m.demo.value ? { demo: '1' } : {} }))
</script>
<template>
  <div class="market-page">
    <PageHeader
      title="Firma"
      :back-to="m.demo.value ? '/marked?demo=1' : '/marked'"
      back-label="Tilbage til Aktiemarked"
      ><template #actions><MarketBalance :portfolio-value="m.value.value" /></template></PageHeader
    ><MarketOpening
      hide-open-status
      :opens-at="m.config.value?.opensAt"
      :demo="m.demo.value"
      :quote-at="m.config.value?.quoteAt"
    /><template v-if="company"
      ><section class="market-card">
        <div class="firm-heading">
          <MarketLogo
            :company="company"
            zoomable
          />
          <div>
            <span class="eyebrow">{{ company.ticker }}</span>
            <h1>{{ company.name }}</h1>
          </div>
          <button
            class="favorite-button"
            :disabled="!m.canFavorite(company.id)"
            :aria-pressed="m.favorites.value.includes(company.id)"
            aria-label="Skift favorit"
            @click="m.favorite(company.id)"
          >
            {{ m.favorites.value.includes(company.id) ? '★' : '☆' }}
          </button>
        </div>
        <div class="firm-price">{{ marketNumber(m.price(company.id)) }} 🍌</div>
        <p class="market-subtle">
          {{ m.demo.value ? 'Eksempelkurs' : m.hasOpened.value ? 'Seneste kurs' : 'Startkurs' }}
          <MarketRiskBadge :risk="company.risk" />
        </p>
        <MarketChart
          v-model:range="m.range.value"
          :series="chart"
          :opens-at="m.config.value?.opensAt"
          label="Kursudvikling"
          initial-mode="price"
          price-toggle
        />
        <div
          v-if="m.tradingEnabled.value"
          class="trade-buttons"
        >
          <button
            class="btn"
            @click="side = 'buy'"
          >
            Køb</button
          ><button
            class="chip"
            :disabled="!holding?.quantity"
            @click="side = 'sell'"
          >
            Sælg
          </button>
        </div>
        <p
          v-if="m.tradingEnabled.value"
          class="market-subtle"
        >
          Køb er gebyrfri. Ved salg betaler du 5 % af positiv realiseret gevinst.
        </p>
      </section>
      <section
        v-if="holding"
        class="market-card"
      >
        <h2>Din beholdning</h2>
        <dl class="market-facts">
          <div>
            <dt>Antal</dt>
            <dd>{{ holding.quantity }}</dd>
          </div>
          <div>
            <dt>Gennemsnitlig købskurs</dt>
            <dd>{{ marketNumber(holding.cost / holding.quantity) }} 🍌</dd>
          </div>
          <div>
            <dt>Nuværende værdi</dt>
            <dd>{{ marketNumber(holding.quantity * m.price(company.id)) }} 🍌</dd>
          </div>
          <div>
            <dt>Afkast</dt>
            <dd>
              {{
                marketPercent(((holding.quantity * m.price(company.id)) / holding.cost - 1) * 100)
              }}
            </dd>
          </div>
        </dl>
      </section>
      <section class="market-card">
        <h2>Investorer i {{ company.ticker }}</h2>
        <NuxtLink
          v-for="p in owners"
          :key="p.name"
          class="holding-row"
          :to="{ path: `/marked/portefolje/${encodeURIComponent(p.name)}` }"
          ><span>{{ p.name }}</span
          ><span
            >{{ p.holdings.find((h) => h.companyId === company!.id)?.quantity }} aktier →</span
          ></NuxtLink
        >
        <p
          v-if="!owners.length"
          class="market-subtle"
        >
          Ingen investorer endnu.
        </p>
      </section>
      <MarketPriceAlerts
        :company="company"
        :price="m.price(company.id)"
        :quote-at="m.config.value?.quoteAt"
        :refresh-at="m.config.value?.serverNow"
        :demo="m.demo.value" />
      <MarketOrderDialog
        v-if="side && m.tradingEnabled.value"
        :company="company"
        :price="m.price(company.id)"
        :side="side"
        :owned="holding?.quantity ?? 0"
        :cost="holding?.cost ?? 0"
        :trading-enabled="m.tradingEnabled.value"
        @completed="m.refresh"
        @close="side = null"
    /></template>
    <section
      v-else
      class="market-card"
    >
      <h2>Firmaet findes ikke</h2>
      <NuxtLink :to="back">Tilbage til markedet</NuxtLink>
    </section>
  </div>
</template>
