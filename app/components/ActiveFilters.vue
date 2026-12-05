<script setup lang="ts">
defineProps<{ filters: { id: string; label: string }[] }>()
defineEmits<{ remove: [id: string]; reset: [] }>()
</script>
<template>
  <div
    v-if="filters.length"
    class="active-filters"
    role="group"
    aria-label="Aktive filtre"
  >
    <button
      v-for="filter in filters"
      :key="filter.id"
      class="chip"
      :aria-label="`Fjern filter: ${filter.label}`"
      @click="$emit('remove', filter.id)"
    >
      {{ filter.label }} <span aria-hidden="true">×</span>
    </button>
    <button
      class="chip reset"
      @click="$emit('reset')"
    >
      Nulstil filtre
    </button>
  </div>
</template>
<style scoped>
.active-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-block: 12px;
}
button {
  min-height: 44px;
}
.reset {
  background: transparent;
  text-decoration: underline;
}
</style>
