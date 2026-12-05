<script setup lang="ts">
import type { ThemeOverride } from '../composables/useTheme'
const { themeOverride, setThemeOverride } = useTheme()
const options: { value: ThemeOverride; label: string }[] = [
  { value: 'auto', label: 'Automatisk' },
  { value: 'normal', label: 'Normal' },
  { value: 'paaske', label: 'Påske' },
  { value: 'halloween', label: 'Halloween' },
  { value: 'jul', label: 'Jul' },
]
</script>
<template>
  <section
    class="admin-theme"
    aria-labelledby="admin-theme-title"
  >
    <h2 id="admin-theme-title">Dit sæsontema</h2>
    <p>Vælg temaet til din egen visning på denne enhed. Automatisk følger årstiden.</p>
    <div
      class="theme-options"
      role="group"
      aria-label="Dit sæsontema"
    >
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        :aria-pressed="themeOverride === option.value"
        @click="setThemeOverride(option.value)"
      >
        {{ option.label }}
      </button>
    </div>
  </section>
</template>
<style scoped>
.admin-theme {
  padding: 22px;
  border: 1px solid var(--hairline);
  border-radius: 22px;
  background: var(--surface);
}
h2 {
  font-size: 20px;
}
p {
  margin: 10px 0 16px;
  color: var(--muted);
  font-size: 13px;
}
.theme-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
button {
  min-height: 44px;
  padding: 10px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
  font-weight: 700;
}
button[aria-pressed='true'] {
  background: var(--accent);
  color: var(--on-accent);
  border-color: var(--accent);
}
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
</style>
