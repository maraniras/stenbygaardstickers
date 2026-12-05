<script setup lang="ts">
import { sortGameMenu, partitionGameMenu } from '../utils/gameMenuOrder'
import { CROSSWORDS } from '../../shared/utils/crosswords'
const props = withDefaults(defineProps<{ collection?: 'main' | 'completed' | 'available' }>(), {
  collection: 'main',
})
const collectionTitle = computed(() =>
  props.collection === 'completed' ? 'Gennemførte' : 'Flere krydsord',
)
useHead(() => ({
  title: `${props.collection === 'main' ? 'På Tværs' : collectionTitle.value + ' · På Tværs'} · Stenbygaard Stickers`,
}))
const { season } = useChristmasGames()
const { walletState: state } = useEconomy()
const livePreview = import.meta.dev && useRoute().query.livePreview === '1'
const {
  view: firstState,
  now,
  pending: firstPending,
  error: firstError,
  reload: reloadFirst,
} = useCrossword()
// Local display only; the server's opening time, winner and rewards stay untouched.
const view = computed(() =>
  livePreview && firstState.value
    ? { ...firstState.value, open: true, winner: null, opensAt: null, completed: false }
    : firstState.value,
)
const {
  view: marvelView,
  pending: marvelPending,
  error: marvelError,
  reload: reloadMarvel,
} = useCrossword(false, 'marvel')
const {
  view: secondView,
  pending: secondPending,
  error: secondError,
  reload: reloadSecond,
} = useCrossword(false, '2')
const {
  view: christmasView,
  pending: christmasPending,
  error: christmasError,
  reload: reloadChristmas,
} = useCrossword(false, 'christmas')
const {
  view: thirdView,
  pending: thirdPending,
  error: thirdError,
  reload: reloadThird,
} = useCrossword(false, '3')
const menuReady = computed(
  () =>
    !!firstState.value &&
    !!marvelView.value &&
    !!secondView.value &&
    !!christmasView.value &&
    !!thirdView.value,
)
const menuError = computed(
  () =>
    !menuReady.value &&
    !firstPending.value &&
    !marvelPending.value &&
    !secondPending.value &&
    !christmasPending.value &&
    !thirdPending.value &&
    !!(
      firstError.value ||
      marvelError.value ||
      secondError.value ||
      christmasError.value ||
      thirdError.value
    ),
)
async function retryGames() {
  await Promise.allSettled([
    reloadFirst(),
    reloadMarvel(),
    reloadSecond(),
    reloadChristmas(),
    reloadThird(),
  ])
}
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
    {
      id: 'christmas',
      kind: 'christmas',
      title: CROSSWORDS.christmas.title,
      description: '141 juleord, vinterreferencer og en eksklusiv julepræmie.',
      to: '/spil/krydsord?id=christmas',
      state: christmasView.value,
    },
    {
      id: '3',
      kind: 'third',
      title: CROSSWORDS['3'].title,
      description: 'Nye ord og nye udfordringer. Hvem tager den næste sejr?',
      to: '/spil/krydsord?id=3',
      state: thirdView.value,
    },
  ].map((card) => ({ ...card, opening: openingLabel(card.state?.opensAt) })),
)
const games = computed(() => (menuReady.value ? sortGameMenu(cards.value, now.value) : []))

const groups = computed(() => partitionGameMenu(games.value, now.value))
const archived = computed(() =>
  props.collection === 'completed' ? groups.value.completed : groups.value.available,
)
</script>

<template>
  <div class="other-games">
    <PageHeader
      :title="props.collection === 'main' ? 'Spil' : collectionTitle"
      :back-to="props.collection === 'main' ? undefined : '/spil/oevrige'"
      back-label="På Tværs"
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
    >
      Lokal forhåndsvisning: På Tværs #1 er vist som åbent uden vinder.
    </p>
    <div
      v-if="!menuReady"
      :aria-busy="!menuError"
    >
      <template v-if="menuError"
        ><p role="alert">Kunne ikke hente spillene.</p>
        <button
          class="btn"
          @click="retryGames"
        >
          Prøv igen
        </button></template
      >
      <LoadingCards
        v-else
        :count="4"
        label="Henter spil…"
      />
    </div>
    <template v-else-if="props.collection === 'main'">
      <div
        v-if="groups.featured.length"
        class="game-list"
      >
        <CrosswordMenuCard
          v-for="game in groups.featured"
          :key="game.id"
          :game="game"
          :now="now"
        />
      </div>
      <nav
        class="collections"
        aria-label="Flere På Tværs"
      >
        <NuxtLink
          to="/spil/pa-tvaers/gennemfoerte"
          class="collection-card"
          ><span
            class="collection-icon"
            aria-hidden="true"
            >✓</span
          ><strong>Gennemførte</strong><span>{{ groups.completed.length }} krydsord</span
          ><span class="collection-action">Se dine løsninger →</span></NuxtLink
        >
        <NuxtLink
          to="/spil/pa-tvaers/flere"
          class="collection-card"
          ><span
            class="collection-icon"
            aria-hidden="true"
            >▦</span
          ><strong>Flere krydsord</strong><span>{{ groups.available.length }} at løse</span
          ><span class="collection-action">Find et krydsord →</span></NuxtLink
        >
      </nav>
      <div
        v-if="groups.undated.length"
        class="game-list"
      >
        <CrosswordMenuCard
          v-for="game in groups.undated"
          :key="game.id"
          :game="game"
          :now="now"
        />
      </div>
    </template>
    <template v-else>
      <p class="collection-intro">
        {{
          props.collection === 'completed'
            ? 'Dine gennemførte krydsord og løsninger.'
            : 'Krydsord med en vinder fra mere end en uge siden, som du stadig kan løse.'
        }}
      </p>
      <div
        v-if="archived.length"
        class="game-list"
      >
        <CrosswordMenuCard
          v-for="game in archived"
          :key="game.id"
          :game="game"
          :now="now"
        />
      </div>
      <div
        v-else
        class="empty-collection"
      >
        <p>
          {{
            props.collection === 'completed'
              ? 'Du har ikke gennemført et krydsord endnu.'
              : 'Her kommer flere krydsord, når der er gået en uge siden vinderen blev fundet.'
          }}
        </p>
        <NuxtLink
          class="btn"
          to="/spil/oevrige"
          >Tilbage til På Tværs</NuxtLink
        >
      </div>
    </template>
  </div>
</template>
<style scoped>
.other-games {
  max-width: 480px;
  margin: 0 auto;
  padding: calc(20px + var(--safe-t)) 16px 20px;
}
.game-list {
  display: grid;
  gap: 18px;
}
.collections {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin: 20px 0;
}
.collection-card {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
  padding: 18px 12px;
  border: 1px solid var(--hairline);
  border-radius: 20px;
  background: var(--surface);
  color: var(--text);
  text-decoration: none;
  box-shadow: var(--shadow-sm);
}
.collection-icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 12px;
  background: var(--accent-soft);
  font-size: 24px;
}
.collection-card strong {
  font-size: 16px;
  overflow-wrap: anywhere;
}
.collection-card > span:not(.collection-icon) {
  font-size: 12px;
  color: var(--muted);
}
.collection-action {
  margin-top: auto;
  padding-top: 8px;
}
.collection-intro,
.empty-collection p,
.live-preview-note {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.6;
  margin-bottom: 18px;
}
a:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
</style>
