<script setup lang="ts">
definePageMeta({ key: (route) => route.fullPath })
import { CROSSWORDS, isCrosswordId } from '../../../shared/utils/crosswords'
const requestedId = useRoute().query.id
const puzzleId = isCrosswordId(requestedId) ? requestedId : '1'
const definition = CROSSWORDS[puzzleId]
const puzzleQuery = { id: puzzleId }

import type { CrosswordAnswerKey, CrosswordAdminProgress } from '../../../shared/types/crossword'

useHead({ title: 'Deltagernes løsninger · ' + definition.title + ' · Admin' })
const { admin, check } = useAdmin()
const route = useRoute()
const progress = ref<CrosswordAdminProgress | null>(null)
const pending = ref(false)
const error = ref('')
const revision = ref(0)
const showFacit = ref(false)
const answerKey = ref<CrosswordAnswerKey | null>(null)
const comparisonPending = ref(false)
const comparisonError = ref('')
watch(showFacit, async (show) => {
  if (!show || answerKey.value || !admin.value) return
  comparisonPending.value = true
  comparisonError.value = ''
  try {
    const key = await $fetch<CrosswordAnswerKey>('/api/admin/crossword/solution', {
      query: puzzleQuery,
    })
    if (key.puzzle.revision !== progress.value?.puzzle.revision)
      throw new Error('Pladen er ændret. Opdater deltagerens løsning først.')
    answerKey.value = key
  } catch (err: any) {
    comparisonError.value = err?.data?.statusMessage || err?.message || 'Kunne ikke hente facit.'
    showFacit.value = false
  } finally {
    comparisonPending.value = false
  }
})
const selected = computed(() =>
  progress.value?.players.find((player) => player.id === route.query.player),
)
const selectedCounts = computed(() => {
  if (!selected.value || !progress.value) return null
  const filled = Object.keys(selected.value.letters).length
  const correct = Object.keys(selected.value.correctLetters).length
  return { filled, correct, wrong: filled - correct, empty: progress.value.totalLetters - filled }
})
async function load() {
  if (pending.value) return
  pending.value = true
  error.value = ''
  try {
    if (!(await check())) {
      progress.value = null
      return
    }
    progress.value = await $fetch<CrosswordAdminProgress>('/api/admin/crossword/progress', {
      query: puzzleQuery,
    })
    revision.value++
  } catch (err: any) {
    progress.value = null
    error.value = err?.data?.statusMessage || 'Kunne ikke hente deltagernes løsninger.'
  } finally {
    pending.value = false
  }
}
onMounted(load)
</script>

<template>
  <div
    v-if="selected && progress && admin"
    class="participant-board"
  >
    <CrosswordBoard
      :key="selected.id + ':' + revision"
      :title="selected.label"
      :back-to="'/admin/krydsord-deltagere?id=' + puzzleId"
      :puzzle="progress.puzzle"
      :puzzle-id="puzzleId"
      owner="admin-deltager"
      :preview="true"
      :read-only="true"
      read-only-label="Deltager"
      :solution="selected.letters"
      :correct-letters="selected.correctLetters"
      :comparison-solution="showFacit ? answerKey?.solution : undefined"
    >
      <template #actions>
        <button
          class="refresh"
          :disabled="pending"
          @click="load"
        >
          {{ pending ? 'Henter…' : 'Opdater' }}
        </button>
      </template>
    </CrosswordBoard>
    <label class="compare-toggle">
      <input
        v-model="showFacit"
        type="checkbox"
        role="switch"
        :disabled="comparisonPending"
      />
      <span>{{
        comparisonPending ? 'Henter facit…' : 'Vis facit sammen med deltagerens svar'
      }}</span>
    </label>
    <p
      v-if="comparisonError"
      class="legend"
      role="alert"
    >
      {{ comparisonError }}
    </p>
    <p class="legend">
      <template v-if="showFacit && answerKey"
        >Deltagerens svar er med fed skrift og en prik. Nedtonede bogstaver er facit til tomme
        felter. Ved fejl vises facit småt under deltagerens bogstav.</template
      >
      <template v-else>Grønne felter er rigtige. Viser senest gemte bogstaver.</template>
      <template v-if="selectedCounts">
        {{ selectedCounts.correct }}/{{ progress.totalLetters }} rigtige ·
        {{ selectedCounts.wrong }} forkerte · {{ selectedCounts.empty }} tomme.
      </template>
    </p>
  </div>
  <div
    v-else
    class="participants"
  >
    <PageHeader
      title="Deltagernes løsninger"
      :back-to="'/admin/krydsord?id=' + puzzleId"
    />
    <p v-if="admin === false">Log ind på <NuxtLink to="/admin">adminsiden</NuxtLink> først.</p>
    <template v-else>
      <p>
        Åbn en deltager for at se deres senest gemte løsning. Grønne felter viser rigtige bogstaver.
        Oversigten ændrer ikke deltagernes hjælp.
      </p>
      <button
        class="btn secondary"
        :disabled="pending"
        @click="load"
      >
        {{ pending ? 'Henter…' : 'Opdater løsninger' }}
      </button>
      <p
        v-if="error"
        role="alert"
      >
        {{ error }}
      </p>
      <template v-if="progress">
        <p v-if="!progress.players.length">Ingen har påbegyndt krydsordet endnu.</p>
        <ul v-else>
          <li
            v-for="player in progress.players"
            :key="player.id"
          >
            <NuxtLink
              :to="{
                path: '/admin/krydsord-deltagere',
                query: { id: puzzleId, player: player.id },
              }"
            >
              <strong>{{ player.label }} <span v-if="player.completed">· Gennemført</span></strong>
              <span
                >{{ Object.keys(player.letters).length }} /
                {{ progress.totalLetters }} udfyldt</span
              >
              <span class="correct"
                >{{ Object.keys(player.correctLetters).length }} rigtige · Se løsning →</span
              >
              <small
                >{{
                  Object.keys(player.letters).length - Object.keys(player.correctLetters).length
                }}
                forkerte ·
                {{ progress.totalLetters - Object.keys(player.letters).length }} tomme</small
              >
            </NuxtLink>
          </li>
        </ul>
      </template>
    </template>
  </div>
</template>

<style scoped>
.participant-board {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}
.participant-board :deep(.crossword-page) {
  flex: 1;
  width: 100%;
}
.participants {
  max-width: 620px;
  margin: 0 auto;
  padding: calc(20px + var(--safe-t)) 16px 30px;
}
p {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
}
ul {
  list-style: none;
  padding: 0;
  display: grid;
  gap: 12px;
  margin: 20px 0;
}
li a {
  display: grid;
  gap: 6px;
  padding: 16px;
  border: 1px solid var(--hairline);
  border-radius: 16px;
  background: var(--surface);
  text-decoration: none;
  font-size: 13px;
}
strong {
  color: var(--text);
  font-size: 15px;
}
.correct {
  color: var(--accent);
}
.refresh {
  padding: 8px 10px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
  font: inherit;
  font-size: 12px;
}
.compare-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  flex: none;
  min-height: 44px;
  padding: 4px 16px;
  font-size: 13px;
  color: var(--text);
  cursor: pointer;
}
.compare-toggle input {
  width: 20px;
  height: 20px;
  accent-color: var(--accent);
}
.legend {
  padding: 0 16px 16px;
  margin: 0 auto;
  max-width: 1080px;
}
</style>
