<script setup lang="ts">
defineProps<{ parts: { label: string; value: number }[] }>()
</script>
<template>
  <div
    class="launch-countdown"
    role="timer"
    aria-label="Tid til Bananbørsen åbner"
    aria-live="off"
  >
    <div
      v-for="part in parts"
      :key="part.label"
    >
      <strong>{{ String(part.value).padStart(2, '0') }}</strong>
      <span>{{ part.label }}</span>
    </div>
  </div>
</template>
<style scoped>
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

.launch-countdown {
  width: 100%;
}
</style>
