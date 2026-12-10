<script setup lang="ts">
import type { BananasplitLaunch } from '../../shared/types/bananasplit-launch'
const launch = useBananasplitLaunch()
const config = ref<BananasplitLaunch | null>(null)
const at = ref(''),
  busy = ref(false),
  error = ref(''),
  message = ref('')
const opened = computed(
  () => !!config.value?.opensAt && launch.clock.value >= Date.parse(config.value.opensAt),
)
const local = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Copenhagen',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })
        .format(new Date(iso))
        .replace(' ', 'T')
    : ''
async function load() {
  try {
    config.value = await $fetch<BananasplitLaunch>('/api/admin/bananasplit-launch')
    at.value = local(config.value.opensAt)
    error.value = ''
  } catch {
    error.value = 'Kunne ikke hente åbningstiden.'
  }
}
async function save() {
  if (!config.value || busy.value) return
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    const result = await $fetch<BananasplitLaunch & { pushStatus: string }>(
      '/api/admin/bananasplit-launch',
      {
        method: 'PUT',
        body: { revision: config.value.revision, opensAt: at.value || null },
        retry: 0,
      },
    )
    config.value = result
    at.value = local(result.opensAt)
    await launch.reload()
    message.value =
      result.pushStatus === 'failed'
        ? 'Åbningstiden er gemt. Pushbeskeden afventer automatisk genforsøg.'
        : !result.opensAt
          ? 'Åbningstiden er fjernet. Spillet vises som Kommer snart.'
          : result.pushStatus === 'development'
            ? 'Åbningstiden er gemt lokalt. Pushbeskeden sendes først på drift.'
            : 'Åbningstiden er gemt, og pushbeskeden er planlagt.'
  } catch (e: any) {
    error.value = e?.data?.statusMessage || 'Kunne ikke gemme åbningstiden.'
  } finally {
    busy.value = false
  }
}
onMounted(load)
</script>
<template>
  <section class="launch-settings">
    <h2>Bananasplit · åbning</h2>
    <p>
      Indtil åbningen vises Kommer snart i casinoet. Vælger du en dato, vises en nedtælling, og der
      sendes automatisk en pushbesked ved åbningen.
    </p>
    <form
      v-if="config"
      @submit.prevent="save"
    >
      <label
        >Releasedato og klokkeslæt<input
          v-model="at"
          type="datetime-local"
          :disabled="busy || opened" /></label
      ><small>Lad feltet stå tomt, hvis datoen ikke er klar endnu.</small
      ><button
        v-if="!opened"
        class="btn"
        :disabled="busy"
      >
        {{ busy ? 'Gemmer…' : 'Gem åbningstid' }}
      </button>
      <p v-else>Bananasplit er åbnet. Åbningstidspunktet er låst.</p>
    </form>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
      <button
        class="chip"
        @click="load"
      >
        Hent igen
      </button>
    </p>
    <p
      v-if="message"
      role="status"
    >
      {{ message }}
    </p>
  </section>
</template>
<style scoped>
.launch-settings {
  margin: 20px 0;
  padding: 20px;
  border: 1px solid var(--hairline);
  border-radius: 20px;
  background: var(--surface);
}
h2 {
  font-size: 19px;
}
p,
small {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}
form {
  display: grid;
  gap: 10px;
  margin-top: 15px;
}
label {
  display: grid;
  gap: 6px;
  font-size: 13px;
}
input {
  min-height: 46px;
  width: 100%;
  box-sizing: border-box;
}
button {
  justify-self: start;
}
</style>
