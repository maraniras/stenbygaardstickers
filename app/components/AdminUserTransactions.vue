<script setup lang="ts">
import type { AdminTransactions } from '../../shared/types/admin-transactions'

const props = defineProps<{ name: string }>()
const emit = defineEmits<{ close: [] }>()
const data = ref<AdminTransactions>()
const pending = ref(true)
const error = ref('')
const search = ref('')
const moreBusy = ref(false)
const archiving = ref(false),
  archiveMessage = ref('')
async function archiveOld() {
  archiving.value = true
  archiveMessage.value = ''
  try {
    const result = await $fetch<{ archived: number }>(
      `/api/admin/users/${encodeURIComponent(props.name)}/journal-archive`,
      { method: 'POST' },
    )
    archiveMessage.value = `${result.archived} ældre poster er arkiveret. De kan stadig findes i historikken.`
  } catch {
    archiveMessage.value = 'Arkivering kunne ikke gennemføres. Historikken er bevaret.'
  } finally {
    archiving.value = false
  }
}
const amount = ref<number | null>(null),
  reason = ref(''),
  granting = ref(false),
  grantError = ref(''),
  grantMessage = ref(''),
  grantUncertain = ref(false)
let grantId = ''
async function giveBananas() {
  if (
    granting.value ||
    !amount.value ||
    !Number.isSafeInteger(Number(amount.value)) ||
    Number(amount.value) <= 0 ||
    !reason.value.trim()
  )
    return
  const owner = props.name
  grantId ||= crypto.randomUUID()
  granting.value = true
  grantError.value = ''
  grantMessage.value = ''
  try {
    const result = await $fetch<{ balance: number; applied: boolean }>(
      `/api/admin/users/${encodeURIComponent(owner)}/bananas`,
      {
        method: 'POST',
        body: { id: grantId, amount: Number(amount.value), reason: reason.value },
        retry: 0,
      },
    )
    if (props.name !== owner) return
    grantId = ''
    grantUncertain.value = false
    grantMessage.value = result.applied
      ? 'Bananerne er tilføjet og gemt i historikken.'
      : 'Denne tildeling er allerede gennemført.'
    amount.value = null
    reason.value = ''
    await load()
  } catch (err: any) {
    grantUncertain.value = ![400, 404].includes(err?.statusCode ?? err?.response?.status)
    if (!grantUncertain.value) grantId = ''
    if (props.name === owner)
      grantError.value =
        err?.data?.statusMessage ||
        'Kunne ikke bekræfte tildelingen. Prøv igen med samme beløb og begrundelse.'
  } finally {
    granting.value = false
  }
}
watch(
  () => props.name,
  () => {
    amount.value = null
    reason.value = ''
    grantId = ''
    grantError.value = ''
    grantUncertain.value = false
    grantMessage.value = ''
  },
)
let revision = 0
const transactions = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('da')
  return (data.value?.history ?? []).filter(
    (item) =>
      !query ||
      item.label.toLocaleLowerCase('da').includes(query) ||
      String(item.amount).includes(query),
  )
})
const number = (amount: number) => amount.toLocaleString('da-DK')
const when = (iso: string) =>
  new Date(iso).toLocaleString('da-DK', {
    timeZone: 'Europe/Copenhagen',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
async function load(more = false) {
  const request = ++revision
  pending.value = !more && !data.value
  moreBusy.value = more
  error.value = ''
  try {
    const result = await $fetch<AdminTransactions>(
      `/api/admin/users/${encodeURIComponent(props.name)}/transactions`,
      {
        query: {
          limit: 100,
          search: search.value,
          cursor: more ? data.value?.nextCursor : undefined,
        },
      },
    )
    if (request === revision)
      data.value =
        more && data.value
          ? { ...result, history: [...data.value.history, ...result.history] }
          : result
  } catch (err: any) {
    if (request === revision)
      error.value = err?.data?.statusMessage || 'Kunne ikke hente transaktionerne.'
  } finally {
    if (request === revision) {
      pending.value = false
      moreBusy.value = false
    }
  }
}
watch(
  () => props.name,
  () => {
    search.value = ''
    data.value = undefined
    void load()
  },
  { immediate: true },
)
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => void load(), 300)
})
onBeforeUnmount(() => {
  revision++
  clearTimeout(searchTimer)
})
</script>

