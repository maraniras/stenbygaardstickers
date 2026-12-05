<script setup lang="ts">
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="crossword-animation-lock"
      aria-label="Krydsordets afslutningsanimation afspilles"
      aria-busy="true"
      @cancel.prevent
    />
  </Teleport>
</template>

<style scoped>
.crossword-animation-lock {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100dvh;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: wait;
  touch-action: none;
}
.crossword-animation-lock::backdrop {
  background: transparent;
}
</style>
