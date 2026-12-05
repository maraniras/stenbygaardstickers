<script setup lang="ts">
import { compareAdminUsers } from '../../shared/utils/admin-user-order'
import { canDeleteUser, userDeletionAt } from '../../shared/utils/user-deletion'
// Hjælp en bruger tilbage på sin eksisterende profil, hvis alle enheder er logget ud.
const users = ref<UserSummary[]>()
const orderedUsers = computed(() => [...(users.value ?? [])].sort(compareAdminUsers))
const recovery = ref<{ name: string; code: string; expiresAt: string }>()
const busy = ref(false)
const error = ref('')
const transactionUser = ref<string>()
const deletingUser = ref<UserSummary>()
const confirmation = ref('')
const deleteStage = ref('')
const now = ref(Date.now())
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  clock = setInterval(() => {
    now.value = Date.now()
  }, 60000)
})
onBeforeUnmount(() => clearInterval(clock))
const deleteStages: Record<string, string> = {
  init: 'Forbereder sletning…',
  data: 'Fjerner brugerdata…',
  backups: 'Renser backups…',
  assets: 'Renser arkiver og filer…',
  finish: 'Afslutter sletning…',
}
function showDeletion(user: UserSummary) {
  deletingUser.value = user
  confirmation.value = ''
  error.value = ''
  deleteStage.value = ''
}
async function eraseUser() {
  const user = deletingUser.value
  if (
    !user ||
    busy.value ||
    confirmation.value.trim().toLocaleLowerCase('da') !== user.name.toLocaleLowerCase('da')
  )
    return
  busy.value = true
  error.value = ''
  try {
    let done = false
    while (!done) {
      const response = await $fetch<{ done: boolean; stage: string }>(
        `/api/admin/users/${encodeURIComponent(user.name)}`,
        { method: 'DELETE', body: { confirmName: confirmation.value.trim() } },
      )
      done = response.done
      deleteStage.value = deleteStages[response.stage] || 'Sletter…'
      user.deleting = !done
    }
    users.value = users.value?.filter((u) => u.name !== user.name)
    if (recovery.value?.name === user.name) recovery.value = undefined
    if (transactionUser.value === user.name) transactionUser.value = undefined
    deletingUser.value = undefined
    await Promise.allSettled([reloadPublicUsers(), reloadStickers(), reloadPeople()])
  } catch (err: any) {
    error.value =
      err?.data?.statusMessage ||
      'Sletningen blev afbrudt. Tryk Slet permanent igen for at genoptage.'
    await load()
  } finally {
    busy.value = false
  }
}
const { reload: reloadPublicUsers } = useUsers()
const { reload: reloadStickers } = useStickers()
const { reloadPeople } = useEconomy()

async function changeStatus(user: UserSummary) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await $fetch<{ name: string; deactivatedAt: string | null }>(
      `/api/admin/users/${encodeURIComponent(user.name)}/status`,
      { method: 'PUT', body: { active: !!user.deactivatedAt } },
    )
    user.deactivatedAt = result.deactivatedAt ?? undefined
    await reloadPublicUsers()
  } catch (err: any) {
    error.value = err?.data?.statusMessage || 'Kunne ikke ændre brugerens status.'
  } finally {
    busy.value = false
  }
}

async function load() {
  try {
    users.value = await $fetch<UserSummary[]>('/api/admin/users')
  } catch {
    error.value = 'Kunne ikke hente brugere'
  }
}

async function recover(name: string) {
  if (busy.value) return
  busy.value = true
  recovery.value = undefined
  error.value = ''
  try {
    const code = await $fetch<PairCode>(`/api/admin/users/${encodeURIComponent(name)}/code`, {
      method: 'POST',
    })
    recovery.value = { name, ...code }
  } catch (err: any) {
    error.value = err?.data?.statusMessage || 'Kunne ikke lave en login-kode'
  } finally {
    busy.value = false
  }
}

const when = (iso: string) =>
  new Date(iso).toLocaleDateString('da-DK', { day: 'numeric', month: 'short', year: 'numeric' })

onMounted(load)
</script>

