<script setup lang="ts">
import type { MarketCompany } from '../../shared/types/market'
import { defaultMarketLogo } from '../utils/marketLogos'
const props = defineProps<{ company: MarketCompany; zoomable?: boolean }>()
const zoom = ref(false)
const darkBackground = computed(
  () => props.company.id === 'run-together-aalborg' && !props.company.logo,
)
const logo = computed(() => props.company.logo || defaultMarketLogo(props.company.id))
</script>
<template>
  <component
    :is="zoomable && logo ? 'button' : 'span'"
    class="market-logo"
    :class="{ 'can-zoom': zoomable && logo, 'rta-logo': darkBackground }"
    :type="zoomable && logo ? 'button' : undefined"
    :aria-label="zoomable && logo ? `Vis logoet for ${company.name} i stor størrelse` : undefined"
    @click="zoomable && logo && (zoom = true)"
    ><img
      v-if="logo"
      :src="logo"
      :alt="`${company.name} logo`"
    /><span
      v-else
      class="market-logo-ticker"
      :style="{ '--ticker-length': Math.max(1, company.ticker.length) }"
      aria-hidden="true"
      >{{ company.ticker }}</span
    ></component
  >
  <MarketLogoZoom
    v-if="zoom && logo"
    :src="logo"
    :name="company.name"
    :dark-background="darkBackground"
    @close="zoom = false"
  />
</template>
<style scoped>
.market-logo {
  container-type: inline-size;
  padding: 0;
  border: 0;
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
.rta-logo {
  background: #173323;
  padding: 6px;
}
.can-zoom {
  cursor: zoom-in;
}
.can-zoom:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
.market-logo-ticker {
  font-size: min(13px, calc(90cqw / var(--ticker-length)));
  line-height: 1;
  white-space: nowrap;
}
.market-logo img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
