<script setup lang="ts">
import type { CrosswordStealResult } from '../../shared/utils/crossword-steals'
const props = defineProps<{
  cell: string
  demoFriends?: string[]
  steal: (cell: string, from: string, request: string) => Promise<CrosswordStealResult>
}>()
const emit = defineEmits<{ close: []; stolen: [value: string] }>()
const { users, failed, reload } =
  import.meta.dev && props.demoFriends
    ? {
        users: computed(() => props.demoFriends!.map((name) => ({ name, inactive: false }))),
        failed: ref(false),
        reload: async () => {},
      }
    : useUsers()
const { name } = useUser()
const friends = computed(() =>
  users.value
    .filter(
      (u) =>
        !u.inactive &&
        ((import.meta.dev && props.demoFriends) || !sameName(u.name, name.value || '')),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'da')),
)
const friend = ref(''),
  busy = ref(false),
  message = ref(''),
  error = ref('')
let request = crypto.randomUUID()
watch(friend, () => {
  request = crypto.randomUUID()
  message.value = ''
  error.value = ''
})
async function confirm() {
  if (!friend.value || busy.value) return
  busy.value = true
  message.value = ''
  error.value = ''
  try {
    const result = await props.steal(props.cell, friend.value, request)
    if (result.empty)
      message.value = `${friend.value} har ikke udfyldt feltet. Du har ikke brugt en mulighed.`
    else if (result.value) emit('stolen', result.value)
  } catch (e: any) {
    error.value = e?.data?.statusMessage || e?.message || 'Bogstavet kunne ikke hentes. Prøv igen.'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <AppDialog
    label="Stjæl fra en ven"
    centered
    @close="!busy && $emit('close')"
  >
    <section class="steal-dialog">
      <header>
        <h2>Stjæl fra en ven</h2>
        <AppCloseButton
          label="Luk bogstavtyveri"
          :disabled="busy"
          @click="$emit('close')"
        />
      </header>
      <p>
        Tag vennens bogstav i række {{ Number(cell.split(':')[0]) + 1 }}, kolonne
        {{ Number(cell.split(':')[1]) + 1 }}. Det kan være forkert — vennen får besked og beholder
        selv sit bogstav.
      </p>
      <label for="crossword-steal-friend">Vælg en ven</label>
      <select
        id="crossword-steal-friend"
        v-model="friend"
        :disabled="busy"
      >
        <option
          value=""
          disabled
        >
          Vælg bruger
        </option>
        <option
          v-for="person in friends"
          :key="person.name"
          :value="person.name"
        >
          {{ person.name }}
        </option>
      </select>
      <p
        v-if="failed"
        role="alert"
      >
        Brugerne kunne ikke hentes.
        <button
          class="chip"
          @click="reload()"
        >
          Prøv igen
        </button>
      </p>
      <p v-else-if="!friends.length">Der er ingen andre aktive brugere endnu.</p>
      <p
        v-if="message"
        role="status"
      >
        {{ message }}
      </p>
      <p
        v-if="error"
        class="err"
        role="alert"
      >
        {{ error }}
      </p>
      <button
        class="btn"
        :disabled="busy || !friend"
        @click="confirm"
      >
        {{ busy ? 'Henter bogstav…' : 'Stjæl bogstav' }}
      </button>
    </section>
  </AppDialog>
</template>
<style scoped>
.steal-dialog {
  padding: 24px;
}
header {
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: space-between;
}
h2 {
  font-size: 21px;
  margin: 0;
}
p {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.65;
}
label {
  display: block;
  font-size: 12px;
  font-weight: 700;
  margin-top: 20px;
}
select {
  width: 100%;
  min-height: 48px;
  margin: 8px 0 16px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
  padding: 10px;
  font: inherit;
}
.btn {
  width: 100%;
}
</style>
