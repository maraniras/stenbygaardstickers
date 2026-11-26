<script setup lang="ts">
import {
  FEATURES,
  FEATURE_MODES,
  type FeatureConfig,
  type FeatureId,
} from '../../shared/utils/features'
const draft = ref<FeatureConfig>(),
  error = ref(''),
  message = ref(''),
  busy = ref(false)
async function load() {
  try {
    draft.value = await $fetch<FeatureConfig>('/api/features')
    for (const f of FEATURES)
      draft.value.rules[f.id] ??= { mode: f.id === 'sport' ? 'hidden' : 'existing', opensAt: null }
    error.value = ''
  } catch {
    error.value = 'Kunne ikke hente indstillinger.'
  }
}
function setTime(id: FeatureId, event: Event) {
  const value = (event.target as HTMLInputElement).value
  draft.value!.rules[id]!.opensAt = value ? new Date(value).toISOString() : null
}
function localTime(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
async function save() {
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    draft.value = await $fetch<FeatureConfig>('/api/admin/features', {
      method: 'PUT',
      body: draft.value,
    })
    await useFeatures().reload()
    message.value = 'Områderne er opdateret.'
  } catch (err: any) {
    error.value = err?.data?.statusMessage || 'Kunne ikke gemme.'
  } finally {
    busy.value = false
  }
}
onMounted(load)
</script>
<template>
  <section class="admin-features">
    <h2>Områder og tilgængelighed</h2>
    <p>
      Disse indstillinger kan begrænse adgang. Spillets egne sæsoner, starttider og indsatsregler
      gælder stadig. Krydsordsstart og pushbeskeder sættes under Krydsord; aktieåbning under
      Aktiemarked.
    </p>
    <form
      v-if="draft"
      @submit.prevent="save"
    >
      <fieldset
        v-for="f in FEATURES"
        :key="f.id"
        :disabled="busy"
      >
        <legend>{{ f.label }}</legend>
        <label
          >Status<select v-model="draft.rules[f.id]!.mode">
            <option
              v-for="(label, id) in FEATURE_MODES"
              :key="id"
              :value="id"
            >
              {{ label }}
            </option>
          </select></label
        >
        <label v-if="draft.rules[f.id]!.mode === 'scheduled'"
          >Åbningstid<input
            type="datetime-local"
            :value="localTime(draft.rules[f.id]!.opensAt)"
            required
            @change="setTime(f.id, $event)"
        /></label>
      </fieldset>
      <button
        class="btn"
        :disabled="busy"
      >
        {{ busy ? 'Gemmer…' : 'Gem områder' }}
      </button>
    </form>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
    </p>
    <button
      v-if="!draft"
      class="chip"
      @click="load"
    >
      Hent igen
    </button>
    <p
      v-if="message"
      role="status"
    >
      {{ message }}
    </p>
  </section>
</template>
<style scoped>
.admin-features {
  padding: 22px;
  border: 1px solid var(--hairline);
  border-radius: 22px;
  margin: 20px 0;
  background: var(--surface);
}
.admin-features p {
  font-size: 13px;
  color: var(--muted);
}
fieldset {
  border: 1px solid var(--hairline);
  border-radius: 14px;
  margin: 12px 0;
  padding: 12px;
}
label {
  display: block;
  font-size: 13px;
}
select,
input {
  display: block;
  min-height: 44px;
  width: 100%;
  margin-top: 5px;
}
</style>
