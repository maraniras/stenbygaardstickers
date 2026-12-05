<script setup lang="ts">
import { NEW_BADGE_DESIGNS } from '../../data/new-badge-designs'
import type { Badge } from '../../../shared/utils/badges'
if (!import.meta.dev) throw createError({ statusCode: 404, statusMessage: 'Siden findes ikke' })
useHead({ title: 'Nye badges · Forhåndsvisning' })
const level = ref(1)
const selected = ref<string>()
const zoom = ref(false)
const sheetOpen = useState('badge-sheet-open', () => false)
const previousSheetState = sheetOpen.value
sheetOpen.value = true
onBeforeUnmount(() => {
  sheetOpen.value = previousSheetState
})
const rings = ['Bronze', 'Sølv', 'Guld', 'Platin', 'Diamant']
const labels: Record<string, string> = {
  'crossword-completions': 'Krydsord',
  'market-profit-tiers': 'Store afkast',
  'market-companies': 'Spred risikoen',
  'market-holding': 'Diamanthænder',
}
const cards = computed(() =>
  NEW_BADGE_DESIGNS.map((design) => {
    const value = Math.min(level.value, design.names.length)
    const badge: Badge = {
      id: design.id,
      name: design.names[value - 1]!,
      emoji: '🏅',
      kind: design.names.length > 1 ? 'tier' : 'single',
      earned: true,
      level: value,
      levels: design.names.length,
      value,
      points: design.points[value - 1]!,
      worth: 0,
      desc: design.requirements[value - 1]!,
    }
    return { design, badge, title: labels[design.id] ?? design.names[0] }
  }),
)
const opened = computed(() => cards.value.find((card) => card.design.id === selected.value))
function close() {
  selected.value = undefined
  zoom.value = false
}
</script>

<template>
  <div class="page new-badge-preview">
    <PageHeader
      title="Nye badges"
      back-to="/mig"
      :description="`${NEW_BADGE_DESIGNS.length} motiver · ${NEW_BADGE_DESIGNS.reduce((sum, badge) => sum + badge.names.length, 0)} niveauer`"
    />
    <p class="intro">
      Shop, profil-look, Sugardaddy, krydsord og Bananbørsen. Tryk på et motiv for at se det større
      og se alle niveauer.
    </p>
    <div
      class="ring-controls"
      role="group"
      aria-label="Vis badges med niveauring"
    >
      <button
        v-for="(ring, i) in rings"
        :key="ring"
        class="chip"
        :aria-pressed="level === i + 1"
        @click="level = i + 1"
      >
        {{ ring }}
      </button>
    </div>
    <div class="design-grid">
      <button
        v-for="card in cards"
        :key="card.design.id"
        class="design-card"
        :aria-label="`${card.title} – se design og niveauer`"
        @click="selected = card.design.id"
      >
        <BadgeMedal
          :badge="card.badge"
          big
        />
        <strong>{{ card.title }}</strong>
        <span v-if="card.design.names.length > 1"
          >{{ card.badge.name }} · {{ card.badge.level }}/{{ card.badge.levels }}</span
        >
        <span v-else>{{ card.badge.points }} point</span>
      </button>
    </div>
    <AppDialog
      v-if="opened"
      :label="opened.title"
      :fullscreen="zoom"
      @close="close"
    >
      <div
        class="design-detail"
        :class="{ zoomed: zoom }"
      >
        <div class="detail-controls">
          <button
            class="chip"
            @click="zoom = !zoom"
          >
            {{ zoom ? 'Zoom ud' : 'Zoom' }}
          </button>
          <button
            class="chip"
            @click="close"
          >
            Luk
          </button>
        </div>
        <img
          :src="badgeZoomIcon(opened.design.id)"
          :alt="opened.title"
          class="full-art"
        />
        <h2>{{ opened.title }}</h2>
        <ol class="design-levels">
          <li
            v-for="(name, i) in opened.design.names"
            :key="i"
          >
            <div>
              <strong>{{ name }}</strong>
              <p>{{ opened.design.requirements[i] }}</p>
            </div>
            <span
              >{{ opened.design.points[i] }} point i alt<br />🍌
              {{ opened.design.bananas[i] }}</span
            >
          </li>
        </ol>
      </div>
    </AppDialog>
  </div>
</template>

<style scoped>
.new-badge-preview {
  max-width: 800px;
  margin: auto;
  padding: calc(20px + var(--safe-t)) 16px 32px;
}
.intro {
  color: var(--muted);
  margin: 12px 0 16px;
}
.ring-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;
}
.ring-controls [aria-pressed='true'] {
  background: var(--accent);
  color: var(--on-accent);
}
.design-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.design-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 0;
  border: 1px solid var(--hairline);
  border-radius: var(--radius);
  padding: 20px 10px;
  background: var(--surface);
  color: var(--text);
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  font: inherit;
  text-align: center;
}
.design-card strong {
  overflow-wrap: anywhere;
}
.design-card > span {
  color: var(--muted);
  font-size: 12px;
}
.design-detail {
  padding: 18px;
}
.detail-controls {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.full-art {
  display: block;
  width: min(100%, 340px);
  height: 340px;
  max-height: 45dvh;
  object-fit: contain;
  margin: 12px auto;
}
.design-detail h2 {
  text-align: center;
  margin: 12px 0;
}
.design-levels {
  list-style: none;
  padding: 0;
  margin: 0;
}
.design-levels li {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 0;
  border-top: 1px solid var(--hairline);
}
.design-levels li > div {
  flex: 1;
  min-width: 0;
}
.design-levels p {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 13px;
}
.design-levels li > span {
  flex: none;
  font-size: 12px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.zoomed .full-art {
  width: min(90vw, 900px);
  height: calc(100dvh - 180px);
  max-height: none;
}
@media (min-width: 650px) {
  .design-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
