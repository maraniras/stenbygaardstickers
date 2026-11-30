<script setup lang="ts">
import { marketNumber } from '../../../utils/marketPreview'
const route = useRoute(),
  m = useMarket()
const investor = computed(() => m.portfolios.value.find((p) => p.name === route.params.name))
useHead({ title: computed(() => `${route.params.name} · Portefølje`) })
</script>
<template>
  <div class="market-page">
    <PageHeader
      :title="`${route.params.name}s portefølje`"
      :back-to="m.demo.value ? '/marked?demo=1' : '/marked'"
      back-label="Tilbage til Aktiemarked"
    />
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
