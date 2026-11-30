<script setup lang="ts">
import { marketHours } from '../../shared/utils/market-hours'
const props = defineProps<{ opensAt?: string | null; demo?: boolean; quoteAt?: string | null }>()
const clock = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => (clock.value = Date.now()), 1000)
})
onBeforeUnmount(() => clearInterval(timer))
const launched = computed(
  () => !props.demo && !!props.opensAt && Date.parse(props.opensAt) <= clock.value,
)
const hours = computed(() => marketHours(clock.value))
const open = computed(() => launched.value && hours.value.open)
</script>
<template>
  <div
    class="market-opening"
    role="status"
  >
    <b>{{
      demo
        ? 'Lokal demo'
        : open
          ? 'Markedet er åbent'
          : launched
            ? 'Markedet er lukket'
            : 'Forhåndsvisning'
    }}</b
    ><span v-if="demo">Eksempelkurser og en demoportefølje. Ingen rigtige handler.</span
    ><span v-else-if="opensAt && Date.parse(opensAt) > clock"
      >Planlagt åbning
      {{
        new Date(opensAt).toLocaleString('da-DK', {
          timeZone: 'Europe/Copenhagen',
          dateStyle: 'long',
          timeStyle: 'short',
        })
      }}
      dansk tid.</span
    ><span v-else-if="open">Du kan købe og sælge aktier hver dag kl. 08–20 dansk tid.</span
    ><span v-else-if="launched"
      >Åbner igen kl. 08.00 dansk tid. Kurserne står stille om natten.</span
    ><span v-else>Handel er ikke åbnet endnu. Åbningstidspunktet kommer her.</span>
    <small
      v-if="quoteAt && !demo"
      class="quote-updated"
      >Kurser opdateret kl.
      {{
        new Date(quoteAt).toLocaleTimeString('da-DK', {
          timeZone: 'Europe/Copenhagen',
          hour: '2-digit',
          minute: '2-digit',
        })
      }}
      ·
      {{
        new Date(quoteAt).toLocaleDateString('da-DK', {
          timeZone: 'Europe/Copenhagen',
          day: 'numeric',
          month: 'short',
        })
      }}</small
    >
  </div>
</template>
<style scoped>
.market-opening {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 9px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  padding: 12px 14px;
  background: var(--surface);
  font-size: 12px;
  color: var(--muted);
  margin-bottom: 18px;
}
.market-opening b {
  color: var(--text);
}
.quote-updated {
  flex-basis: 100%;
  font-size: 10px;
  opacity: 0.85;
}
</style>
