<script setup lang="ts">
import type { ScheduledPush } from '../../shared/types/scheduled-push'
type Job = Omit<ScheduledPush, 'delivered' | 'lease'>
const jobs = ref<Job[]>([])
const users = ref<string[]>([])
const title = ref('')
const body = ref('')
const url = ref('/')
const at = ref('')
const audience = ref('all')
const recipients = ref<string[]>([])
const search = ref('')
const busy = ref(false)
const loading = ref(true)
const error = ref('')
const success = ref('')
const visibleUsers = computed(() =>
  users.value.filter((n) =>
    n.toLocaleLowerCase('da').includes(search.value.toLocaleLowerCase('da')),
  ),
)
const labels = {
  scheduled: 'Planlagt',
  failed: 'Fejlet',
  cancelled: 'Annulleret',
  sent: 'Afsendt',
  development: 'Lokal test · sendes ikke',
}
const date = (value: string) =>
  new Date(value).toLocaleString('da-DK', {
    timeZone: 'Europe/Copenhagen',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
async function load() {
  try {
    const data = await $fetch<{ jobs: Job[]; users: string[] }>('/api/admin/scheduled-push')
    jobs.value = data.jobs
    users.value = data.users
  } catch {
    error.value = 'Kunne ikke hente planlagte beskeder.'
  } finally {
    loading.value = false
  }
}
onMounted(load)
async function submit() {
  busy.value = true
  error.value = ''
  success.value = ''
  try {
    const job = await $fetch<Job>('/api/admin/scheduled-push', {
      method: 'POST',
      body: {
        title: title.value,
        body: body.value,
        url: url.value,
        at: at.value,
        recipients: audience.value === 'all' ? null : recipients.value,
      },
    })
    if (job.status === 'failed') error.value = job.error || 'Planlægningen fejlede.'
    else {
      success.value =
        job.status === 'development'
          ? 'Gemt som lokal test. Der bliver ikke sendt push herfra.'
          : `Beskeden er planlagt til ${date(job.at)}.`
      title.value = ''
      body.value = ''
      at.value = ''
      recipients.value = []
    }
    await load()
  } catch (e: any) {
    error.value = e?.data?.statusMessage || 'Kunne ikke gemme beskeden.'
  } finally {
    busy.value = false
  }
}
async function change(id: string, action: 'cancel' | 'retry') {
  busy.value = true
  error.value = ''
  success.value = ''
  try {
    await $fetch('/api/admin/scheduled-push', { method: 'PATCH', body: { id, action } })
    await load()
  } catch (e: any) {
    error.value = e?.data?.statusMessage || 'Kunne ikke ændre beskeden.'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <section class="scheduled-push">
    <h2>Planlagte pushbeskeder</h2>
    <p>
      Opret en besked til alle eller bestemte brugere. Afsendelsen respekterer indstillingen
      “Beskeder fra admin”.
    </p>
    <form
      class="form"
      @submit.prevent="submit"
    >
      <label class="field"
        >Overskrift<input
          v-model="title"
          required
          maxlength="100"
      /></label>
      <label class="field"
        >Besked<textarea
          v-model="body"
          required
          maxlength="1000"
          rows="3"
        />
      </label>
      <label class="field"
        >Dato og klokkeslæt<input
          v-model="at"
          type="datetime-local"
          required
      /></label>
      <label class="field"
        >Åbn side ved tryk<input
          v-model="url"
          required
          maxlength="500"
          placeholder="/spil/oevrige"
        /><small>Et link i appen, fx /marked eller /spil/oevrige.</small></label
      >
      <label class="field"
        >Modtagere<select v-model="audience">
          <option value="all">Alle med notifikationer slået til</option>
          <option value="selected">Vælg brugere</option>
        </select></label
      >
      <fieldset v-if="audience === 'selected'">
        <legend>Vælg én eller flere · {{ recipients.length }} valgt</legend>
        <input
          v-model="search"
          type="search"
          placeholder="Søg"
          aria-label="Søg efter modtagere"
        />
        <div class="recipients">
          <label
            v-for="name in visibleUsers"
            :key="name"
            ><input
              v-model="recipients"
              type="checkbox"
              :value="name"
            />{{ name }}</label
          >
        </div>
        <p v-if="!visibleUsers.length">Ingen brugere fundet.</p>
      </fieldset>
      <button
        class="btn"
        :disabled="busy || loading || (audience === 'selected' && !recipients.length)"
      >
        {{ busy ? 'Gemmer…' : 'Planlæg besked' }}
      </button>
    </form>
    <p
      v-if="error"
      class="error"
      role="alert"
    >
      {{ error }}
      <button
        v-if="loading === false && !users.length"
        class="chip"
        @click="load"
      >
        Prøv igen
      </button>
    </p>
    <p
      v-if="success"
      class="success"
      role="status"
    >
      {{ success }}
    </p>
    <h3>Beskeder</h3>
    <button
      class="chip"
      :disabled="busy"
      @click="load"
    >
      Opdater liste
    </button>
    <p v-if="loading">Henter…</p>
    <p v-else-if="!jobs.length">Ingen planlagte beskeder endnu.</p>
    <article
      v-for="job in jobs"
      :key="job.id"
    >
      <div class="job-heading">
        <strong>{{ job.title }}</strong
        ><span>{{ labels[job.status] }}</span>
      </div>
      <p>{{ job.body }}</p>
      <small
        >{{ date(job.at) }} ·
        {{ job.recipients === null ? 'Alle' : job.recipients.join(', ') }}</small
      >
      <p
        v-if="job.error"
        class="error"
      >
        {{ job.error }}
      </p>
      <div
        class="job-actions"
        v-if="!['sent', 'cancelled'].includes(job.status)"
      >
        <button
          class="chip"
          :disabled="busy"
          @click="change(job.id, 'cancel')"
        >
          Annuller
        </button>
        <button
          v-if="job.status === 'failed' && Date.parse(job.at) > Date.now() + 60000"
          class="chip"
          :disabled="busy"
          @click="change(job.id, 'retry')"
        >
          Prøv planlægning igen
        </button>
      </div>
    </article>
  </section>
</template>
<style scoped>
.scheduled-push {
  padding: 22px;
  border: 1px solid var(--hairline);
  border-radius: 22px;
  background: var(--surface);
  min-width: 0;
}
h2 {
  font-size: 20px;
}
p,
small {
  overflow-wrap: anywhere;
  color: var(--muted);
}
.form {
  display: grid;
  gap: 16px;
  margin-block: 20px;
}
select,
textarea,
input:not([type='checkbox']) {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
fieldset {
  border: 1px solid var(--hairline);
  border-radius: 14px;
  padding: 12px;
  min-width: 0;
}
.recipients {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 4px;
}
.recipients label {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  overflow-wrap: anywhere;
}
article {
  padding-block: 18px;
  border-bottom: 1px solid var(--hairline);
}
.job-heading,
.job-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.job-heading span {
  font-size: 12px;
  color: var(--muted);
}
.job-actions {
  margin-top: 12px;
}
.error {
  color: var(--danger, #e5576d);
}
.success {
  color: var(--success, #4ba56a);
}
</style>