<template>
  <AppDialog
    :label="`Banantransaktioner for ${name}`"
    @close="emit('close')"
  >
    <section class="transactions">
      <header>
        <div>
          <span class="eyebrow">Banantransaktioner</span>
          <h2>{{ name }}</h2>
        </div>
        <AppCloseButton
          class="close"
          label="Luk transaktioner"
          @click="emit('close')"
        />
      </header>
      <p
        v-if="pending"
        role="status"
      >
        Henter transaktioner…
      </p>
      <div
        v-else-if="error"
        role="alert"
      >
        <p>{{ error }}</p>
        <button
          type="button"
          class="chip"
          @click="load()"
        >
          Prøv igen
        </button>
      </div>
      <template v-else-if="data">
        <p class="balance">
          Nuværende saldo <strong>{{ number(data.balance) }} 🍌</strong>
        </p>
        <p class="hint">
          Viser {{ data.history.length }} af {{ data.total ?? data.history.length }} gemte
          transaktioner · nyeste først. Journalen bevarer nye transaktioner fremover samt den
          tidligere gemte historik. Tidspunkter er dansk tid.
        </p>
        <button
          class="chip"
          :disabled="archiving"
          @click="archiveOld"
        >
          {{ archiving ? 'Arkiverer…' : 'Arkivér poster ældre end 90 dage' }}
        </button>
        <p
          v-if="archiveMessage"
          role="status"
        >
          {{ archiveMessage }}
        </p>
        <form
          class="grant-form"
          @submit.prevent="giveBananas"
        >
          <h3>Giv bananer</h3>
          <label
            >Antal bananer<input
              v-model="amount"
              type="number"
              min="1"
              step="1"
              required
              :disabled="granting || grantUncertain"
          /></label>
          <label
            >Begrundelse<input
              v-model="reason"
              maxlength="160"
              required
              :disabled="granting || grantUncertain"
          /></label>
          <button
            class="btn"
            type="submit"
            :disabled="granting || !amount || !reason.trim()"
          >
            {{ granting ? 'Tilføjer…' : 'Giv bananer' }}
          </button>
          <p
            v-if="grantMessage"
            role="status"
          >
            {{ grantMessage }}
          </p>
          <p
            v-if="grantError"
            role="alert"
          >
            {{ grantError }}
          </p>
        </form>
        <input
          v-model="search"
          type="search"
          placeholder="Søg i transaktioner"
          aria-label="Søg i transaktioner"
        />
        <ul v-if="transactions.length">
          <li
            v-for="(item, index) in transactions"
            :key="item.id + ':' + index"
          >
            <div>
              <b>{{ item.label }}</b
              ><time :datetime="item.at">{{ when(item.at) }}</time>
            </div>
            <strong :class="{ positive: item.amount > 0, negative: item.amount < 0 }"
              >{{ item.amount > 0 ? '+' : '' }}{{ number(item.amount) }} 🍌</strong
            >
          </li>
        </ul>
        <p
          v-else
          class="hint"
        >
          {{
            search
              ? 'Ingen transaktioner matcher din søgning.'
              : 'Brugeren har ingen gemte banantransaktioner.'
          }}
        </p>
        <button
          v-if="data.nextCursor"
          class="chip"
          :disabled="moreBusy"
          @click="load(true)"
        >
          {{ moreBusy ? 'Henter…' : search ? 'Søg videre i ældre poster' : 'Vis 100 flere' }}
        </button>
      </template>
    </section>
  </AppDialog>
</template>

<style scoped>
.transactions {
  padding: 22px 18px max(24px, env(safe-area-inset-bottom));
}
.grant-form {
  padding: 16px;
  margin: 16px 0;
  border: 1px solid var(--hairline);
  border-radius: 16px;
  background: var(--surface-2);
}
.grant-form label {
  display: block;
  font-size: 13px;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
h2 {
  margin: 4px 0 16px;
  overflow-wrap: anywhere;
}
.close {
  min-width: 44px;
  min-height: 44px;
  align-self: start;
  border: 0;
  border-radius: 50%;
  background: var(--surface-2);
  color: var(--text);
  font-size: 26px;
}
.balance {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.hint,
time {
  color: var(--muted);
  font-size: 13px;
}
input {
  width: 100%;
  margin: 8px 0;
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
}
ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
li {
  display: flex;
  justify-content: space-between;
  gap: 14px;
  padding: 14px 0;
  border-bottom: 1px solid var(--hairline);
}
li div {
  display: grid;
  gap: 5px;
  min-width: 0;
  overflow-wrap: anywhere;
}
li > strong {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.positive {
  color: #26934d;
}
.negative {
  color: #d55765;
}
</style>
