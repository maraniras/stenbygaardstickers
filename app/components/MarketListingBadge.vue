<script setup lang="ts">
import type { MarketCompany } from '../../shared/types/market'
import { marketCompanyOpened, marketCompanyNew } from '../../shared/utils/market'
const props = defineProps<{ company: MarketCompany; now: number }>()
const upcoming = computed(() => !marketCompanyOpened(props.company, props.now))
const recent = computed(() => marketCompanyNew(props.company, props.now))
const date = computed(() =>
  props.company.opensAt
    ? new Date(props.company.opensAt).toLocaleString('da-DK', {
        timeZone: 'Europe/Copenhagen',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '',
)
</script>
<template>
  <span
    v-if="upcoming || recent"
    class="listing-badge"
    >{{ upcoming ? `Kommer ${date}` : 'Ny på Bananbørsen' }}</span
  >
</template>
<style scoped>
.listing-badge {
  display: inline-block;
  padding: 5px 9px;
  border-radius: 10px;
  background: var(--accent-soft);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
</style>
