<script setup lang="ts">
import { crosswordCountdown } from '../../utils/crosswordCountdown'
import { sortGameMenu } from '../../utils/gameMenuOrder'
import { CROSSWORDS } from '../../../shared/utils/crosswords'
useHead({ title: 'På Tværs · Stenbygaard Stickers' })
const { season } = useChristmasGames()
const { walletState: state } = useEconomy()
const livePreview = import.meta.dev && useRoute().query.livePreview === '1'
const { view: firstState, now } = useCrossword()
// Local display only; the server's opening time, winner and rewards stay untouched.
const view = computed(() =>
  livePreview
    ? { ...firstState.value, open: true, winner: null, opensAt: null, completed: false }
    : firstState.value,
)
const { view: marvelView } = useCrossword(false, 'marvel')
const { view: secondView } = useCrossword(false, '2')
const cardLink = resolveComponent('NuxtLink')
function openingLabel(opensAt: string | null | undefined) {
  return opensAt
    ? new Date(opensAt).toLocaleString('da-DK', {
        timeZone: 'Europe/Copenhagen',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : ''
}
const cards = computed(() =>
  [
    {
      id: '1',
      kind: 'original',
      title: CROSSWORDS['1'].title,
      description: 'Ét ord ad gangen. Hvem løser hele krydsordet først?',
      to: '/spil/krydsord',
      state: view.value,
    },
    {
      id: 'marvel',
      kind: 'marvel',
      title: CROSSWORDS.marvel.title,
      description: 'Helte, skurke og referencer. Hvem løser Marvel-krydsordet først?',
      to: '/spil/krydsord?id=marvel',
      state: marvelView.value,
    },
    {
      id: '2',
      kind: 'second',
      title: CROSSWORDS['2'].title,
      description: 'Flere ord. Flere krydsninger. Flere referencer.',
      to: '/spil/krydsord?id=2',
      state: secondView.value,
    },
  ].map((card) => ({ ...card, opening: openingLabel(card.state?.opensAt) })),
)
const games = computed(() => sortGameMenu(cards.value, now.value))
</script>

<template>
  <div class="other-games">
    <PageHeader
      title="Spil"
      description="En lille pause i dit eget tempo."
    >
      <template #actions
        ><BananaBalance
          v-if="state"
          :balance="state.wallet.balance"
      /></template>
    </PageHeader>
    <GameSectionNav
      section="other"
      :christmas-visible="season.visible"
    />
    <p
      v-if="livePreview"
      class="live-preview-note"
      role="status"
    >
      Lokal forhåndsvisning: På Tværs #1 er vist som åbent uden vinder.
    </p>
    <div class="game-list">
      <component
        :is="game.state?.open ? cardLink : 'div'"
        v-for="game in games"
        :key="game.id"
        class="crossword-card"
        :class="{
          'marvel-card': game.kind === 'marvel',
          'second-card': game.kind === 'second' && !game.state?.open,
        }"
        :to="game.state?.open ? game.to : undefined"
        :aria-disabled="!game.state?.open || undefined"
      >
        <span
          v-if="game.kind === 'marvel' && !game.state?.open"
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
              game.state?.completed ? 'Gennemført' : game.state?.open ? 'Åbent' : 'Kommer snart'
            }}</span
          >
        </div>
        <div
          v-if="game.kind !== 'second' || game.state?.open"
          class="card-body"
        >
          <div>
            <h2>{{ game.title }}</h2>
            <p>{{ game.description }}</p>
          </div>
          <div
            class="mini-crossword"
            aria-hidden="true"
          >
            <span
              v-for="i in 25"
              :key="i"
              :class="{ empty: [2, 5, 7, 13, 16, 19, 22].includes(i) }"
            />
          </div>
        </div>
        <template v-else>
          <h2>{{ game.title }}</h2>
          <div
            v-if="!game.state?.open"
            class="second-teaser"
          >
            <strong class="second-banner second-soon">KOMMER SNART</strong>
            <strong class="second-banner second-champion">KAN ANNA VINDE IGEN?</strong>
            <strong class="second-banner second-more">592 BOGSTAVER</strong>
          </div>
          <p v-else>{{ game.description }}</p>
        </template>
        <div
          v-if="crosswordCountdown(game.state?.open ? null : game.state?.opensAt, now)"
          class="countdown"
          role="timer"
          :aria-label="'Tid til ' + game.title + ' åbner'"
        >
          <span>Åbner om</span
          ><strong>{{
            crosswordCountdown(game.state?.open ? null : game.state?.opensAt, now)
          }}</strong>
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
    </div>
  </div>
</template>

<style scoped>
.game-list {
  display: grid;
  gap: 18px;
}
.live-preview-note {
  margin: 0 0 14px;
  font-size: 12px;
  color: var(--muted);
}
.second-card {
  overflow: hidden;
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--accent) 18%, var(--surface)),
    var(--surface)
  );
}
.second-card h2 {
  margin-top: 16px;
}
.second-teaser {
  display: grid;
  gap: 10px;
  margin: 22px 0;
  text-align: center;
}
.second-banner {
  display: block;
  padding: 16px 12px;
  border: 1px solid var(--hairline);
  border-radius: 16px;
  box-shadow: var(--shadow-sm);
  color: var(--text);
  font-size: clamp(15px, 4.5vw, 20px);
  font-weight: 800;
  line-height: 1.3;
  letter-spacing: -0.025em;
}
.second-soon {
  background: linear-gradient(135deg, var(--accent-light), var(--accent));
  color: var(--on-accent);
  font-size: clamp(21px, 6vw, 28px);
}
.second-champion {
  background: linear-gradient(135deg, var(--surface), var(--surface-2));
}
.second-more {
  background: linear-gradient(135deg, var(--accent-soft), var(--surface));
}
.second-card .card-bottom {
  flex-wrap: wrap;
}
.second-card .countdown {
  margin-top: 20px;
}
.second-card > p {
  margin-bottom: 22px;
}
.marvel-card {
  position: relative;
  overflow: hidden;
}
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
.other-games {
  max-width: 480px;
  margin: 0 auto;
  padding: calc(20px + var(--safe-t)) 16px 20px;
}
.crossword-card {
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
