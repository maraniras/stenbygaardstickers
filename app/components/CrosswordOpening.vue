<script setup lang="ts">
import type { CrosswordView } from '../../shared/types/crossword'
import { crosswordOpeningTiles } from '../utils/crosswordOpening'
const props = defineProps<{ puzzle: NonNullable<CrosswordView['puzzle']>; title: string }>()
const emit = defineEmits<{ close: [] }>()
const tiles = crosswordOpeningTiles(props.puzzle)
const images = props.puzzle.entries.flatMap((e) => (e.image ? [e.image] : []))
const letters = tiles.filter((t) => !t.clue).length
let timer: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  timer = setTimeout(() => emit('close'), 5200)
})
onBeforeUnmount(() => clearTimeout(timer))
const delay = (index: number) => `${180 + (index / Math.max(1, tiles.length - 1)) * 3700}ms`
</script>
<template>
  <AppDialog
    fullscreen
    persistent
    :label="'Åbner ' + title"
  >
    <div class="opening-scene">
      <div
        class="opening-glow"
        aria-hidden="true"
      />
      <header>
        <span class="eyebrow">ET NYT KRYDSORD VENTER</span>
        <h1>{{ title }}</h1>
        <p>
          {{ puzzle.entries.length }} ord <span aria-hidden="true">·</span> {{ letters }} felter
        </p>
      </header>
      <div
        class="opening-board"
        aria-hidden="true"
      >
        <svg :viewBox="`-1 -1 ${puzzle.columns + 2} ${puzzle.rows + 2}`">
          <rect
            v-for="(tile, index) in tiles"
            :key="tile.row + ':' + tile.col"
            :x="tile.col + 0.07"
            :y="tile.row + 0.07"
            width=".86"
            height=".86"
            rx=".08"
            :class="['opening-tile', { clue: tile.clue }]"
            :style="{ animationDelay: delay(index) }"
          />
          <image
            v-for="(image, index) in images"
            :key="index"
            :href="image.src"
            :x="image.col"
            :y="image.row"
            :width="image.width"
            :height="image.height"
            preserveAspectRatio="xMidYMid meet"
            class="opening-image"
          />
        </svg>
      </div>
      <footer>
        <p role="status">Bygger spillepladen…</p>
        <div
          class="opening-track"
          aria-hidden="true"
        >
          <span />
        </div>
      </footer>
    </div>
  </AppDialog>
</template>
<style scoped>
.opening-scene {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
  height: 100%;
  padding: max(24px, var(--safe-t)) 24px max(20px, var(--safe-b));
  overflow: hidden;
  background: var(--surface);
  color: var(--text);
  text-align: center;
}
.opening-glow {
  position: absolute;
  z-index: -1;
  inset: -20%;
  background: radial-gradient(ellipse at 50% 45%, var(--accent-soft), transparent 65%);
}
header {
  flex: none;
  animation: opening-title 0.6s ease both;
}
.eyebrow {
  color: var(--accent);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.2em;
}
h1 {
  margin: 10px 0 8px;
  font-size: clamp(24px, 6vw, 36px);
  letter-spacing: -0.04em;
}
header p,
footer p {
  font-size: 13px;
  color: var(--muted);
}
.opening-board {
  flex: 1;
  min-height: 0;
  width: min(100%, 440px);
  perspective: 700px;
  overflow: hidden;
}
svg {
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 10px 20px #0002);
  transform-origin: center;
  animation: opening-zoom-out 4.8s cubic-bezier(0.25, 0.1, 0.25, 1) both;
}
.opening-tile {
  fill: var(--surface-2);
  stroke: var(--hairline);
  stroke-width: 0.035;
  transform-box: fill-box;
  transform-origin: center;
  animation: build-tile 0.55s cubic-bezier(0.16, 1, 0.3, 1) both;
}
.opening-tile.clue {
  fill: var(--accent-soft);
}
.opening-image {
  animation: reveal-clue 0.55s 3.4s both;
}
footer {
  flex: none;
  width: min(100%, 300px);
}
.opening-track {
  height: 3px;
  margin: 12px 0 16px;
  overflow: hidden;
  border-radius: 3px;
  background: var(--surface-2);
}
.opening-track span {
  display: block;
  height: 100%;
  background: var(--accent);
  transform-origin: left;
  animation: opening-progress 5.1s ease-in-out both;
}
@keyframes opening-zoom-out {
  from {
    transform: scale(3);
  }
  to {
    transform: scale(1);
  }
}
@keyframes build-tile {
  from {
    opacity: 0;
    transform: translateY(-2px) scale(0.25) rotate(-8deg);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes opening-title {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@keyframes reveal-clue {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@keyframes opening-progress {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  header,
  svg,
  .opening-tile,
  .opening-image,
  .opening-track span {
    animation: none;
  }
}
</style>
