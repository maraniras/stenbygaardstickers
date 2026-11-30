<script setup lang="ts">
defineProps<{ src: string; name: string; darkBackground?: boolean }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <AppDialog
    :label="`${name} · logo i stor størrelse`"
    fullscreen
    @close="emit('close')"
  >
    <section class="company-logo-zoom">
      <header>
        <h2>{{ name }}</h2>
        <button
          type="button"
          aria-label="Luk logo"
          @click="emit('close')"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </header>
      <div
        class="artwork"
        :class="{ 'dark-background': darkBackground }"
      >
        <img
          :src="src"
          :alt="`${name} logo`"
          draggable="false"
        />
      </div>
    </section>
  </AppDialog>
</template>

<style scoped>
.company-logo-zoom {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: max(16px, env(safe-area-inset-top)) max(18px, env(safe-area-inset-right))
    max(16px, env(safe-area-inset-bottom)) max(18px, env(safe-area-inset-left));
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: none;
  gap: 16px;
}
h2 {
  margin: 0;
  font-size: 20px;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
button {
  display: grid;
  place-items: center;
  flex: none;
  width: 48px;
  height: 48px;
  padding: 12px;
  border: 1px solid var(--hairline);
  border-radius: 50%;
  background: var(--surface-2);
  color: var(--text);
  cursor: pointer;
}
button svg {
  width: 24px;
  height: 24px;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
.artwork {
  position: relative;
  flex: 1;
  min-height: 0;
  margin: 18px auto;
  width: 100%;
  max-width: 900px;
}
.dark-background {
  background: #173323;
  border-radius: 24px;
}
.dark-background img {
  padding: 24px;
}
.artwork img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  user-select: none;
}
</style>
