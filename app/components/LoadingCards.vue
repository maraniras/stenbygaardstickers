<script setup lang="ts">
withDefaults(defineProps<{ count?: number; label?: string; grid?: boolean }>(), {
  count: 3,
  label: 'Henter indhold…',
})
</script>
<template>
  <div
    class="loading-cards"
    :class="{ grid }"
    role="status"
    :aria-label="label"
  >
    <span class="sr-only">{{ label }}</span>
    <div
      v-for="n in count"
      :key="n"
      class="loading-card"
      aria-hidden="true"
    >
      <span class="picture" /><span class="line" /><span class="line short" />
    </div>
  </div>
</template>
<style scoped>
.loading-cards {
  display: grid;
  gap: 14px;
  margin-block: 16px;
}
.grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.loading-card {
  display: grid;
  gap: 14px;
  padding: 20px;
  border: 1px solid var(--hairline);
  border-radius: 22px;
  background: var(--surface);
}
.picture,
.line {
  display: block;
  border-radius: 10px;
  background: var(--surface-2);
  animation: breathe 1.5s ease-in-out infinite alternate;
}
.picture {
  height: 80px;
}
.grid .picture {
  height: auto;
  aspect-ratio: 1;
}
.line {
  height: 18px;
  width: 80%;
}
.short {
  width: 55%;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
@keyframes breathe {
  to {
    opacity: 0.4;
  }
}
@media (prefers-reduced-motion: reduce) {
  .picture,
  .line {
    animation: none;
  }
}
</style>
