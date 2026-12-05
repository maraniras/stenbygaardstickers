<script setup lang="ts">
defineProps<{
  locked: boolean
  busy: boolean
  backgroundStatus: string
  pushStatus: string
  opensAt: string | null
}>()
const opening = defineModel<string>({ required: true })
defineEmits<{ save: [] }>()
</script>
<template>
  <section class="market-card">
    <h2>Åbning af Bananbørsen</h2>
    <p class="market-subtle">
      {{
        locked
          ? 'Bananbørsen er startet. Den oprindelige startdato er låst.'
          : 'På den valgte dato kl. 08.00 starter kurser og handel automatisk. Startkurs og risiko låses ved åbningen.'
      }}
    </p>
    <p
      v-if="['not-configured', 'failed', 'pending'].includes(backgroundStatus)"
      class="err"
    >
      Baggrundsberegningen er ikke klar. Kontrollér QSTASH_TOKEN i Production.
    </p>
    <label
      >Startdato · åbner kl. 08.00<input
        v-model="opening"
        type="date"
        :disabled="locked || busy"
    /></label>
    <button
      class="btn"
      :disabled="locked || busy"
      @click="$emit('save')"
    >
      {{ locked ? 'Startdato låst' : busy ? 'Gemmer…' : 'Gem startdato' }}
    </button>
    <p
      v-if="!locked && opensAt && ['not-configured', 'failed', 'pending'].includes(pushStatus)"
      class="err"
    >
      Åbningspåmindelser mangler opsætning eller planlægning. Kontrollér QSTASH_TOKEN i Production
      og gem startdatoen igen.
    </p>
  </section>
</template>
<style scoped>
label {
  display: grid;
  gap: 7px;
  margin: 16px 0;
  font-size: 12px;
  font-weight: 700;
}
input {
  min-height: 46px;
  min-width: 0;
  box-sizing: border-box;
  width: 100%;
  font: inherit;
  font-size: 16px;
  padding: 10px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
}
:disabled {
  opacity: 0.45;
}
</style>
