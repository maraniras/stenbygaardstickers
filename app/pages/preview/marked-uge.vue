<script setup lang="ts">
import type { MarketCompany, MarketSeries } from '../../../shared/types/market'
import { marketNumber, marketPercent } from '../../utils/marketFormat'
if (!import.meta.dev) throw createError({ statusCode: 404 })
definePageMeta({ key: (route) => route.fullPath })
const quarter = useRoute().query.period === 'quarter'
const month = useRoute().query.period === 'month'
const periodTitle = quarter
  ? 'Efter én og tre måneder'
  : month
    ? 'En måned senere'
    : 'En uge senere'
const periodText = quarter ? '90 kalenderdage' : month ? '30 kalenderdage' : 'en ekstra uge'
const range = ref(quarter ? '3m' : month ? '1m' : '7d')
useHead({ title: `${periodTitle} · Bananbørsen` })
const { data, error } = await useFetch<{
  from: number
  to: number
  openings: number
  activeMinutes: number
  comparison?: {
    change30: number
    change90: number
    extraChange: number
    positive30: number
    positive90: number
  }
  series: MarketSeries[]
  rows: {
    company: MarketCompany
    before: number
    after: number
    change: number
    low: number
    high: number
    month?: number
    change30?: number
    extraChange?: number
  }[]
}>('/api/dev/market-week', { query: { period: quarter ? 'quarter' : month ? 'month' : 'week' } })
const selected = ref('all')
const series = computed(
  () => data.value?.series.filter((s) => selected.value === 'all' || s.id === selected.value) ?? [],
)
const date = (at: number) => new Date(at).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen' })
</script>
<template>
  <div class="market-page">
    <PageHeader
      :title="periodTitle"
      back-to="/marked"
      back-label="Tilbage til Bananbørsen"
    />
    <p
      v-if="error"
      role="alert"
    >
      Kunne ikke hente fremspolingen.
    </p>
    <template v-else-if="data">
      <section class="market-card">
        <template v-if="data.comparison">
          <h2>Samme investering efter 30 og 90 dage</h2>
          <dl class="market-facts">
            <div>
              <dt>Afkast efter 30 dage</dt>
              <dd
                :class="{
                  positive: data.comparison.change30 > 0,
                  negative: data.comparison.change30 < 0,
                }"
              >
                {{ marketPercent(data.comparison.change30) }}
              </dd>
            </div>
            <div>
              <dt>Afkast efter 90 dage</dt>
              <dd
                :class="{
                  positive: data.comparison.change90 > 0,
                  negative: data.comparison.change90 < 0,
                }"
              >
                {{ marketPercent(data.comparison.change90) }}
              </dd>
            </div>
            <div>
              <dt>Ændring i de ekstra 60 dage</dt>
              <dd
                :class="{
                  positive: data.comparison.extraChange > 0,
                  negative: data.comparison.extraChange < 0,
                }"
              >
                {{ marketPercent(data.comparison.extraChange) }}
              </dd>
            </div>
            <div>
              <dt>Firmaer i plus · 30 → 90 dage</dt>
              <dd>{{ data.comparison.positive30 }} → {{ data.comparison.positive90 }} af 24</dd>
            </div>
          </dl>
          <p class="market-subtle">
            Lige stor startinvestering i alle firmaer, beholdt gennem hele perioden. Samme forløb
            som den tidligere 30-dagesvisning.
          </p>
        </template>
        <h1>Bananbørsen efter {{ periodText }}</h1>
        <p class="market-subtle">{{ date(data.from) }} → {{ date(data.to) }}</p>
        <p>
          En kopi af det lokale marked med den rigtige kursmotor, {{ data.openings }} genåbninger og
          {{ data.activeMinutes / 60 }} timers handel. Natlukninger er medregnet. Det kørende marked
          og dine handler er uændrede.
        </p>
        <label for="week-company">Vis firma</label>
        <select
          id="week-company"
          v-model="selected"
        >
          <option value="all">Alle firmaer</option>
          <option
            v-for="row in data.rows"
            :key="row.company.id"
            :value="row.company.id"
          >
            {{ row.company.ticker }} · {{ row.company.name }}
          </option>
        </select>
        <MarketChart
          v-model:range="range"
          :key="selected"
          :series="series"
          :opens-at="new Date(data.from).toISOString()"
          :as-of="data.to"
          :label="
            quarter
              ? 'Tre måneders kursudvikling'
              : month
                ? 'En måneds kursudvikling'
                : 'En uges kursudvikling'
          "
          :initial-mode="selected === 'all' ? 'percent' : 'price'"
          :price-toggle="selected !== 'all'"
        />
      </section>
      <section
        v-if="quarter"
        class="market-card"
      >
        <h2>Hvert firma · 30 mod 90 dage</h2>
        <div class="comparison-table">
          <table>
            <thead>
              <tr>
                <th>Firma</th>
                <th>30 dage</th>
                <th>90 dage</th>
                <th>Ekstra 60 dage</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in data.rows"
                :key="row.company.id"
              >
                <td>
                  <b>{{ row.company.ticker }}</b
                  ><small>{{ row.company.name }}</small>
                </td>
                <td>
                  {{ marketNumber(row.month ?? 0) }} 🍌<small
                    :class="{
                      positive: (row.change30 ?? 0) > 0,
                      negative: (row.change30 ?? 0) < 0,
                    }"
                    >{{ marketPercent(row.change30 ?? 0) }}</small
                  >
                </td>
                <td>
                  {{ marketNumber(row.after) }} 🍌<small
                    :class="{ positive: row.change > 0, negative: row.change < 0 }"
                    >{{ marketPercent(row.change) }}</small
                  >
                </td>
                <td
                  :class="{
                    positive: (row.extraChange ?? 0) > 0,
                    negative: (row.extraChange ?? 0) < 0,
                  }"
                >
                  {{ marketPercent(row.extraChange ?? 0) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <section
        v-else
        class="market-card"
      >
        <h2>Udvikling i {{ periodText }}</h2>
        <div
          v-for="row in data.rows"
          :key="row.company.id"
          class="simulation-row"
        >
          <MarketLogo :company="row.company" />
          <div>
            <b>{{ row.company.ticker }}</b>
            <p>{{ row.company.name }}</p>
            <MarketRiskBadge :risk="row.company.risk" />
          </div>
          <div class="simulation-values">
            <b :class="{ positive: row.change > 0, negative: row.change < 0 }">{{
              marketPercent(row.change)
            }}</b>
            <p>{{ marketNumber(row.before) }} → {{ marketNumber(row.after) }} 🍌</p>
            <small>Lav {{ marketNumber(row.low) }} · Høj {{ marketNumber(row.high) }}</small>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
<style scoped>
.comparison-table {
  overflow-x: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
th,
td {
  padding: 12px 8px;
  border-bottom: 1px solid var(--hairline);
  text-align: right;
  white-space: nowrap;
}
th:first-child,
td:first-child {
  text-align: left;
  white-space: normal;
}
td small {
  display: block;
  margin-top: 5px;
}
select {
  width: 100%;
  margin: 8px 0 16px;
  padding: 12px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
  font: inherit;
}
.simulation-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 0;
  border-top: 1px solid var(--hairline);
}
.simulation-row > div {
  min-width: 0;
}
.simulation-row p,
.simulation-row small {
  margin: 4px 0;
  font-size: 12px;
  color: var(--muted);
}
.simulation-values {
  margin-left: auto;
  text-align: right;
  flex-shrink: 0;
}
</style>