<template>
  <section class="users">
    <h2 class="eyebrow">Brugere</h2>
    <p class="hint-text">
      Profiler bevares, også når alle enheder er logget ud. Har nogen mistet adgangen, kan du give
      dem en kode til deres eksisterende profil.
    </p>
    <p class="hint-text">
      Deaktiverede brugere er skjult fra ranglisterne og kan ikke deltage i spil, lodtrækninger
      eller modtage nye julegaver. Profil og historik bevares, og du kan genaktivere dem, indtil en
      sletning er startet. Efter 30 dages deaktivering kan du slette brugerens data permanent.
    </p>
    <p
      v-if="error"
      class="err"
    >
      {{ error }}
    </p>
    <div
      v-if="recovery"
      class="recovery"
      role="status"
    >
      <b>Login-kode til {{ recovery.name }}</b>
      <strong class="code">{{ recovery.code.slice(0, 3) }} {{ recovery.code.slice(3) }}</strong>
      <p class="hint-text">
        Indtast den under »Mig → Jeg har en kode«. Kan bruges én gang inden
        {{
          new Date(recovery.expiresAt).toLocaleTimeString('da-DK', {
            hour: '2-digit',
            minute: '2-digit',
          })
        }}. Del den kun med personen, der ejer profilen.
      </p>
      <button
        class="chip"
        @click="recovery = undefined"
      >
        Skjul kode
      </button>
    </div>
    <ul
      v-if="users?.length"
      class="list"
    >
      <li
        v-for="u in orderedUsers"
        :key="u.name"
        :class="{ inactive: !!u.deactivatedAt }"
      >
        <div class="info">
          <b>{{ u.name }}</b>
          <span
            v-if="u.deactivatedAt"
            class="inactive-label"
            >Deaktiveret</span
          >
          <span
            >{{ u.devices }} {{ u.devices === 1 ? 'enhed' : 'enheder' }} · sidst set
            {{ when(u.lastSeen) }}</span
          >
        </div>
        <div class="actions">
          <button
            type="button"
            class="chip"
            :disabled="busy || u.deleting"
            :aria-label="`${u.deactivatedAt ? 'Genaktiver' : 'Deaktiver'} ${u.name}`"
            @click="changeStatus(u)"
          >
            {{ u.deactivatedAt ? 'Genaktiver' : 'Deaktiver' }}
          </button>
          <button
            type="button"
            class="chip"
            :aria-label="`Se banantransaktioner for ${u.name}`"
            @click="transactionUser = u.name"
          >
            Banantransaktioner
          </button>
          <button
            class="chip"
            :disabled="busy"
            :aria-label="`Gendan adgang for ${u.name}`"
            :aria-disabled="u.deleting || undefined"
            @click="!u.deleting && recover(u.name)"
          >
            Gendan adgang
          </button>
          <button
            v-if="u.deactivatedAt"
            type="button"
            class="chip delete-user"
            :disabled="busy || !canDeleteUser(u.deactivatedAt, now)"
            @click="showDeletion(u)"
          >
            {{ u.deleting ? 'Genoptag sletning' : 'Slet bruger' }}
          </button>
          <small
            v-if="u.deactivatedAt && !canDeleteUser(u.deactivatedAt, now)"
            class="delete-wait"
          >
            Kan slettes {{ when(new Date(userDeletionAt(u.deactivatedAt)!).toISOString()) }}
          </small>
        </div>
      </li>
    </ul>
    <p
      v-else-if="users"
      class="hint-text"
    >
      Ingen har valgt et navn endnu.
    </p>
  </section>
  <AdminUserTransactions
    v-if="transactionUser"
    :key="transactionUser"
    :name="transactionUser"
    @close="transactionUser = undefined"
  />
  <AppDialog
    v-if="deletingUser"
    centered
    label="Slet bruger permanent"
    :persistent="busy"
    @close="deletingUser = undefined"
  >
    <section class="delete-dialog">
      <h2>Slet {{ deletingUser.name }} permanent?</h2>
      <p>
        Profil, spil, bananer, kommentarer og personlige data slettes. Referencer i fælles indhold
        anonymiseres, og backups og arkiver renses. Det kan ikke fortrydes.
      </p>
      <label
        >Skriv <strong>{{ deletingUser.name }}</strong> for at bekræfte
        <input
          v-model="confirmation"
          :disabled="busy"
          autocomplete="off"
        />
      </label>
      <p
        v-if="error"
        class="err"
        role="alert"
      >
        {{ error }}
      </p>
      <p
        v-if="deleteStage"
        role="status"
      >
        {{ deleteStage }}
      </p>
      <button
        class="btn"
        :disabled="
          busy ||
          confirmation.trim().toLocaleLowerCase('da') !== deletingUser.name.toLocaleLowerCase('da')
        "
        @click="eraseUser"
      >
        {{ busy ? 'Sletter…' : 'Slet permanent' }}
      </button>
      <button
        class="chip"
        :disabled="busy"
        @click="deletingUser = undefined"
      >
        Annuller
      </button>
    </section>
  </AppDialog>
</template>

<style scoped>
.users {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 40px;
  padding-top: 20px;
  border-top: 1px solid var(--hairline);
}
.delete-dialog {
  display: grid;
  gap: 14px;
  padding: 24px;
}
.delete-dialog h2 {
  font-size: 22px;
}
.delete-dialog p {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}
.delete-dialog label {
  display: grid;
  gap: 8px;
  font-size: 13px;
}
.delete-dialog input {
  min-width: 0;
  min-height: 46px;
  padding: 10px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
  font: inherit;
  font-size: 16px;
}
.delete-dialog .chip {
  justify-content: center;
}
.delete-user {
  color: light-dark(#a72736, #ff9aa6);
}
.delete-wait {
  align-self: center;
  font-size: 11px;
  color: var(--muted);
}
.hint-text {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}
.err {
  margin: 0;
  color: #c62828;
  font-weight: 600;
}
.list {
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 14px;
}
.list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 2px;
  border-bottom: 1px solid var(--hairline);
}
.info {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.list li.inactive {
  margin-top: 10px;
  padding: 14px 12px;
  border: 1px dashed var(--hairline);
  border-left: 3px solid var(--muted);
  border-radius: 14px;
  background: var(--surface-2);
}
.inactive .info b {
  color: var(--muted);
}
.info .inactive-label {
  align-self: flex-start;
  margin: 6px 0;
  padding: 4px 8px;
  border: 1px solid var(--hairline);
  border-radius: 999px;
  background: var(--surface);
  color: var(--text);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.actions .chip {
  min-height: 44px;
}
@media (max-width: 520px) {
  .list li {
    align-items: stretch;
    flex-direction: column;
    padding: 14px 2px;
  }
  .actions {
    justify-content: flex-start;
  }
}
.info span {
  font-size: 13px;
  color: var(--muted);
}
.recovery {
  display: grid;
  gap: 10px;
  padding: 16px;
  border-radius: 16px;
  background: var(--surface-2);
}
.code {
  font-size: 28px;
  letter-spacing: 0.1em;
  font-variant-numeric: tabular-nums;
}
.recovery .chip {
  justify-self: start;
  background: var(--surface);
}
</style>
