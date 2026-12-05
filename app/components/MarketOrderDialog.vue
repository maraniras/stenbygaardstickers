<script setup lang="ts">
import type { MarketCompany } from '../../shared/types/market'
import { marketBuyTotal, wholeShares } from '../../shared/utils/market'
import { marketNumber, marketPercent } from '../utils/marketFormat'
const props = defineProps<{
  company: MarketCompany
  price: number
  side: 'buy' | 'sell'
  owned: number
  cost: number
  tradingEnabled?: boolean
}>()
const emit = defineEmits<{ close: []; completed: [] }>()
const { reload } = useEconomy()
const quote = ref<{
  quoteAt: string
  price: number
  total: number
  fee: number
  basis: number
  canAfford: boolean
  balanceAfter: number | null
}>()
const error = ref(''),
  pending = ref(false),
  quoting = ref(false),
  confirmed = ref(false)
let requestId = crypto.randomUUID(),
  generation = 0
let debounce: ReturnType<typeof setTimeout> | undefined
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
const shownPrice = computed(() => quote.value?.price ?? props.price)
const shownFee = computed(() => quote.value?.fee ?? fee.value)
const shownTotal = computed(
  () =>
    quote.value?.total ??
    (props.side === 'sell' ? Math.floor(gross.value - fee.value) : gross.value),
)
const saleReturn = computed(() => {
  if (props.side !== 'sell' || !quote.value || quote.value.basis <= 0) return null
  const amount = quote.value.total - quote.value.basis
  return { amount, percent: (amount / quote.value.basis) * 100 }
})
async function getQuote() {
  const gen = ++generation
  quote.value = undefined
  if (!props.tradingEnabled || !valid.value || confirmed.value) {
    quoting.value = false
    return
  }
  quoting.value = true
  error.value = ''
  try {
    const value = await $fetch<NonNullable<typeof quote.value>>('/api/market/quote', {
      method: 'POST',
      headers: { 'x-user-token': userToken() },
      body: { companyId: props.company.id, side: props.side, quantity: Number(quantity.value) },
      retry: 0,
    })
    if (gen === generation) quote.value = value
  } catch (err: any) {
    if (gen === generation)
      error.value = err?.data?.statusMessage ?? 'Handelsbekræftelsen kunne ikke hentes.'
  } finally {
    if (gen === generation) quoting.value = false
  }
}
watch(quantity, () => {
  generation++
  quote.value = undefined
  clearTimeout(debounce)
  requestId = crypto.randomUUID()
  debounce = setTimeout(getQuote, 300)
})
watch(() => props.tradingEnabled, getQuote)
onMounted(getQuote)
onBeforeUnmount(() => {
  generation++
  clearTimeout(debounce)
})
async function submit() {
  if (!quote.value || pending.value || !valid.value) return
  pending.value = true
  error.value = ''
  try {
    await $fetch('/api/market/trade', {
      method: 'POST',
      headers: { 'x-user-token': userToken() },
      retry: 0,
      body: {
        id: requestId,
        companyId: props.company.id,
        side: props.side,
        quantity: Number(quantity.value),
        price: quote.value.price,
        quoteAt: quote.value.quoteAt,
      },
    })
    confirmed.value = true
    await nextTick()
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    )
    await reload()
    emit('completed')
  } catch (err: any) {
    const message = err?.data?.statusMessage ?? 'Kunne ikke bekræfte handlen. Prøv igen.'
    if (err?.statusCode === 409) await getQuote()
    error.value = message
  } finally {
    pending.value = false
  }
}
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
      <p>{{ company.name }} · {{ marketNumber(shownPrice) }} 🍌 pr. aktie</p>
      <p
        v-if="confirmed"
        role="status"
        class="notice trade-success"
      >
        Handlen er gennemført. Du har {{ side === 'buy' ? 'købt' : 'solgt' }} {{ quantity }}
        {{ Number(quantity) === 1 ? 'aktie' : 'aktier' }}.
      </p>
      <template v-if="!confirmed">
        <label for="market-quantity">Antal aktier</label>
        <div class="quantity">
          <button
            aria-label="Én aktie mindre"
            :disabled="pending || Number(quantity) <= 1"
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
            :disabled="pending"
          /><button
            aria-label="Én aktie mere"
            :disabled="pending"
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
            <dd>
              {{
                marketNumber(
                  side === 'buy'
                    ? shownTotal
                    : Math.round(Number(quantity) * shownPrice * 100) / 100,
                )
              }}
              🍌
            </dd>
          </div>
          <div v-if="side === 'sell'">
            <dt>Gebyr af positiv gevinst</dt>
            <dd>{{ marketNumber(shownFee) }} 🍌</dd>
          </div>
          <div v-if="side === 'sell'">
            <dt>Til udbetaling</dt>
            <dd>{{ marketNumber(shownTotal) }} 🍌</dd>
          </div>
        </dl>
        <p
          v-if="saleReturn"
          class="sale-return"
          :class="{ loss: saleReturn.amount < 0 }"
        >
          Du realiserer {{ saleReturn.amount > 0 ? '+' : ''
          }}{{ marketNumber(saleReturn.amount) }} 🍌 ({{ marketPercent(saleReturn.percent) }}).
          <span>Afkast efter gebyr og afrunding.</span>
        </p>
        <p v-if="side === 'buy'">
          Efter købet rundes din resterende banansaldo ned til hele bananer.
          <template v-if="quote?.balanceAfter != null">
            Saldo efter køb: {{ marketNumber(quote.balanceAfter) }} 🍌.
          </template>
        </p>
        <p v-else>Udbetalingen rundes ned til hele bananer.</p>
        <p
          v-if="!tradingEnabled"
          class="notice"
        >
          Bananbørsen er lukket. Du kan handle kl. 08–20, når Bananbørsen er lanceret.
        </p>
        <p
          v-if="error"
          class="err"
          role="alert"
        >
          {{ error }}
        </p>
        <p
          v-if="quote && !quote.canAfford"
          class="err"
        >
          Du har ikke nok bananer til købet.
        </p>
        <button
          class="btn"
          :disabled="!tradingEnabled || !quote || !quote.canAfford || pending || quoting || !valid"
          @click="submit"
        >
          {{
            pending
              ? 'Gennemfører…'
              : quoting
                ? 'Henter kurs…'
                : tradingEnabled
                  ? `Bekræft ${side === 'buy' ? 'køb' : 'salg'}`
                  : 'Bananbørsen er lukket'
          }}
        </button> </template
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
.order .trade-success {
  color: #50bb91;
}
.order label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  margin-top: 20px;
}
.order .sale-return {
  padding: 12px 14px;
  border-radius: 12px;
  background: color-mix(in srgb, #50bb91 12%, transparent);
  color: #50bb91;
  font-size: 14px;
  font-weight: 700;
}
.order .sale-return.loss {
  background: color-mix(in srgb, #e98289 12%, transparent);
  color: #e98289;
}
.sale-return span {
  display: block;
  margin-top: 3px;
  color: var(--muted);
  font-size: 11px;
  font-weight: 400;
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
