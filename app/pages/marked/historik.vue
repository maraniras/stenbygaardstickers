<script setup lang="ts">
import { marketNumber } from '../../utils/marketFormat'
useHead({ title: 'Handelshistorik · Aktiemarked' })
const m = useMarket()
const history = computed(() =>
  [...(m.account.value?.history ?? [])].sort((a, b) => b.at.localeCompare(a.at)),
)
</script>
<template>
  <div class="market-page">
    <PageHeader
      title="Handelshistorik"
      :back-to="m.demo.value ? '/marked?demo=1' : '/marked'"
      back-label="Tilbage til Aktiemarked"
      ><template #actions><MarketBalance :portfolio-value="m.value.value" /></template></PageHeader
    ><MarketOpening
      :opens-at="m.config.value?.opensAt"
      :demo="m.demo.value"
      :quote-at="m.config.value?.quoteAt"
    />
    <MarketTabs v-if="m.demo.value || m.hasOpened.value" />
    <section class="market-card">
      <h2>Dine køb og salg</h2>
      <div
        v-for="t in history"
        :key="t.id"
        class="holding-row"
      >
        <span
          ><b
            >{{ t.side === 'buy' ? 'Køb' : 'Salg' }} ·
            {{ m.companies.value.find((c) => c.id === t.companyId)?.ticker ?? t.companyId }}</b
          ><small
            >{{ t.quantity }} stk. á {{ marketNumber(t.price) }} 🍌 ·
            {{ new Date(t.at).toLocaleString('da-DK') }}</small
          ></span
        ><span
          >{{ marketNumber(t.total) }} 🍌<small>Gebyr {{ marketNumber(t.fee) }} 🍌</small></span
        >
      </div>
      <p
        v-if="!history.length"
        class="market-subtle"
      >
        Du har ingen handler endnu. Dine køb, salg og gebyrer vises her, når du begynder at handle.
      </p>
    </section>
  </div>
</template>
