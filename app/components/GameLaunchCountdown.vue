<script setup lang="ts">
const props = defineProps<{ opensAt: string; now: number }>()
const parts = computed(() => {
  const seconds = Math.max(0, Math.ceil((Date.parse(props.opensAt) - props.now) / 1000))
  return [
    { value: Math.floor(seconds / 86400), label: 'dage' },
    { value: Math.floor((seconds % 86400) / 3600), label: 'timer' },
    { value: Math.floor((seconds % 3600) / 60), label: 'min.' },
    { value: seconds % 60, label: 'sek.' },
  ]
})
const date = computed(() =>
  new Date(props.opensAt).toLocaleString('da-DK', {
    timeZone: 'Europe/Copenhagen',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }),
)
</script>
<template>
  <div class="launch-countdown">
    <span>Åbner {{ date }}</span>
    <div
      class="digits"
      :aria-label="`Tid til åbning: ${parts.map((p) => `${p.value} ${p.label}`).join(', ')}`"
    >
      <div
        v-for="part in parts"
        :key="part.label"
      >
        <strong>{{ String(part.value).padStart(2, '0') }}</strong
        ><small>{{ part.label }}</small>
      </div>
    </div>
  </div>
</template>
<style scoped>
.launch-countdown {
  display: grid;
  gap: 8px;
  color: var(--text);
}
.launch-countdown > span {
  font-size: 11px;
  color: var(--muted);
}
.digits {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 7px;
}
.digits > div {
  display: grid;
  text-align: center;
  gap: 1px;
  border: 1px solid var(--hairline);
  background: color-mix(in srgb, var(--surface) 80%, transparent);
  border-radius: 11px;
  padding: 8px 4px;
}
strong {
  font-size: 22px;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.04em;
}
small {
  font-size: 9px;
  color: var(--muted);
}
</style>
