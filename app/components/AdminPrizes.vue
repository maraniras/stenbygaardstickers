<script setup lang="ts">
import type { AdminPrize } from '../../shared/types/prizes'

const prizes = ref<AdminPrize[]>([])
const loading = ref(true)
const error = ref('')
const rowErrors = reactive<Record<string, string>>({})
const saving = reactive(new Set<string>())
const showDelivered = ref(false)
const winnerFilter = ref('')

const winnerKey = (name: string) => name.toLocaleLowerCase('da-DK')
const winners = computed(() => {
  const names = new Map<string, string>()
  for (const { winner } of prizes.value) {
    const key = winnerKey(winner)
    if (!names.has(key)) names.set(key, winner)
  }
  return [...names].sort((a, b) => a[1].localeCompare(b[1], 'da-DK'))
})
const filteredPrizes = computed(() =>
  winnerFilter.value
    ? prizes.value.filter((prize) => winnerKey(prize.winner) === winnerFilter.value)
    : prizes.value,
)

const groups = computed(() => [
  {
    id: 'pending',
    title: 'Afventer',
    prizes: filteredPrizes.value.filter((prize) => !prize.deliveredAt),
    visible: true,
  },
  {
    id: 'delivered',
    title: 'Afleveret',
    prizes: filteredPrizes.value.filter((prize) => prize.deliveredAt),
    visible: showDelivered.value,
  },
])

const keyFor = (prize: AdminPrize) => `${prize.kind}:${prize.id}`
const dateFormat = new Intl.DateTimeFormat('da-DK', {
  dateStyle: 'medium',
  timeZone: 'Europe/Copenhagen',
})
const when = (at: string) => dateFormat.format(new Date(at))

async function load() {
  loading.value = true
  error.value = ''
  try {
    prizes.value = (await $fetch<{ prizes: AdminPrize[] }>('/api/admin/prizes')).prizes
  } catch {
    error.value = 'Kunne ikke hente præmierne.'
  } finally {
    loading.value = false
  }
}

async function changeDelivery(prize: AdminPrize) {
  const key = keyFor(prize)
  if (saving.has(key)) return
  saving.add(key)
  delete rowErrors[key]
  const delivered = !prize.deliveredAt
  try {
    const result = await $fetch<{ deliveredAt: string | null }>(
      `/api/admin/${prize.kind}/delivery`,
      {
        method: 'POST',
        query: prize.kind === 'crossword' ? { id: prize.id } : undefined,
        body: { id: prize.id, delivered },
      },
    )
    prize.deliveredAt = result.deliveredAt
  } catch (err: any) {
    rowErrors[key] = err?.data?.statusMessage || 'Status kunne ikke gemmes. Prøv igen.'
  } finally {
    saving.delete(key)
  }
}

onMounted(load)
</script>

<template>
  <div class="prizes">
    <p
      v-if="loading"
      role="status"
    >
      Henter præmier…
    </p>
    <div
      v-else-if="error"
      role="alert"
    >
      <p class="err">{{ error }}</p>
      <button
        type="button"
        class="chip"
        @click="load"
      >
        Prøv igen
      </button>
    </div>
    <template v-else>
      <label
        v-if="winners.length"
        class="winner-filter"
      >
        <span class="eyebrow">Filtrér efter vinder</span>
        <select v-model="winnerFilter">
          <option value="">Alle personer</option>
          <option
            v-for="[key, name] in winners"
            :key="key"
            :value="key"
          >
            {{ name }}
          </option>
        </select>
      </label>
      <section
        v-for="group in groups"
        :key="group.id"
        :aria-labelledby="`prizes-${group.id}`"
      >
        <h2 :id="`prizes-${group.id}`">
          <button
            v-if="group.id === 'delivered'"
            type="button"
            class="chip"
            :aria-expanded="showDelivered"
            aria-controls="delivered-prizes"
            @click="showDelivered = !showDelivered"
          >
            {{ showDelivered ? 'Skjul' : 'Vis' }} afleverede · {{ group.prizes.length }}
          </button>
          <template v-else>{{ group.title }} · {{ group.prizes.length }}</template>
        </h2>
        <div
          :id="`${group.id}-prizes`"
          v-show="group.visible"
          class="prize-list"
        >
          <p v-if="!group.prizes.length">
            {{
              group.id === 'pending'
                ? 'Ingen præmier afventer aflevering.'
                : 'Ingen afleverede præmier.'
            }}
          </p>
          <article
            v-for="prize in group.prizes"
            :key="keyFor(prize)"
            class="prize"
          >
            <img
              v-if="prize.image"
              :src="prize.image"
              alt=""
              loading="lazy"
            />
            <div class="prize-text">
              <strong>{{ prize.winner }}</strong>
              <span>{{ prize.title }}</span>
              <small>{{ prize.source }} · Vundet {{ when(prize.earnedAt) }}</small>
              <small v-if="prize.deliveredAt">Afleveret {{ when(prize.deliveredAt) }}</small>
              <p
                v-if="rowErrors[keyFor(prize)]"
                role="alert"
                class="err"
              >
                {{ rowErrors[keyFor(prize)] }}
              </p>
            </div>
            <button
              type="button"
              class="chip"
              :disabled="saving.has(keyFor(prize))"
              @click="changeDelivery(prize)"
            >
              {{
                saving.has(keyFor(prize))
                  ? 'Gemmer…'
                  : prize.deliveredAt
                    ? 'Fortryd aflevering'
                    : 'Markér som afleveret'
              }}
            </button>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.prizes,
.prize-list {
  display: grid;
  gap: 12px;
}
.winner-filter {
  display: grid;
  gap: 6px;
  max-width: 22rem;
}
.winner-filter select {
  min-height: 44px;
  padding: 8px 12px;
  font: inherit;
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--hairline);
  border-radius: 12px;
}
.prizes h2 {
  font-size: 1.1rem;
  margin: 0 0 8px;
}
.prize {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px;
  background: var(--surface);
  border: 1px solid var(--hairline);
  border-radius: 14px;
}
.prize img {
  width: 48px;
  height: 48px;
  object-fit: contain;
}
.prize-text {
  display: grid;
  gap: 2px;
  flex: 1 1 180px;
  overflow-wrap: anywhere;
}
.prize-text small {
  color: var(--muted);
}
.prize .chip {
  min-height: 40px;
  margin-inline-start: auto;
}
</style>
