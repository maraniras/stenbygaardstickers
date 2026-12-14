<script setup lang="ts">
import { marketNumber } from '../../../utils/marketFormat'
import { marketPreviewPortfolioPerformance } from '../../../utils/marketPreview'
import { genitive } from '../../../utils/stickers'
const route = useRoute(),
  m = useMarket({ performanceOwner: () => String(route.params.name) })
const investor = computed(() => m.portfolios.value.find((p) => p.name === route.params.name))
const performanceSeries = computed(() =>
  m.demo.value
    ? marketPreviewPortfolioPerformance(investor.value?.holdings ?? [], m.series.value)
    : m.performance.value.series,
)
useHead({ title: computed(() => `${route.params.name} · Portefølje`) })
</script>
<template>
  <div class="market-page">
    <PageHeader
      :title="`${genitive(String(route.params.name))} portefølje`"
      :back-to="m.demo.value ? '/marked?demo=1' : '/marked'"
      back-label="Tilbage til Bananbørsen"
      ><template #actions><MarketBalance :portfolio-value="m.value.value" /></template
    ></PageHeader>
    <MarketOpening
      v-if="m.config.value || m.demo.value || !m.error.value"
      :loading="!m.config.value && !m.demo.value"
      :opens-at="m.config.value?.opensAt"
      :demo="m.demo.value"
      :quote-at="m.config.value?.quoteAt"
      :paused-at="m.config.value?.pausedAt"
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
    <section class="market-card">
      <MarketChart
        v-model:range="m.range.value"
        :series="performanceSeries"
        :opens-at="m.config.value?.opensAt"
        label="Porteføljens afkast"
        performance
      />
      <p class="market-subtle">
        Viser investeringernes afkast. Køb og salg tæller ikke som kursgevinst. Handelsomkostninger
        indgår i afkastet.
      </p>
    </section>
    <section class="market-card">
      <h2>Aktier</h2>
      <NuxtLink
        v-for="h in investor?.holdings ?? []"
        :key="h.companyId"
        class="holding-row"
        :to="{ path: `/marked/firma/${h.companyId}`, query: m.demo.value ? { demo: '1' } : {} }"
        ><span
          >{{ m.companies.value.find((c) => c.id === h.companyId)?.name ?? 'Firma'
          }}<small>{{ h.quantity }} aktier</small></span
        ><span>{{ marketNumber(h.quantity * m.price(h.companyId)) }} 🍌</span></NuxtLink
      >
      <p
        v-if="!investor"
        class="market-subtle"
      >
        Denne bruger har endnu ingen aktier.
      </p>
    </section>
  </div>
</template>
