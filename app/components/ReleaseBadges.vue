<script setup lang="ts">
import { NEW_BADGE_DEFINITIONS } from '../../shared/utils/new-badge-definitions'
import type { Badge } from '../../shared/utils/badges'
import { BANANASPLIT_BADGES } from '../../shared/utils/bananasplit-badges'

const definitions = [
  ...NEW_BADGE_DEFINITIONS,
  ...BANANASPLIT_BADGES.map((badge) => ({
    id: badge.id,
    names: badge.thresholds.map(() => badge.name),
    requirements: badge.thresholds.map((threshold) =>
      badge.id === 'bananasplit-rounds' ? `${badge.about}: ${threshold}` : badge.about,
    ),
    points: badge.points,
    bananas: badge.bananas,
  })),
]

const props = defineProps<{ ids: string[] }>()
const selected = ref<Badge>()
const zoom = ref(false)
watch(selected, () => {
  zoom.value = false
})
const definition = computed(() => definitions.find((badge) => badge.id === selected.value?.id))
const badges = computed(() =>
  props.ids.flatMap((id): Badge[] => {
    const definition = definitions.find((badge) => badge.id === id)
    if (!definition) return []
    return [
      {
        id,
        name: definition.names[0]!,
        emoji: '🏅',
        kind: definition.names.length > 1 ? 'tier' : 'single',
        earned: false,
        level: 1,
        levels: definition.names.length,
        value: 0,
        points: definition.points[0]!,
        worth: 0,
        desc: definition.requirements[0]!,
      },
    ]
  }),
)
</script>

<template>
  <div
    class="release-badges"
    role="group"
    aria-label="Nye badges"
  >
    <button
      v-for="badge in badges"
      :key="badge.id"
      type="button"
      :aria-label="`Se krav og belønninger for ${badge.name}`"
      @click="selected = badge"
    >
      <img
        :src="badgeIcon(badge.id)"
        alt=""
        width="112"
        height="112"
        loading="lazy"
      />
      <strong>{{ badge.name }}</strong>
      <span v-if="badge.levels > 1">{{ badge.levels }} niveauer</span>
    </button>
  </div>
  <AppDialog
    v-if="selected && definition"
    :label="selected.name"
    @close="selected = undefined"
  >
    <section class="badge-details">
      <header>
        <h2>{{ selected.name }}</h2>
        <AppCloseButton @click="selected = undefined" />
      </header>
      <button
        class="artwork"
        type="button"
        aria-label="Zoom badge"
        @click="zoom = true"
      >
        <img
          :src="badgeIcon(selected.id)"
          :alt="selected.name"
          width="160"
          height="160"
        />
        <span>Zoom</span>
      </button>
      <ol>
        <li
          v-for="(name, index) in definition.names"
          :key="name"
        >
          <strong>{{ name }}</strong>
          <p>{{ definition.requirements[index] }}</p>
          <b>{{ definition.bananas[index] }} 🍌 · {{ definition.points[index] }} point</b>
        </li>
      </ol>
    </section>
  </AppDialog>
  <BadgeZoom
    v-if="selected && zoom"
    :badge="selected"
    @close="zoom = false"
  />
</template>

<style scoped>
.release-badges {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 16px;
}
.release-badges button {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding: 10px 6px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  background: var(--surface-2);
  color: var(--text);
  font: inherit;
  cursor: pointer;
}
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
img {
  width: 100%;
  max-width: 112px;
  height: auto;
  aspect-ratio: 1;
  object-fit: contain;
}
.release-badges strong {
  font-size: 12px;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.release-badges span {
  font-size: 11px;
  color: var(--muted);
}
@media (min-width: 480px) {
  .release-badges {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.badge-details {
  padding: 22px;
}
.badge-details header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.badge-details h2 {
  margin: 0;
  font-size: 21px;
}
.artwork {
  display: grid;
  justify-items: center;
  margin: 18px auto;
  padding: 10px;
  border: 0;
  border-radius: 16px;
  background: var(--surface-2);
  color: var(--text);
  cursor: pointer;
}
.artwork img {
  max-width: 160px;
}
.badge-details ol {
  list-style: none;
  padding: 0;
  margin: 0;
}
.badge-details li {
  padding: 14px 0;
  border-top: 1px solid var(--hairline);
}
.badge-details p {
  margin: 6px 0;
  color: var(--muted);
  line-height: 1.5;
  font-size: 14px;
}
.badge-details b {
  font-size: 13px;
}
</style>
