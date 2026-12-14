<script setup lang="ts">
import { marketNumber } from '../../utils/marketFormat'
import { appDateKey, filterTrades } from '../../../shared/utils/list-filters'
useHead({ title: 'Handelshistorik · Bananbørsen' })
const m = useMarket()
const { name } = useUser()
const filters = useViewState(
  () => `trades:${name.value ?? ''}`,
  () => ({ company: '', side: 'all', from: '', to: '' }),
)
const history = computed(() => filterTrades(m.account.value?.history ?? [], filters.value))
const companies = computed(() =>
  [...new Set((m.account.value?.history ?? []).map((t) => t.companyId))].map((id) => ({
    id,
    name: m.companies.value.find((c) => c.id === id)?.name ?? id,
  })),
)
const groups = computed(() =>
  [...new Set(history.value.map((t) => appDateKey(t.at)))].map((date) => ({
    date,
    trades: history.value.filter((t) => appDateKey(t.at) === date),
  })),
)
const hasFilters = computed(
  () =>
    !!(
      filters.value.company ||
      filters.value.side !== 'all' ||
      filters.value.from ||
      filters.value.to
    ),
)
function reset() {
  filters.value = { company: '', side: 'all', from: '', to: '' }
}
</script>
<template>
  <div class="market-page">
    <PageHeader
      title="Handelshistorik"
      :back-to="m.demo.value ? '/marked?demo=1' : '/marked'"
      back-label="Tilbage til Bananbørsen"
      ><template #actions><MarketBalance :portfolio-value="m.value.value" /></template></PageHeader
    ><MarketOpening
      v-if="m.config.value || m.demo.value || !m.error.value"
      :loading="!m.config.value && !m.demo.value"
      :opens-at="m.config.value?.opensAt"
      :demo="m.demo.value"
      :quote-at="m.config.value?.quoteAt"
      :paused-at="m.config.value?.pausedAt"
    />
    <MarketTabs v-if="m.canExplore.value" />
    <section class="market-card">
      <h2>Dine køb og salg</h2>
      <div class="history-filters">
        <label
          >Firma<select v-model="filters.company">
            <option value="">Alle firmaer</option>
            <option
              v-for="c in companies"
              :key="c.id"
              :value="c.id"
            >
              {{ c.name }}
            </option>
          </select></label
        >
        <label
          >Handel<select v-model="filters.side">
            <option value="all">Køb og salg</option>
            <option value="buy">Køb</option>
            <option value="sell">Salg</option>
          </select></label
        >
        <label
          >Fra<input
            v-model="filters.from"
            type="date"
            :max="filters.to || undefined"
        /></label>
        <label
          >Til<input
            v-model="filters.to"
            type="date"
            :min="filters.from || undefined"
        /></label>
      </div>
      <button
        v-if="hasFilters"
        class="chip"
        @click="reset"
      >
        Nulstil filtre
      </button>
      <p
        v-if="filters.from && filters.to && filters.from > filters.to"
        role="alert"
      >
        Slutdatoen skal ligge efter startdatoen.
      </p>
      <LoadingCards
        v-if="m.busy.value && !m.account.value"
        label="Henter handelshistorik…"
      />
      <section
        v-for="group in groups"
        :key="group.date"
      >
        <h3>
          {{
            new Date(group.date + 'T12:00:00Z').toLocaleDateString('da-DK', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })
          }}
        </h3>
        <div
          v-for="t in group.trades"
          :key="t.id"
          class="holding-row"
        >
          <span
            ><b
              >{{ t.side === 'buy' ? 'Køb' : 'Salg' }} ·
              <NuxtLink
                :to="{
                  path: `/marked/firma/${t.companyId}`,
                  query: m.demo.value ? { demo: '1' } : {},
                }"
                >{{
                  m.companies.value.find((c) => c.id === t.companyId)?.ticker ?? t.companyId
                }}</NuxtLink
              ></b
            ><small
              >{{ t.quantity }} stk. á {{ marketNumber(t.price) }} 🍌 ·
              {{ new Date(t.at).toLocaleString('da-DK') }}</small
            ></span
          ><span
            >{{ marketNumber(t.total) }} 🍌<small>Gebyr {{ marketNumber(t.fee) }} 🍌</small></span
          >
        </div>
      </section>
      <MarketEmptyState
        v-if="!history.length && !m.busy.value && !m.error.value"
        :title="
          !name && !m.demo.value
            ? 'Din handelshistorik'
            : hasFilters
              ? 'Ingen handler matcher filtrene'
              : 'Din første handel venter'
        "
        :description="
          !name && !m.demo.value
            ? 'Log ind for at se dine køb, salg og gebyrer.'
            : hasFilters
              ? 'Prøv andre datoer eller nulstil filtrene for at se dine handler.'
              : 'Når du handler, samler vi køb, salg og gebyrer her. Find først et firma, du vil følge.'
        "
      >
        <NuxtLink
          v-if="!name && !m.demo.value"
          class="btn"
          to="/mig"
          >Log ind</NuxtLink
        >
        <button
          v-else-if="hasFilters"
          type="button"
          class="chip"
          @click="reset"
        >
          Nulstil filtre
        </button>
        <NuxtLink
          v-else
          class="btn"
          :to="{
            path: '/marked',
            query: { ...(m.demo.value ? { demo: '1' } : {}), view: 'companies' },
          }"
          >Udforsk firmaer</NuxtLink
        >
      </MarketEmptyState>
    </section>
  </div>
</template>
<style scoped>
.history-filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 12px;
  margin-block: 16px;
}
label {
  display: grid;
  gap: 6px;
  font-size: 13px;
  color: var(--muted);
}
input,
select {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  box-sizing: border-box;
  padding: 10px;
  background: var(--surface-2);
  color: var(--text);
  border: 1px solid var(--hairline);
  border-radius: 12px;
  font: inherit;
}
h3 {
  margin-top: 24px;
  font-size: 14px;
  color: var(--muted);
}
a {
  color: inherit;
  text-underline-offset: 3px;
}
</style>
