<script setup lang="ts">
import {
  marketNumber,
  marketPercent,
  marketPreviewPortfolioPerformance,
} from '../../../utils/marketPreview'
import { genitive } from '../../../utils/stickers'
import { marketPeriodChange } from '../../../../shared/utils/market'
const route = useRoute(),
  m = useMarket({ performanceOwner: () => String(route.params.name) })
const investor = computed(() => m.portfolios.value.find((p) => p.name === route.params.name))
const performanceSeries = computed(() =>
  m.demo.value
    ? marketPreviewPortfolioPerformance(investor.value?.holdings ?? [], m.series.value)
    : m.performance.value.series,
)
const periodChange = computed(() =>
  marketPeriodChange(performanceSeries.value[0]?.points ?? [], m.range.value),
)
useHead({ title: computed(() => `${route.params.name} · Portefølje`) })
</script>
<template>
  <div class="market-page">
    <PageHeader
      :title="`${genitive(String(route.params.name))} portefølje`"
      :back-to="m.demo.value ? '/marked?demo=1' : '/marked'"
      back-label="Tilbage til Aktiemarked"
    />
    <MarketOpening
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
    <section class="market-card">
      <h2>Porteføljens afkast</h2>
      <p
        v-if="periodChange"
        :class="{ positive: periodChange.percent >= 0, negative: periodChange.percent < 0 }"
      >
        {{ marketPercent(periodChange.percent) }} i den valgte periode
      </p>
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
