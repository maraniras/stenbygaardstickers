<script setup lang="ts">
withDefaults(defineProps<{ label?: string; variant?: 'clean' | 'emil'; compact?: boolean }>(), {
  label: 'Henter indhold…',
  variant: 'clean',
})
</script>
<template>
  <div
    class="app-loading"
    :class="[variant, { compact }]"
    role="status"
    aria-live="polite"
  >
    <div
      class="loading-mark"
      aria-hidden="true"
    >
      <span class="loading-orbit" />
      <img
        v-if="variant === 'emil'"
        src="/marker.png"
        alt=""
        width="64"
        height="64"
      />
    </div>
    <p>{{ label }}</p>
  </div>
</template>
<style scoped>
.app-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  min-height: 220px;
  padding: 28px 16px;
  color: var(--muted);
}
.compact {
  min-height: 0;
  padding: 16px;
  gap: 10px;
}
.loading-mark {
  position: relative;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
}
.loading-orbit {
  position: absolute;
  inset: 0;
  border: 2px solid var(--accent-soft);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: loading-turn 0.9s linear infinite;
}
.emil .loading-mark {
  width: 94px;
  height: 94px;
}
.emil .loading-orbit {
  border-width: 3px;
  animation-duration: 1.8s;
}
.loading-mark img {
  width: 64px;
  height: 64px;
  object-fit: contain;
  animation: loading-breathe 1.8s ease-in-out infinite;
}
.app-loading p {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  text-align: center;
}
@keyframes loading-turn {
  to {
    transform: rotate(360deg);
  }
}
@keyframes loading-breathe {
  50% {
    transform: translateY(-3px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .loading-orbit,
  .loading-mark img {
    animation: none;
  }
}
</style>
