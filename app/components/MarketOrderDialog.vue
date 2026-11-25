<script setup lang="ts">
import type { MarketCompany } from '../../shared/types/market'
import { marketBuyTotal, wholeShares } from '../../shared/utils/market'
import { marketNumber } from '../utils/marketPreview'
const props = defineProps<{
  company: MarketCompany
  price: number
  side: 'buy' | 'sell'
  owned: number
  cost: number
}>()
defineEmits<{ close: [] }>()
const quantity = ref<number | string>(1)
const valid = computed(
  () =>
    wholeShares(quantity.value) && (props.side === 'buy' || Number(quantity.value) <= props.owned),
)
const gross = computed(() =>
  valid.value
    ? props.side === 'buy'
      ? marketBuyTotal(Number(quantity.value), props.price)
      : Math.round(Number(quantity.value) * props.price * 100) / 100
    : 0,
)
const fee = computed(() =>
  valid.value && props.side === 'sell' && props.owned > 0
    ? Math.round(
        0.05 * Math.max(gross.value - (props.cost / props.owned) * Number(quantity.value), 0) * 100,
      ) / 100
    : 0,
)
</script>
<template>
  <AppDialog
    :label="`${side === 'buy' ? 'Køb' : 'Sælg'} ${company.name}`"
    centered
    @close="$emit('close')"
    ><div class="order">
      <AppCloseButton
        class="order-close"
        label="Luk handel"
        @click="$emit('close')"
      /><MarketLogo :company="company" />
      <h2>{{ side === 'buy' ? 'Køb' : 'Sælg' }} {{ company.ticker }}</h2>
      <p>{{ company.name }} · {{ marketNumber(price) }} 🍌 pr. aktie</p>
      <label for="market-quantity">Antal aktier</label>
      <div class="quantity">
        <button
          aria-label="Én aktie mindre"
          :disabled="Number(quantity) <= 1"
          @click="quantity = Math.max(1, Math.floor(Number(quantity) || 1) - 1)"
        >
          −</button
        ><input
          id="market-quantity"
          v-model.number="quantity"
          type="number"
          min="1"
          step="1"
          inputmode="numeric"
        /><button
          aria-label="Én aktie mere"
          @click="quantity = Math.min(1000000, Math.floor(Number(quantity) || 0) + 1)"
        >
          +
        </button>
      </div>
      <p
        v-if="!valid"
        class="err"
      >
        {{
          side === 'sell' && Number(quantity) > owned
            ? 'Du ejer ikke så mange aktier.'
            : 'Vælg et helt antal aktier.'
        }}
      </p>
      <dl>
        <div>
          <dt>{{ side === 'buy' ? 'Samlet pris' : 'Salgsværdi' }}</dt>
          <dd>{{ marketNumber(gross) }} 🍌</dd>
        </div>
        <div v-if="side === 'sell'">
          <dt>Gebyr af positiv gevinst</dt>
          <dd>{{ marketNumber(fee) }} 🍌</dd>
        </div>
        <div v-if="side === 'sell'">
          <dt>Til udbetaling</dt>
          <dd>{{ marketNumber(gross - fee) }} 🍌</dd>
        </div>
      </dl>
      <p v-if="side === 'buy'">Den samlede købspris rundes op til hele bananer.</p>
      <p class="notice">
        Forhåndsvisning af handel. Markedet er ikke åbent, og der trækkes ingen bananer.
      </p>
      <button
        class="btn"
        disabled
      >
        Handel åbner senere</button
      ><button
        class="cancel"
        @click="$emit('close')"
      >
        Tilbage til firmaet
      </button>
    </div></AppDialog
  >
</template>
<style scoped>
.order {
  padding: 24px;
  position: relative;
}
.order-close {
  position: absolute;
  right: 16px;
  top: 16px;
}
.order h2 {
  font-size: 23px;
  margin: 14px 0 4px;
}
.order p {
  font-size: 12px;
  line-height: 1.6;
  color: var(--muted);
}
.order label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  margin-top: 20px;
}
.quantity {
  display: flex;
  gap: 8px;
  margin: 8px 0 16px;
}
.quantity button {
  width: 48px;
  min-height: 48px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
  font-size: 24px;
}
.quantity input {
  min-width: 0;
  width: 100%;
  text-align: center;
  font: inherit;
  font-size: 20px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text);
}
dl > div {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
  margin: 12px 0;
}
dd {
  margin: 0;
  font-weight: 700;
}
.notice {
  padding: 10px 0;
}
.order > .btn {
  width: 100%;
  opacity: 0.5;
}
.cancel {
  width: 100%;
  min-height: 44px;
  border: 0;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  margin-top: 8px;
}
</style>
