<script setup lang="ts">
import { marketHours, marketReopeningLabel } from '../../shared/utils/market-hours'
const props = defineProps<{
  opensAt?: string | null
  demo?: boolean
  quoteAt?: string | null
  hideOpenStatus?: boolean
}>()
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
const reopening = computed(() => marketReopeningLabel(clock.value))
const countdown = computed(() => {
  if (!props.opensAt) return null
  const remaining = Math.max(0, Math.ceil((Date.parse(props.opensAt) - clock.value) / 1000))
  if (!Number.isFinite(remaining)) return null
  return [
    { label: 'Dage', value: Math.floor(remaining / 86400) },
    { label: 'Timer', value: Math.floor((remaining % 86400) / 3600) },
    { label: 'Minutter', value: Math.floor((remaining % 3600) / 60) },
    { label: 'Sekunder', value: remaining % 60 },
  ]
})
</script>
<template>
  <section
    v-if="!demo && !launched"
    class="market-launch"
    aria-labelledby="market-launch-title"
  >
    <span
      class="launch-symbol"
      aria-hidden="true"
      >↗</span
    >
    <h2 id="market-launch-title">Markedet åbner snart</h2>
    <p>Begynd at spare dine bananer op nu</p>
    <template v-if="countdown && opensAt">
      <p class="launch-date">
        Åbner
        {{
          new Date(opensAt).toLocaleString('da-DK', {
            timeZone: 'Europe/Copenhagen',
            dateStyle: 'long',
            timeStyle: 'short',
          })
        }}
        dansk tid
      </p>
      <div
        class="launch-countdown"
        role="timer"
        aria-label="Tid til markedet åbner"
        aria-live="off"
      >
        <div
          v-for="part in countdown"
          :key="part.label"
        >
          <strong>{{ String(part.value).padStart(2, '0') }}</strong>
          <span>{{ part.label }}</span>
        </div>
      </div>
    </template>
  </section>
  <div
    v-else
    class="market-opening"
    :class="{ 'is-closed': launched && !open, 'is-open': open && !hideOpenStatus }"
    role="status"
  >
    <b v-if="!open || !hideOpenStatus">{{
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
    ><span v-else-if="open && !hideOpenStatus"
      >Du kan købe og sælge aktier hver dag kl. 08–20 dansk tid.</span
    ><span v-else-if="launched && !open">{{ reopening }} Kurserne står stille om natten.</span
    ><span v-else-if="!launched">Handel er ikke åbnet endnu. Åbningstidspunktet kommer her.</span>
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
.market-launch {
  padding: 40px 18px;
  margin-bottom: 18px;
  border: 1px solid var(--hairline);
  border-radius: 24px;
  background:
    radial-gradient(ellipse at top, color-mix(in srgb, #50bb91 14%, transparent), transparent 75%),
    var(--surface);
  text-align: center;
}
.launch-symbol {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  margin-bottom: 16px;
  border-radius: 20px;
  background: color-mix(in srgb, #50bb91 14%, transparent);
  color: #50bb91;
  font-size: 40px;
}
.market-launch h2 {
  margin: 0 0 10px;
  font-size: clamp(22px, 6vw, 30px);
  color: var(--text);
}
.market-launch p {
  color: var(--muted);
  font-size: 14px;
  line-height: 1.6;
}
.market-launch .launch-date {
  margin-top: 28px;
  font-size: 12px;
}
.launch-countdown {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  max-width: 380px;
  margin: 16px auto 0;
}
.launch-countdown > div {
  padding: 14px 4px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  background: var(--surface-2);
}
.launch-countdown strong {
  display: block;
  color: var(--text);
  font-size: clamp(22px, 6vw, 32px);
  font-variant-numeric: tabular-nums;
}
.launch-countdown span {
  display: block;
  margin-top: 4px;
  color: var(--muted);
  font-size: 10px;
}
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
.market-opening.is-closed {
  --market-status: #d7a641;
}
.market-opening.is-open {
  --market-status: #50bb91;
}
.market-opening.is-closed,
.market-opening.is-open {
  border-color: color-mix(in srgb, var(--market-status) 55%, var(--hairline));
  background: color-mix(in srgb, var(--market-status) 9%, var(--surface));
}
.is-closed b,
.is-open b {
  flex-basis: 100%;
  margin-bottom: 3px;
  color: var(--market-status);
  font-size: 15px;
  font-weight: 800;
}
.is-closed b::before,
.is-open b::before {
  content: '';
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 8px;
  border-radius: 50%;
  background: currentColor;
  vertical-align: 1px;
  animation: status-pulse 2s ease-out infinite;
}
@keyframes status-pulse {
  0% {
    box-shadow: 0 0 0 0 color-mix(in srgb, currentColor 45%, transparent);
  }
  75%,
  100% {
    box-shadow: 0 0 0 6px transparent;
  }
}
@media (prefers-reduced-motion: reduce) {
  .is-closed b::before,
  .is-open b::before {
    animation: none;
  }
}
.quote-updated {
  flex-basis: 100%;
  font-size: 10px;
  opacity: 0.85;
}
</style>
