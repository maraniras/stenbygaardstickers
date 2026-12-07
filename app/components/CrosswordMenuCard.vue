<script setup lang="ts">
import type { CrosswordMenuItem } from '../../shared/types/crossword'
import { crosswordCountdown } from '../utils/crosswordCountdown'
defineProps<{
  game: {
    id: string
    kind: string
    title: string
    description: string
    to: string
    opening: string
    state: CrosswordMenuItem | null
  }
  now: number
}>()
const cardLink = resolveComponent('NuxtLink')
</script>
<template>
  <component
    :is="game.state?.open ? cardLink : 'div'"
    class="crossword-card"
    :class="{
      'marvel-card': game.kind === 'marvel',
      'christmas-card': game.kind === 'christmas',
    }"
    :to="game.state?.open ? game.to : undefined"
    :aria-disabled="!game.state?.open || undefined"
  >
    <span
      v-if="!game.state?.open"
      class="coming-soon-ribbon"
      >Kommer snart</span
    >
    <div class="card-top">
      <span>ORDSPIL</span>
      <GameLiveBadge
        :started="game.state?.open"
        :winner="game.state?.winner"
      />
      <GameStatus
        v-if="game.state?.completed"
        done
        completion-label="Gennemført ✓"
      />
      <span
        v-if="!game.state?.completed && (!game.state?.open || game.state?.winner)"
        class="preview"
        >{{
          game.state?.completed
            ? 'Gennemført'
            : game.state?.open
              ? 'Åbent'
              : game.kind === 'christmas' && game.state?.opensAt
                ? 'Planlagt'
                : 'Kommer snart'
        }}</span
      >
    </div>
    <div class="card-body">
      <div>
        <h2>{{ game.title }}</h2>
        <p>{{ game.description }}</p>
      </div>
      <div
        class="mini-crossword"
        aria-hidden="true"
      >
        <svg
          v-if="game.kind === 'christmas'"
          class="christmas-mark"
          viewBox="0 0 96 110"
          fill="none"
        >
          <path
            d="m48 3 4 9 10 1-8 7 3 10-9-5-9 5 3-10-8-7 10-1Z"
            fill="#f1d38b"
          />
          <path
            d="M48 22 22 52h12L12 78h20L18 95h60L64 78h20L62 52h12Z"
            fill="#317553"
            stroke="#b6d6a2"
            stroke-width="2"
            stroke-linejoin="round"
          />
          <path
            d="M43 95h10v12H43Z"
            fill="#d5b98a"
          />
          <path
            d="m31 53 31 12-29 12 27 10"
            stroke="#f1d38b"
            stroke-width="3"
            stroke-linecap="round"
          />
          <circle
            cx="48"
            cy="44"
            r="3"
            fill="#dc6973"
          />
          <circle
            cx="27"
            cy="81"
            r="3"
            fill="#dc6973"
          />
          <circle
            cx="65"
            cy="75"
            r="3"
            fill="#dc6973"
          />
        </svg>
        <span
          v-for="i in 25"
          :key="i"
          :class="{ empty: [2, 5, 7, 13, 16, 19, 22].includes(i) }"
        />
      </div>
    </div>
    <div
      v-if="crosswordCountdown(game.state?.open ? null : game.state?.opensAt, now)"
      class="countdown"
      role="timer"
      :aria-label="'Tid til ' + game.title + ' åbner'"
    >
      <span>Åbner om</span
      ><strong>{{ crosswordCountdown(game.state?.open ? null : game.state?.opensAt, now) }}</strong>
    </div>
    <div class="card-bottom">
      <span v-if="game.state?.winner">Vundet af {{ game.state.winner.name }}</span>
      <CrosswordPrize
        v-else
        :puzzle-id="game.id"
      />
      <strong>{{
        game.state?.open
          ? 'Åbn krydsord →'
          : game.opening
            ? 'Åbner ' + game.opening
            : 'Tidspunkt følger'
      }}</strong>
    </div>
  </component>
</template>
<style scoped>
.coming-soon-ribbon {
  position: absolute;
  z-index: 1;
  top: 30px;
  right: -46px;
  width: 190px;
  padding: 7px 0;
  transform: rotate(35deg);
  background: var(--accent);
  color: var(--on-accent);
  box-shadow: 0 3px 10px #0002;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.07em;
  text-align: center;
  pointer-events: none;
}
.marvel-card .mini-crossword::after {
  content: '';
  position: absolute;
  inset: 0;
  background: url('/games/crossword/marvel/marvel.svg') center / 94% auto no-repeat;
  opacity: 0.48;
  transform: rotate(-5deg);
  pointer-events: none;
}
.christmas-mark {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 1;
  filter: drop-shadow(0 3px 5px #0005);
  opacity: 0.85;
  transform: rotate(-5deg);
}
.christmas-card .mini-crossword span {
  opacity: 0.35;
}

.crossword-card {
  position: relative;
  overflow: hidden;
  display: block;
  padding: 22px;
  border: 1px solid var(--hairline);
  border-radius: 24px;
  background: linear-gradient(
    145deg,
    color-mix(in srgb, var(--accent) 9%, var(--surface)),
    var(--surface)
  );
  box-shadow: var(--shadow-sm);
  text-decoration: none;
}
.card-top,
.card-bottom,
.card-body {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: center;
}
.card-top {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: var(--muted);
}
.preview {
  padding: 4px 9px;
  border: 1px solid var(--hairline);
  border-radius: 999px;
  letter-spacing: 0;
}
.card-body {
  margin: 22px 0;
}
h2 {
  font-size: 25px;
}
p {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
  margin: 10px 0 0;
}
.mini-crossword {
  position: relative;
  flex: none;
  display: grid;
  grid-template-columns: repeat(5, 18px);
  gap: 2px;
  transform: rotate(5deg);
}
.mini-crossword span {
  display: grid;
  place-items: center;
  height: 18px;
  border: 1px solid var(--hairline);
  background: var(--accent-soft);
  font-size: 10px;
  font-weight: 800;
}
.mini-crossword .empty {
  visibility: hidden;
}
.card-bottom {
  align-items: flex-end;
  font-size: 10px;
  color: var(--muted);
}
.countdown {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 18px;
  padding: 10px 13px;
  border-radius: 13px;
  background: var(--accent-soft);
  color: var(--text);
}
.countdown span {
  font-size: 12px;
  font-weight: 650;
}
.countdown strong {
  font-size: 23px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.03em;
}
.card-bottom strong {
  flex: none;
  font-size: 12px;
  color: var(--text);
}
.crossword-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
@media (max-width: 350px) {
  .crossword-card {
    padding: 18px;
  }
  .card-body {
    gap: 8px;
  }
  h2 {
    font-size: 22px;
  }
  .mini-crossword {
    grid-template-columns: repeat(5, 14px);
  }
  .mini-crossword span {
    height: 14px;
    font-size: 9px;
  }
}
</style>
