<script setup lang="ts">
import type { MarketCompany } from '../../shared/types/market'
defineProps<{ company: MarketCompany }>()
</script>
<template>
  <span class="market-logo"
    ><img
      v-if="company.logo"
      :src="company.logo"
      :alt="`${company.name} logo`"
    /><span
      v-else
      aria-hidden="true"
      >{{ company.ticker.slice(0, 2) }}</span
    ></span
  >
</template>
<style scoped>
.market-logo {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  flex: none;
  border-radius: 13px;
  background: var(--accent-soft);
  color: var(--text);
  font-weight: 800;
  font-size: 13px;
  overflow: hidden;
}
.market-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
