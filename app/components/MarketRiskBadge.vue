<script setup lang="ts">
import type { MarketCompany } from '../../shared/types/market'
const props = defineProps<{ risk: MarketCompany['risk'] }>()
const level = computed(() => ({ low: 1, medium: 2, high: 3 })[props.risk])
const label = computed(() => ({ low: 'Lav', medium: 'Mellem', high: 'Høj' })[props.risk])
</script>
<template>
  <span
    class="risk-badge"
    :class="risk"
    :aria-label="`Risiko: ${label.toLocaleLowerCase('da')}`"
  >
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
    >
      <rect
        v-for="n in 3"
        :key="n"
        :x="1 + (n - 1) * 5"
        :y="14 - n * 4"
        width="3"
        :height="n * 4"
        rx="1"
        :opacity="n <= level ? 1 : 0.25"
      />
    </svg>
    {{ label }} risiko
  </span>
</template>
<style scoped>
.risk-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  width: fit-content;
  max-width: 100%;
  padding: 4px 7px;
  margin-top: 5px;
  border: 1px solid currentColor;
  border-radius: 8px;
  font-size: 10px;
  font-weight: 750;
  line-height: 1.2;
  white-space: nowrap;
}
.risk-badge svg {
  width: 13px;
  height: 13px;
  fill: currentColor;
  flex-shrink: 0;
}
.low {
  color: light-dark(#24663e, #a1e4b5);
  background: light-dark(#e1f3e6, #173b29);
}
.medium {
  color: light-dark(#725500, #f4d96a);
  background: light-dark(#fff3bf, #453a15);
}
.high {
  color: light-dark(#8d420a, #ffb879);
  background: light-dark(#ffead7, #4b2c17);
}
</style>
