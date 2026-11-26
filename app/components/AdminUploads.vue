<script setup lang="ts">
const result = ref<{ dryRun: boolean; candidates: number; deleted: number } | null>(null),
  busy = ref(false),
  error = ref('')
async function inspect(dryRun = true) {
  busy.value = true
  error.value = ''
  try {
    result.value = await $fetch<{ dryRun: boolean; candidates: number; deleted: number }>(
      '/api/admin/uploads/cleanup',
      { method: 'POST', body: { dryRun } },
    )
  } catch {
    error.value = 'Kunne ikke kontrollere uploads. Ingen yderligere filer er slettet.'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <section class="upload-maintenance">
    <h2>Uploads og oprydning</h2>
    <p>
      Højst 60 nye filer pr. time og 2 GB pr. døgn pr. forbindelse. Afbrudte uploads kan ryddes op
      efter 72 timer. Filer i brug, gamle uploads uden sporing og filer fra det andet miljø er
      beskyttet.
    </p>
    <button
      class="chip"
      :disabled="busy"
      @click="inspect()"
    >
      {{ busy ? 'Kontrollerer…' : 'Undersøg ubrugte uploads' }}
    </button>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
    </p>
    <template v-if="result"
      ><p role="status">
        {{
          result.dryRun
            ? `${result.candidates} ubrugte uploads kan slettes.`
            : `${result.deleted} ubrugte uploads blev slettet.`
        }}
      </p>
      <button
        v-if="result.dryRun && result.candidates"
        class="btn secondary"
        :disabled="busy"
        @click="inspect(false)"
      >
        Slet {{ result.candidates }} ubrugte uploads
      </button></template
    >
    <p>Den daglige backup starter også oprydningen automatisk.</p>
  </section>
</template>
<style scoped>
.upload-maintenance {
  margin: 20px 0;
  padding: 22px;
  border: 1px solid var(--hairline);
  border-radius: 22px;
  background: var(--surface);
}
p {
  font-size: 13px;
  color: var(--muted);
  line-height: 1.6;
}
</style>
