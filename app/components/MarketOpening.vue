<script setup lang="ts">
import { marketPreopeningPreview } from '../../shared/utils/market'
import { marketHours, marketReopeningLabel } from '../../shared/utils/market-hours'
const props = defineProps<{
  loading?: boolean
  opensAt?: string | null
  demo?: boolean
  quoteAt?: string | null
  hideOpenStatus?: boolean
  pausedAt?: string | null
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
const preopening = computed(
  () => !props.demo && marketPreopeningPreview(props.opensAt, clock.value),
)
const hours = computed(() => marketHours(clock.value))
const open = computed(() => launched.value && !props.pausedAt && hours.value.open)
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
  <AppLoading
    v-if="loading"
    label="Henter Bananbørsen…"
  />
  <section
    v-else-if="!demo && !launched && !preopening"
    class="market-launch"
    aria-labelledby="market-launch-title"
  >
    <span
      class="launch-symbol"
      aria-hidden="true"
      >↗</span
    >
    <h2 id="market-launch-title">Bananbørsen åbner snart</h2>
    <p>Begynd at spare dine bananer op nu</p>
    <p class="launch-preview-note">
      48 timer før åbningen kan du udforske Bananbørsen og se alle firmaerne. Handel åbner først på
      den valgte dato.
    </p>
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
      </p>
      <MarketLaunchCountdown :parts="countdown" />
    </template>
  </section>
  <div
    v-else
    class="market-opening"
    :class="{ 'is-closed': preopening || (launched && !open), 'is-open': open && !hideOpenStatus }"
    role="status"
  >
    <b v-if="!open || !hideOpenStatus">{{
      demo
        ? 'Lokal demo'
        : preopening
          ? 'Bananbørsen er lukket'
          : pausedAt
            ? 'Bananbørsen er sat på pause'
            : open
              ? 'Bananbørsen er åben'
              : launched
                ? 'Bananbørsen er lukket'
                : 'Forhåndsvisning'
    }}</b>
    <MarketLaunchCountdown
      v-if="preopening && countdown"
      :parts="countdown"
    />
    <template v-else>
      <span v-if="demo">Eksempelkurser og en demoportefølje. Ingen rigtige handler.</span
      ><span v-else-if="opensAt && Date.parse(opensAt) > clock"
        >Planlagt åbning
        {{
          new Date(opensAt).toLocaleString('da-DK', {
            timeZone: 'Europe/Copenhagen',
            dateStyle: 'long',
            timeStyle: 'short',
          })
        }}.</span
      ><span v-else-if="pausedAt">Handel og kurser er pauset, indtil Bananbørsen åbnes igen.</span
      ><span v-else-if="open && !hideOpenStatus"
        >Du kan købe og sælge aktier hver dag kl. 08–20.</span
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
    </template>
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
.launch-preview-note {
  max-width: 380px;
  margin: 18px auto 0;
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
