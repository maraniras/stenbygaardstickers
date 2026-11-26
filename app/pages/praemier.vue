<script setup lang="ts">
import type { PersonalPrize } from '../../shared/types/prizes'
import { registerRefresh } from '../utils/refresh'
useHead({ title: 'Mine præmier · Stenbygaard Stickers' })
const { name, ready } = useUser()
const prizes = ref<PersonalPrize[]>([]),
  busy = ref(false),
  error = ref('')
const filter = useViewState('personal-prizes-filter', () => 'pending')
const pending = computed(() => prizes.value.filter((p) => !p.deliveredAt))
const shown = computed(() => (filter.value === 'pending' ? pending.value : prizes.value))
let revision = 0
async function load() {
  const request = ++revision,
    token = userToken()
  prizes.value = []
  error.value = ''
  if (!name.value || !ready.value) {
    busy.value = false
    return
  }
  busy.value = true
  try {
    const response = await $fetch<{ prizes: PersonalPrize[] }>('/api/me/prizes', {
      headers: { 'x-user-token': token },
    })
    if (request === revision && token === userToken()) prizes.value = response.prizes
  } catch (err: any) {
    if (request === revision)
      error.value = err?.data?.statusMessage || 'Kunne ikke hente dine præmier.'
  } finally {
    if (request === revision) busy.value = false
  }
}
watch([name, ready], load, { immediate: true })
const stopRefresh = registerRefresh('personal-prizes', load)
onBeforeUnmount(() => {
  revision++
  stopRefresh()
})
const when = (at: string) => new Date(at).toLocaleDateString('da-DK')
</script>
<template>
  <div class="page prizes-page">
    <PageHeader
      title="Mine præmier"
      back-to="/mig"
      back-label="Tilbage til indstillinger"
      description="Dine fysiske præmier samlet ét sted."
    />
    <p v-if="ready && !name">Vælg din bruger for at se dine præmier.</p>
    <template v-else
      ><div class="prize-filters">
        <button
          class="chip"
          :aria-pressed="filter === 'pending'"
          @click="filter = 'pending'"
        >
          Afventer · {{ pending.length }}</button
        ><button
          class="chip"
          :aria-pressed="filter === 'all'"
          @click="filter = 'all'"
        >
          Alle · {{ prizes.length }}
        </button>
      </div>
      <p
        v-if="busy"
        role="status"
      >
        Henter præmier…
      </p>
      <div
        v-else-if="error"
        role="alert"
      >
        {{ error }}
        <button
          class="chip"
          @click="load"
        >
          Prøv igen
        </button>
      </div>
      <p v-else-if="!shown.length">
        {{
          filter === 'pending' && prizes.length
            ? 'Alle dine præmier er udleveret.'
            : 'Du har ingen fysiske præmier at vise endnu.'
        }}
      </p>
      <article
        v-for="prize in shown"
        :key="prize.id"
        class="personal-prize"
      >
        <img
          :src="prize.image"
          alt=""
        />
        <div>
          <small>{{ prize.source }}</small>
          <h2>{{ prize.title }}</h2>
          <p>Vundet {{ when(prize.earnedAt) }}</p>
          <b :class="{ delivered: !!prize.deliveredAt }">{{
            prize.deliveredAt ? `Udleveret ${when(prize.deliveredAt)}` : 'Afventer udlevering'
          }}</b
          ><NuxtLink :to="prize.url">Se spillet →</NuxtLink>
        </div>
      </article>
      <p class="hint">
        Kalender- og pakkelegspræmier vises, når du har åbnet dem. Admin opdaterer
        udleveringsstatus.
      </p></template
    >
  </div>
</template>
<style scoped>
.prize-filters {
  display: flex;
  gap: 8px;
  margin: 16px 0;
}
.prize-filters [aria-pressed='true'] {
  background: var(--accent);
  color: var(--on-accent);
}
.personal-prize {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: 14px;
  padding: 18px;
  margin: 12px 0;
  border: 1px solid var(--hairline);
  border-radius: 20px;
  background: var(--surface);
}
.personal-prize img {
  width: 88px;
  height: 100px;
  object-fit: contain;
}
.personal-prize h2 {
  font-size: 17px;
  margin: 4px 0;
}
.personal-prize p,
.hint,
.personal-prize small {
  font-size: 12px;
  color: var(--muted);
}
.personal-prize b {
  font-size: 12px;
}
.personal-prize a {
  display: block;
  margin-top: 12px;
  font-size: 13px;
}
.delivered {
  color: #26934d;
}
</style>
