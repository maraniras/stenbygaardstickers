<script setup lang="ts">
import { marketNumber, marketPercent } from '../../../utils/marketFormat'
import { MARKET_COMPANY_DESCRIPTIONS } from '../../../utils/marketCompanyDescriptions'
import { marketCompanyOpened } from '../../../../shared/utils/market'
const m = useMarket(),
  route = useRoute()
const company = computed(() => m.companies.value.find((c) => c.id === route.params.id))
const companyOpen = computed(
  () => !!company.value && marketCompanyOpened(company.value, m.now.value),
)
const canTrade = computed(() => companyOpen.value && m.tradingEnabled.value)
watch(canTrade, (enabled) => {
  if (!enabled) side.value = null
})
const description = computed(() =>
  company.value ? MARKET_COMPANY_DESCRIPTIONS[company.value.id] : undefined,
)
useHead({ title: computed(() => `${company.value?.name ?? 'Firma'} · Bananbørsen`) })
const holding = computed(() => m.holdings.value.find((h) => h.companyId === company.value?.id))
const holdingReturn = computed(() => {
  if (!holding.value?.cost || !company.value) return 0
  const percent =
    ((holding.value.quantity * m.price(company.value.id)) / holding.value.cost - 1) * 100
  return Math.abs(percent) < 0.005 ? 0 : percent
})
const side = ref<'buy' | 'sell' | null>(null)
const alarmsOpen = ref(false)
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
      back-label="Tilbage til Bananbørsen"
      ><template #actions><MarketBalance :portfolio-value="m.value.value" /></template></PageHeader
    ><MarketOpening
      v-if="m.config.value || m.demo.value || !m.error.value"
      :loading="!m.config.value && !m.demo.value"
      hide-open-status
      :opens-at="m.config.value?.opensAt"
      :demo="m.demo.value"
      :quote-at="m.config.value?.quoteAt"
      :paused-at="m.config.value?.pausedAt"
    />
    <section
      v-if="m.error.value"
      class="market-card"
    >
      <p role="alert">{{ m.error.value }}</p>
      <button
        type="button"
        class="btn"
        :disabled="m.busy.value"
        @click="m.refresh"
      >
        Prøv igen
      </button>
    </section>
    <template v-if="company && m.canExplore.value"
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
            type="button"
            class="favorite-button alarm-button"
            aria-label="Åbn kursalarmer"
            :disabled="!companyOpen"
            @click="alarmsOpen = true"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path
                d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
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
        <MarketListingBadge
          :company="company"
          :now="m.now.value"
        />
        <p
          v-if="!companyOpen && company.opensAt"
          class="market-subtle"
        >
          Firmaet åbner for handel
          {{
            new Date(company.opensAt).toLocaleString('da-DK', {
              timeZone: 'Europe/Copenhagen',
              dateStyle: 'long',
              timeStyle: 'short',
            })
          }}.
        </p>
        <p class="market-subtle">
          {{
            m.demo.value
              ? 'Eksempelkurs'
              : m.hasOpened.value && companyOpen
                ? 'Seneste kurs'
                : 'Startkurs'
          }}
          <MarketRiskBadge :risk="company.risk" />
        </p>
        <MarketChart
          v-model:range="m.range.value"
          :series="chart"
          :trades="m.account.value?.chartTrades ?? m.account.value?.history ?? []"
          :opens-at="company.opensAt || m.config.value?.opensAt"
          label="Kursudvikling"
          initial-mode="price"
          price-toggle
        />
        <div
          v-if="canTrade"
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
          v-if="canTrade"
          class="market-subtle"
        >
          Køb er gebyrfri. Ved salg betaler du 5 % af positiv realiseret gevinst.
        </p>
      </section>
      <section
        v-if="description"
        class="market-card company-about"
      >
        <h2>Om firmaet</h2>
        <p>{{ description }}</p>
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
            <dd
              class="holding-return"
              :class="{ positive: holdingReturn > 0, negative: holdingReturn < 0 }"
            >
              {{ marketPercent(holdingReturn) }}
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
      <AppDialog
        v-if="alarmsOpen"
        :label="`Kursalarmer · ${company.ticker}`"
        @close="alarmsOpen = false"
      >
        <div class="alarm-dialog">
          <AppCloseButton
            class="alarm-close"
            label="Luk kursalarmer"
            @click="alarmsOpen = false"
          />
          <MarketPriceAlerts
            :company="company"
            :price="m.price(company.id)"
            :quote-at="m.config.value?.quoteAt"
            :refresh-at="m.config.value?.serverNow"
            :demo="m.demo.value"
          />
        </div>
      </AppDialog>
      <MarketOrderDialog
        v-if="side && canTrade"
        :company="company"
        :price="m.price(company.id)"
        :side="side"
        :owned="holding?.quantity ?? 0"
        :cost="holding?.cost ?? 0"
        :trading-enabled="canTrade"
        @completed="m.refresh"
        @close="side = null"
    /></template>
    <section
      v-else-if="!company"
      class="market-card"
    >
      <p
        v-if="m.busy.value || !m.config.value"
        role="status"
      >
        Henter firma…
      </p>
      <template v-else>
        <h2>Firmaet findes ikke</h2>
        <NuxtLink :to="back">Tilbage til Bananbørsen</NuxtLink>
      </template>
    </section>
  </div>
</template>
<style scoped>
.holding-return:not(.positive):not(.negative) {
  color: #fff;
}
.alarm-button svg {
  width: 22px;
  height: 22px;
  display: block;
}
.alarm-button {
  display: grid;
  place-items: center;
}
.alarm-dialog {
  position: relative;
}
.alarm-close {
  position: absolute;
  top: 12px;
  right: 12px;
}
.alarm-dialog :deep(h2) {
  padding-right: 40px;
}
.company-about p {
  margin: 10px 0 0;
  color: var(--muted);
  font-size: 14px;
  line-height: 1.75;
  text-wrap: pretty;
}
</style>
