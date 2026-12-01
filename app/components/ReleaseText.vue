<script setup lang="ts">
const props = defineProps<{ text: string }>()
// Render text through Vue, including markup-looking text; never inject HTML.
const parts = computed(() => props.text.split(/(\*\*[^*]+\*\*)/g))
</script>
<template>
  <template
    v-for="(part, index) in parts"
    :key="index"
  >
    <strong v-if="part.startsWith('**') && part.endsWith('**')">{{ part.slice(2, -2) }}</strong>
    <template v-else>{{ part }}</template>
  </template>
</template>
