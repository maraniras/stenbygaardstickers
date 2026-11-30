<script setup lang="ts">
const props = defineProps<{ balance: number; portfolioValue?: number }>()
const features = useFeatures()
const route = useRoute()
const onMarket = computed(() => route.path === '/marked' || route.path.startsWith('/marked/'))
const showPortfolio = computed(() => onMarket.value && props.portfolioValue !== undefined)
const portfolioLabel = computed(
  () => props.portfolioValue?.toLocaleString('da-DK', { maximumFractionDigits: 2 }) ?? '0',
)
</script>
<template>
  <div class="balance-actions">
    <NuxtLink
      v-if="features.state('market').visible && !onMarket"
      class="market-link"
      to="/marked"
      aria-label="Åbn aktiemarkedet"
      title="Aktiemarked"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path d="M4 4v16h16M7 14l4-4 4 3 5-7M16 6h4v4" />
      </svg>
    </NuxtLink>
    <NuxtLink
      class="banana-balance"
      :class="{ 'with-portfolio': showPortfolio }"
      to="/spil/bananer"
      :aria-label="`Åbn dit bananlager, ${balance.toLocaleString('da-DK')} bananer${showPortfolio ? `, portefølje ${portfolioLabel} bananer` : ''}`"
      title="Dit bananlager"
    >
      <span class="balance-values"
        ><span class="cash-row"
          ><img
            src="/badges/banana-baron.webp"
            alt=""
          /><span>{{ balance.toLocaleString('da-DK') }}</span></span
        >
        <small
          v-if="showPortfolio"
          class="portfolio-value"
          ><img
            src="/badges/banana-baron.webp"
            alt=""
          />{{ portfolioLabel }}</small
        ></span
      ><svg
        class="arrow"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="m6 4 4 4-4 4"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </NuxtLink>
  </div>
</template>
<style scoped>
.balance-actions {
  display: inline-flex;
  align-items: center;
  flex: none;
  gap: 6px;
}
.market-link {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: none;
  border: 1px solid var(--hairline);
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--text);
  text-decoration: none;
}
.market-link svg {
  width: 23px;
  height: 23px;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.banana-balance {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 44px;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid var(--hairline);
  background: var(--accent-soft);
  color: var(--text);
  text-decoration: none;
  font-size: 13px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
img {
  width: 23px;
  height: 23px;
  object-fit: contain;
}
.arrow {
  display: block;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  margin-left: 2px;
  color: var(--muted);
}
.balance-values {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}
.cash-row {
  display: flex;
  align-items: center;
  gap: 5px;
}
.portfolio-value {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--muted);
  font-size: 10px;
  font-weight: 600;
  line-height: 1.3;
}
.portfolio-value img {
  width: 14px;
  height: 14px;
}
.with-portfolio {
  border-radius: 20px;
  padding-top: 8px;
  padding-bottom: 8px;
}
a:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 3px;
}
</style>
