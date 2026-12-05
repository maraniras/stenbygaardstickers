<script setup lang="ts">
import type { MarketCompany, MarketPriceAlert } from '../../shared/types/market'
import { marketNumber } from '../utils/marketFormat'
const props = defineProps<{
  company: MarketCompany
  price: number
  quoteAt?: string | null
  refreshAt?: string
  demo?: boolean
}>()
type PublicAlert = Omit<MarketPriceAlert, 'name' | 'lease' | 'checkedAt'>
const { name, notify } = useUser()
const alarms = useState<PublicAlert[]>('market-user-alerts', () => [])
const alertOwner = useState<string | null>('market-alerts-owner', () => null)
const demoAlarms = useState<PublicAlert[]>('market-demo-alerts', () => [])
const target = ref<number | string>('')
const targetInput = ref<HTMLInputElement>()
const loading = ref(false)
let loadRevision = 0
const busy = ref(false),
  error = ref(''),
  saved = ref(false)
const listed = computed(() =>
  (props.demo ? demoAlarms.value : alertOwner.value === name.value ? alarms.value : []).filter(
    (a) => a.companyId === props.company.id,
  ),
)
const valid = computed(
  () =>
    Number.isFinite(Number(target.value)) &&
    Number(target.value) > 0 &&
    Number(target.value) !== props.price,
)
const direction = computed(() =>
  Number(target.value) > props.price ? ('above' as const) : ('below' as const),
)
async function load() {
  if (busy.value) return
  const revision = ++loadRevision
  if (props.demo || !name.value) {
    loading.value = false
    error.value = ''
    return
  }
  const owner = name.value,
    token = userToken()
  loading.value = true
  try {
    const result = await $fetch<PublicAlert[]>('/api/market/alerts', {
      headers: { 'x-user-token': token },
    })
    if (revision === loadRevision && owner === name.value && token === userToken()) {
      alarms.value = result
      alertOwner.value = owner
      error.value = ''
    }
  } catch {
    if (revision === loadRevision && owner === name.value && token === userToken())
      error.value = 'Kursalarmerne kunne ikke hentes. Prøv igen.'
  } finally {
    if (revision === loadRevision) loading.value = false
  }
}
async function create() {
  if (!valid.value || busy.value || !name.value) return
  loadRevision++
  loading.value = false
  busy.value = true
  error.value = ''
  saved.value = false
  try {
    const owner = name.value
    const body = { companyId: props.company.id, target: Number(target.value) }
    if (props.demo) {
      demoAlarms.value.push({
        ...body,
        id: crypto.randomUUID(),
        direction: direction.value,
        createdAt: new Date().toISOString(),
      })
    } else {
      const alarm = await $fetch<PublicAlert>('/api/market/alerts', {
        method: 'POST',
        headers: { 'x-user-token': userToken() },
        body,
      })
      if (owner === name.value) {
        if (alertOwner.value !== owner) alarms.value = []
        alertOwner.value = owner
        alarms.value.push(alarm)
      }
    }
    target.value = ''
    saved.value = true
  } catch (err: any) {
    error.value = err?.data?.statusMessage || 'Alarmen kunne ikke oprettes'
  } finally {
    busy.value = false
  }
}
async function remove(id: string) {
  if (busy.value) return
  loadRevision++
  loading.value = false
  busy.value = true
  error.value = ''
  try {
    const owner = name.value
    if (props.demo) demoAlarms.value = demoAlarms.value.filter((a) => a.id !== id)
    else {
      await $fetch(`/api/market/alerts/${id}`, {
        method: 'DELETE',
        headers: { 'x-user-token': userToken() },
      })
      if (owner === name.value) alarms.value = alarms.value.filter((a) => a.id !== id)
    }
  } catch {
    error.value = 'Alarmen kunne ikke fjernes. Prøv igen.'
  } finally {
    busy.value = false
  }
}
onMounted(load)
watch(() => props.refreshAt ?? props.quoteAt, load)
watch(name, () => {
  alarms.value = []
  void load()
})
</script>
<template>
  <section class="market-card price-alerts">
    <h2>Kursalarmer</h2>
    <p
      v-if="!name"
      class="market-subtle"
    >
      <NuxtLink to="/mig">Log ind</NuxtLink> for at oprette personlige kursalarmer.
    </p>
    <template v-else>
      <p class="market-subtle">
        Få en pushbesked, når {{ company.ticker }} når din valgte kurs. Alarmen slettes, når
        beskeden er sendt.
      </p>
      <form @submit.prevent="create">
        <label :for="`alarm-target-${company.id}`">Kurs i bananer</label>
        <div class="alert-input">
          <input
            ref="targetInput"
            :id="`alarm-target-${company.id}`"
            v-model="target"
            type="number"
            inputmode="decimal"
            min="0.01"
            max="1000000"
            step="0.01"
            placeholder="Fx 25"
            :disabled="busy || (!demo && !quoteAt)"
          /><button
            class="btn"
            :disabled="busy || !valid || (!demo && !quoteAt)"
          >
            Opret alarm
          </button>
        </div>
        <p
          v-if="valid"
          class="market-subtle"
          role="status"
        >
          Giv besked ved {{ direction === 'above' ? 'stigning til' : 'fald til' }}
          {{ marketNumber(Number(target)) }} 🍌 · nu {{ marketNumber(price) }} 🍌
        </p>
        <p
          v-else-if="!demo && !quoteAt"
          class="market-subtle"
        >
          Alarmer kan oprettes, når Bananbørsen er åbnet.
        </p>
      </form>
      <p
        v-if="notify['market-alerts'] === false"
        class="market-subtle"
      >
        Push for kursalarmer er slået fra.
        <NuxtLink to="/notifikationer">Slå dem til her.</NuxtLink>
      </p>
      <p
        v-else
        class="market-subtle"
      >
        <NuxtLink to="/notifikationer">Kontrollér, at push er slået til på din enhed.</NuxtLink>
        Uden aktivitet kontrolleres kurserne cirka hvert 15. minut.
      </p>
      <p
        v-if="saved"
        role="status"
        class="market-subtle"
      >
        {{ demo ? 'Demoalarm oprettet — ingen push sendes.' : 'Kursalarmen er oprettet.' }}
      </p>
      <p
        v-if="error"
        role="alert"
        class="err"
      >
        {{ error }}
        <button
          type="button"
          class="chip"
          @click="load"
        >
          Hent igen
        </button>
      </p>
      <ul v-if="listed.length">
        <li
          v-for="alarm in listed"
          :key="alarm.id"
        >
          <span
            ><b>{{ alarm.direction === 'above' ? '↑' : '↓' }} {{ marketNumber(alarm.target) }} 🍌</b
            ><small>{{
              alarm.triggeredAt
                ? 'Kursen er nået · afventer push'
                : alarm.direction === 'above'
                  ? 'Ved stigning'
                  : 'Ved fald'
            }}</small></span
          ><button
            type="button"
            class="chip"
            :disabled="busy"
            :aria-label="`Slet alarm ved ${marketNumber(alarm.target)} bananer`"
            @click="remove(alarm.id)"
          >
            Slet
          </button>
        </li>
      </ul>
      <MarketEmptyState
        v-else-if="!loading && !error"
        title="Ingen kursalarmer på dette firma"
        :description="
          !demo && !quoteAt
            ? 'Du kan oprette din første alarm her, når Bananbørsen er åbnet.'
            : 'Vælg en kurs over eller under den aktuelle. Vi sender en pushbesked, når kursen rammes, og fjerner derefter alarmen.'
        "
      >
        <button
          v-if="demo || quoteAt"
          type="button"
          class="chip"
          @click="targetInput?.focus()"
        >
          Vælg en kurs
        </button>
      </MarketEmptyState>
    </template>
  </section>
</template>
<style scoped>
label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 7px;
}
.alert-input {
  display: flex;
  gap: 8px;
}
input {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
  padding: 10px;
  font: inherit;
  font-size: 15px;
}
.alert-input button {
  flex: none;
  min-height: 44px;
}
ul {
  list-style: none;
  padding: 0;
  margin: 16px 0 0;
}
li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid var(--hairline);
}
small {
  display: block;
  font-size: 11px;
  color: var(--muted);
  margin-top: 4px;
}
a {
  color: var(--text);
}
</style>
