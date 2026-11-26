<script setup lang="ts">
const status = ref<any>(null),
  error = ref(''),
  busy = ref(false),
  feature = ref('Alle')
async function load() {
  busy.value = true
  error.value = ''
  try {
    status.value = await $fetch('/api/admin/operations')
  } catch {
    error.value = 'Kunne ikke hente driftsstatus'
  } finally {
    busy.value = false
  }
}
async function retryOutbox() {
  try {
    await $fetch('/api/admin/outbox/retry', { method: 'POST' })
    await load()
  } catch {
    error.value = 'Kunne ikke klargøre genforsøg.'
  }
}
const events = computed(
  () =>
    status.value?.events.filter(
      (item: any) => feature.value === 'Alle' || item.feature === feature.value,
    ) ?? [],
)
const features = computed(() => [
  'Alle',
  ...new Set<string>((status.value?.events ?? []).map((item: any) => item.feature)),
])
const when = (value: string) =>
  new Date(value).toLocaleString('da-DK', {
    timeZone: 'Europe/Copenhagen',
    dateStyle: 'short',
    timeStyle: 'short',
  })
const pushLabel = (value: string) =>
  (
    ({
      development: 'Kun aktiv i drift',
      'not-configured': 'Mangler opsætning',
      ready: 'Klar',
      unscheduled: 'Intet tidspunkt valgt',
      pending: 'Afventer planlægning',
      failed: 'Planlægning fejlede',
      scheduled: 'Planlagt',
      queued: 'Planlagt',
      sent: 'Sendt',
      expired: 'Tidspunkt passeret',
      overdue: 'Forsinket – kontrollér opgaven',
      ok: 'Seneste kørsel lykkedes',
    }) as Record<string, string>
  )[value] ?? value
const seasonalCounts = computed(() => {
  const counts: Record<string, number> = {}
  for (const job of status.value?.seasonal?.jobs ?? [])
    counts[job.status] = (counts[job.status] ?? 0) + 1
  return Object.entries(counts)
    .map(([key, count]) => `${pushLabel(key)}: ${count}`)
    .join(' · ')
})
onMounted(load)
</script>
<template>
  <section class="operations">
    <h2>Driftsoverblik</h2>
    <button
      class="chip"
      :disabled="busy"
      @click="load"
    >
      {{ busy ? 'Henter…' : 'Opdater' }}
    </button>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
    </p>
    <template v-if="status"
      ><p>Senest kontrolleret: {{ when(status.at) }}</p>
      <p
        v-if="status.errors.length"
        role="alert"
      >
        Kunne ikke kontrollere: {{ status.errors.join(', ') }}
      </p>
      <dl>
        <div>
          <dt>Seneste backup</dt>
          <dd>
            {{ status.lastBackup ? when(status.lastBackup.createdAt) : 'Ingen backup fundet' }}
          </dd>
        </div>
        <div
          v-for="(value, key) in status.services"
          :key="key"
        >
          <dt>{{ key }}</dt>
          <dd>{{ value ? 'Konfigureret' : 'Ikke konfigureret' }}</dd>
        </div>
      </dl>
      <h3>Tidsbestemte beskeder</h3>
      <p v-if="status.seasonal">{{ pushLabel(status.seasonal.status) }} · {{ seasonalCounts }}</p>
      <NuxtLink to="/admin/julebeskeder">Se alle julebeskeder →</NuxtLink>
      <p
        v-for="puzzle in status.puzzles"
        :key="puzzle.title"
      >
        {{ puzzle.title }} · {{ pushLabel(puzzle.status) }}
        <span v-if="puzzle.opensAt"> · {{ when(puzzle.opensAt) }}</span>
      </p>
      <p
        v-if="status.backupOverdue"
        role="alert"
      >
        Den daglige backup mangler eller er over 36 timer gammel.
      </p>
      <h3>Planlagte opgaver</h3>
      <p v-if="status.outbox">
        Baggrundskø: {{ status.outbox.effects }} badgeopdateringer ·
        {{ status.outbox.pending }} beskeder afventer · {{ status.outbox.failed }} beskeder kræver
        genforsøg.
      </p>
      <button
        v-if="status.outbox?.failed"
        class="chip"
        @click="retryOutbox"
      >
        Klargør genforsøg
      </button>
      <p v-if="!status.jobs?.length">
        Ingen kørsler registreret endnu. Kontrollen begynder med denne version.
      </p>
      <ol>
        <li
          v-for="job in status.jobs"
          :key="job.id"
          :class="{ failure: ['failed', 'overdue'].includes(job.status) }"
        >
          <b>{{ job.label }} · {{ pushLabel(job.status) }}</b>
          <span v-if="job.expectedAt">Forventet: {{ when(job.expectedAt) }}</span>
          <span v-if="job.succeededAt">Senest kørt: {{ when(job.succeededAt) }}</span>
          <span v-if="job.failedAt">Seneste fejl: {{ when(job.failedAt) }}</span>
        </li>
      </ol>
      <p>En vellykket kørsel bekræfter serveropgaven; den garanterer ikke levering til en enhed.</p>
      <h3>Seneste hændelser</h3>
      <label
        >Område
        <select v-model="feature">
          <option
            v-for="item in features"
            :key="item"
          >
            {{ item }}
          </option>
        </select></label
      >
      <p v-if="!events.length">Ingen registrerede hændelser i dette område.</p>
      <ol>
        <li
          v-for="(item, i) in events"
          :key="i"
          :class="{ failure: item.level === 'error' }"
        >
          <b>{{ item.feature }} · {{ when(item.at) }}</b
          ><span>{{ item.message }}</span
          ><small v-if="item.path">{{ item.path }}</small>
        </li>
      </ol>
      <p class="hint">
        De seneste 100 hændelser. Loggen starter med denne opdatering og erstatter ikke Vercels log.
        Ingen tokens eller beskedindhold gemmes her.
      </p></template
    >
  </section>
</template>
<style scoped>
.operations {
  margin: 20px 0;
  padding: 22px;
  border: 1px solid var(--hairline);
  border-radius: 22px;
  background: var(--surface);
}
.operations p,
.operations dl {
  font-size: 13px;
  color: var(--muted);
}
.operations dl div {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 0;
}
.operations dd {
  margin: 0;
}
.operations ol {
  list-style: none;
  padding: 0;
}
.operations li {
  padding: 12px 0;
  border-bottom: 1px solid var(--hairline);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.operations li span,
.operations li small {
  display: block;
  margin-top: 5px;
}
.operations .failure b {
  color: light-dark(#a63738, #f2a4a4);
}
.operations select {
  min-height: 44px;
  border-radius: 10px;
  padding: 8px;
  color: var(--text);
  background: var(--surface-2);
}
.hint {
  font-size: 11px !important;
}
</style>
