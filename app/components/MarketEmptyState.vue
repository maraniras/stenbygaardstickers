<script setup lang="ts">
defineProps<{ title: string; description: string }>()
</script>
<template>
  <div class="market-empty">
    <h3>{{ title }}</h3>
    <p>{{ description }}</p>
    <div
      v-if="$slots.default"
      class="actions"
    >
      <slot />
    </div>
  </div>
</template>
<style scoped>
.market-empty {
  padding: 20px 0;
}
h3 {
  margin: 0 0 7px;
  color: var(--text);
  font-size: 16px;
}
p {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}
.actions :deep(a),
.actions :deep(button) {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
}
</style>
