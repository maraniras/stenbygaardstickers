<script setup lang="ts">
import { marketNumber } from '../../utils/marketPreview'
import {
  TRANSACTION_CATEGORIES,
  transactionCategory,
} from '../../../shared/utils/transaction-categories'
useHead({ title: 'Dit bananlager · Stenbygaard Stickers' })
const { name, ready } = useUser()
const { walletState: state, error, loading, reload } = useEconomy()
const market = useMarket({ includePortfolios: false })
const marketLink = computed(() => ({
  path: '/marked',
  query: market.demo.value ? { demo: '1' } : {},
}))
const visibleCount = ref(20)
const category = ref('all')
const history = computed(() =>
  (state.value?.history.slice(0, 250) ?? []).filter(
    (entry) => category.value === 'all' || transactionCategory(entry.id) === category.value,
  ),
)
watch(category, () => {
  visibleCount.value = 20
})
const visibleHistory = computed(() => history.value.slice(0, visibleCount.value))
const hasMore = computed(() => visibleHistory.value.length < history.value.length)
watch(name, () => {
  visibleCount.value = 20
})
function loadMore() {
  visibleCount.value = Math.min(250, visibleCount.value + 20)
}
function amountText(amount: number) {
  return (amount > 0 ? '+' : amount < 0 ? '−' : '') + Math.abs(amount).toLocaleString('da-DK')
}
const time = (at: string) =>
  new Date(at).toLocaleString('da-DK', {
    timeZone: 'Europe/Copenhagen',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
</script>
<template>
  <div class="bank-page">
    <PageHeader
      title="Dit bananlager"
      :back-to="name ? personUrl(name) : '/spil'"
      :back-label="name ? 'Tilbage til min profil' : 'Tilbage til spil'"
    />
    <div
      v-if="ready && !name"
      class="empty"
    >
      <p>Vælg dit navn for at få din egen saldo og 250 bananer i startsaldo.</p>
      <NuxtLink
        class="btn"
        to="/mig"
        >Vælg mit navn</NuxtLink
      >
    </div>
    <div
      v-else-if="!state"
      class="empty"
    >
      <p>{{ error || 'Henter dine bananer…' }}</p>
      <button
        v-if="error"
        class="btn secondary"
        @click="reload"
      >
        Prøv igen
      </button>
    </div>
    <template v-else
      ><BananaStorage
        :balance="state.wallet.balance"
        :peak="state.wallet.peakBalance"
      />
      <NuxtLink
        :to="marketLink"
        class="market-holdings"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path d="M4 4v16h16M7 14l4-4 4 3 5-7M16 6h4v4" />
        </svg>
        <span
          ><b>Din aktieportefølje</b
          ><small>{{
            market.demo.value ? 'Demoportefølje' : 'Aktiernes samlede værdi'
          }}</small></span
        >
        <strong>{{ market.busy.value ? '…' : marketNumber(market.value.value) + ' 🍌' }}</strong
        ><span aria-hidden="true">→</span>
      </NuxtLink>
      <p
        v-if="market.error.value"
        class="hint"
      >
        Porteføljeværdien kunne ikke hentes. <button @click="market.refresh">Prøv igen</button>
      </p>
      <section class="earn">
        <h2>Sådan fylder du lageret</h2>
        <p>
          <b>250 🍌</b> pr. sticker i Danmark. Din første sticker i hvert andet land giver
          <b>500–5.000 🍌</b> efter afstanden fra Aalborg. Derefter får du <b>250 🍌</b> pr. sticker
          plus forskellen, hvis den slår din hidtidige afstandsbelønning i landet.
        </p>
        <p>
          Spil de daglige spil, og optjen badges. Belønningerne tilføjes automatisk — også for dine
          tidligere stickers og badges.
        </p>
        <NuxtLink to="/spil">Til dagens spil →</NuxtLink>
      </section>
      <section class="history">
        <h2>Seneste bevægelser</h2>
        <label class="history-filter"
          >Vis bevægelser
          <select
            v-model="category"
            aria-label="Filtrér bananhistorik"
          >
            <option
              v-for="item in TRANSACTION_CATEGORIES"
              :key="item.id"
              :value="item.id"
            >
              {{ item.label }}
            </option>
          </select></label
        >
        <p class="hint">
          Viser {{ visibleHistory.length }} af {{ history.length }} bevægelser. De seneste 250
          gemmes på din bruger.
        </p>
        <p
          v-if="!history.length"
          class="hint"
        >
          Ingen bevægelser endnu.
        </p>
        <ol>
          <li
            v-for="entry in visibleHistory"
            :key="entry.id"
          >
            <div>
              <b>{{ entry.label }}</b
              ><time :datetime="entry.at">{{ time(entry.at) }}</time>
            </div>
            <span :class="{ positive: entry.amount > 0, negative: entry.amount < 0 }"
              >{{ amountText(entry.amount) }} 🍌</span
            >
          </li>
        </ol>
        <button
          v-if="hasMore"
          type="button"
          class="load-more btn secondary"
          @click="loadMore"
        >
          Indlæs flere
        </button>
      </section>
      <div class="future">
        <b>Noget at spare op til</b>
        <p>
          Kosmetiske ting er næste skridt. Nye varianter af fysiske Emil-stickers er også på
          idélisten.
        </p>
      </div></template
    >
    <p
      v-if="error && state"
      class="hint"
    >
      {{ error }}
      <button
        :disabled="loading"
        @click="reload"
      >
        Prøv igen
      </button>
    </p>
  </div>
</template>
<style scoped>
.history-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  font-size: 13px;
}
.history-filter select {
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  color: var(--text);
  background: var(--surface);
  font: inherit;
}
</style>
<style scoped>
.bank-page {
  max-width: 640px;
  margin: 0 auto;
  padding: calc(20px + var(--safe-t)) 16px 20px;
}
h2 {
  font-size: 18px;
}
.market-holdings {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 18px;
  margin-top: 16px;
  border: 1px solid var(--hairline);
  border-radius: 20px;
  background: var(--surface);
  color: var(--text);
  text-decoration: none;
  font-size: 13px;
}
.market-holdings svg {
  width: 26px;
  height: 26px;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.market-holdings small {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  color: var(--muted);
}
.market-holdings strong {
  margin-left: auto;
}
.earn {
  margin-top: 20px;
  padding: 18px;
  border-radius: 20px;
  background: var(--surface);
}
.earn p,
.future p {
  font-size: 13px;
  color: var(--muted);
  line-height: 1.7;
}
.earn a {
  display: flex;
  align-items: center;
  min-height: 44px;
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
}
.history {
  margin-top: 28px;
}
.hint {
  color: var(--muted);
  font-size: 11px;
}
ol {
  list-style: none;
  padding: 0;
  margin: 15px 0 0;
}
li {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 0;
  border-bottom: 1px solid var(--hairline);
}
li > div {
  min-width: 0;
}
li b {
  display: block;
  overflow-wrap: anywhere;
  font-size: 12px;
}
li time {
  display: block;
  color: var(--muted);
  font-size: 10px;
  margin-top: 3px;
}
li > span {
  flex: none;
  font-size: 13px;
  font-weight: 800;
}
.positive {
  color: light-dark(#287343, #95d7ac);
}
.negative {
  color: light-dark(#b5404e, #f3a0a9);
}
.load-more {
  width: 100%;
  margin-top: 14px;
}
.future {
  margin-top: 24px;
  padding: 18px;
  border-radius: 20px;
  background: var(--surface-2);
}
.future b {
  font-size: 14px;
}
.empty {
  padding: 20px 0;
  color: var(--muted);
  font-size: 14px;
}
button {
  min-height: 44px;
}
</style>
