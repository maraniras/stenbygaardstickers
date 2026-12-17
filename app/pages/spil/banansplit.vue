<script setup lang="ts">
import { SPLIT_BETS, SPLIT_MAX_LEVEL, splitValue } from '../../../shared/utils/banansplit'
definePageMeta({
  alias: ['/spil/bananasplit'],
  middleware: () => {
    if (!useRuntimeConfig().public.banansplitEnabled)
      return navigateTo('/spil/casino', { replace: true })
  },
})
useHead({ title: 'Bananasplit · Stenbygaard Stickers' })
const launch = useBananasplitLaunch()
const {
  soundEnabled,
  toggleSound,
  name,
  ready,
  data,
  game,
  playing,
  canStart,
  busy,
  error,
  bet,
  reveal,
  animation,
  refresh,
  play,
} = useBanansplit(launch.open, launch.reload)
const waitingForLaunch = computed(
  () => !launch.open.value || error.value === 'Bananasplit kommer snart.',
)
const rules = ref(false)
const chosen = ref<number | null>(null)
const selected = computed(() => (chosen.value === null ? null : game.value?.bowls[chosen.value]))
const secured = computed(() => game.value?.payout ?? 0)
const atRisk = computed(
  () =>
    game.value?.bowls.reduce(
      (total, bowl) => total + (bowl.status === 'active' ? bowl.value : 0),
      0,
    ) ?? 0,
)
const edible = computed(
  () =>
    game.value?.bowls.reduce(
      (total, bowl) => total + (bowl.status === 'active' && bowl.level > 0 ? bowl.value : 0),
      0,
    ) ?? 0,
)
const net = computed(() => (game.value?.payout ?? 0) - (game.value?.bet ?? 0))
const last = computed(() => game.value?.lastAction)
const caption = computed(() => {
  if (!game.value) return 'Tre skåle. Tre chancer. Hvor længe tør du bygge videre?'
  if (game.value.status === 'finished')
    return net.value > 0
      ? 'Desserten betalte sig!'
      : net.value === 0
        ? 'Lige op. Skålene er tomme.'
        : 'Den dessert blev dyr.'
  if (!last.value) return 'Vælg en skål og giv den sin første topping.'
  const prefix = last.value.bowls ? 'Skålene: ' : `Skål ${last.value.bowl + 1}: `
  return (
    prefix +
    (last.value.kind === 'rotten'
      ? 'Rådden topping! De andre skåle kan fortsætte.'
      : last.value.kind === 'good'
        ? 'God topping! Spis gevinsten eller tag en chance mere.'
        : `${last.value.value.toLocaleString('da-DK')} bananer sikret${last.value.kind === 'maximum' ? ' — fem gode toppings!' : '.'}`)
  )
})
const pause = useCasinoPause(() => ({
  owner: name.value,
  round: game.value?.id,
  resultReady: game.value?.status === 'finished' && !busy.value && !animation.value,
  net: net.value,
  limit: data.value?.dailyLimit,
}))
watch(name, () => {
  chosen.value = null
  rules.value = false
})
async function choose(choice: number) {
  if (chosen.value === null || busy.value) return
  if (await play('choose', chosen.value, choice)) chosen.value = null
}
</script>
<template>
  <div
    class="split-page"
    :class="{ 'round-finished': game?.status === 'finished' }"
  >
    <CasinoPauseDialog
      v-if="pause.open.value"
      @close="pause.close"
    />
    <PageHeader
      back-to="/spil/casino"
      compact
    >
      <template #title>Banana<span class="game-title-accent">split</span></template>
      <template #actions
        ><BananaBalance
          v-if="data"
          :balance="data.balance"
        /><button
          class="info-button"
          aria-label="Sådan spiller du Bananasplit"
          @click="rules = true"
        >
          ⓘ
        </button></template
      >
    </PageHeader>
    <AppLoading
      v-if="!launch.ready.value && !launch.error.value"
      compact
      label="Henter Bananasplit…"
    />
    <section
      v-else-if="waitingForLaunch"
      class="panel launch-panel"
    >
      <BananasplitArt :level="5" />
      <span class="launch-eyebrow">Kommer snart</span>
      <h2>Bananasplit åbner snart</h2>
      <p>Tre skåle. Gode toppings. Og en dessert, der kan blive dyr.</p>
      <GameLaunchCountdown
        v-if="launch.config.value?.opensAt"
        :opens-at="launch.config.value.opensAt"
        :now="launch.clock.value"
      />
      <p v-else>Vi gør skålene klar. Åbningsdatoen kommer her.</p>
      <p
        v-if="launch.error.value"
        role="alert"
      >
        {{ launch.error.value }}
        <button
          class="chip"
          @click="launch.reload"
        >
          Hent igen
        </button>
      </p>
    </section>
    <section
      v-else-if="ready && !name"
      class="login panel"
    >
      <strong>Hvem vil have dessert?</strong>
      <p>Vælg dit navn for at spille med dine bananer.</p>
      <NuxtLink
        class="btn"
        to="/mig"
        >Vælg mit navn</NuxtLink
      >
    </section>
    <AppLoading
      v-else-if="!data && !error"
      compact
      label="Gør dine skåle klar…"
    />
    <div
      v-if="error && !waitingForLaunch"
      class="error"
      role="alert"
    >
      {{ error
      }}<button
        class="btn secondary"
        :disabled="busy"
        @click="refresh"
      >
        Hent runden igen
      </button>
    </div>
    <template v-if="data && !waitingForLaunch">
      <section
        class="split-totals"
        aria-label="Rundens bananer"
      >
        <div>
          <span>I dine skåle</span><strong>{{ atRisk.toLocaleString('da-DK') }} 🍌</strong>
        </div>
        <div>
          <span>Spist og sikret</span
          ><strong class="positive">{{ secured.toLocaleString('da-DK') }} 🍌</strong>
        </div>
      </section>
      <div class="round-line">
        <span>{{ game ? `Indsats: ${game.bet} 🍌` : 'Din næste dessert' }}</span
        ><span>{{ game ? game.unit : bet / 3 }} 🍌 pr. skål</span>
      </div>
      <div
        v-if="game"
        class="bowls"
        :aria-busy="busy"
      >
        <BanansplitBowl
          v-for="(bowl, index) in game.bowls"
          :key="game.id + ':' + index"
          :bowl="bowl"
          :index="index"
          :disabled="busy"
          @more="chosen = index"
          @cashout="play('cashout', index)"
        />
      </div>
      <div
        v-else
        class="dessert-preview"
        aria-hidden="true"
      >
        <BananasplitArt
          v-for="variant in [0, 1, 2]"
          :key="variant"
          :variant="variant"
          :level="3"
        />
      </div>
      <button
        v-if="playing"
        class="eat-all btn"
        :disabled="busy || !edible"
        @click="play('cashout-all')"
      >
        Spis alle · {{ edible.toLocaleString('da-DK') }} 🍌
      </button>
      <div
        v-if="!playing"
        class="round-result"
        role="status"
        aria-live="polite"
      >
        <strong
          v-if="game?.status === 'finished'"
          :class="net > 0 ? 'positive' : net < 0 ? 'negative' : ''"
          >{{ net > 0 ? '+' : '' }}{{ net.toLocaleString('da-DK') }} 🍌</strong
        ><span>{{ caption }}</span>
      </div>
      <section
        v-if="!playing"
        class="start-controls"
      >
        <button
          class="start"
          :disabled="!canStart"
          @click="play('start')"
        >
          <span>{{ busy ? 'Henter…' : `${game ? 'Ny runde' : 'Start runde'} · ${bet} 🍌` }}</span>
          <span aria-hidden="true">↻</span>
        </button>
        <div
          class="bets"
          role="group"
          aria-label="Vælg samlet indsats"
        >
          <button
            v-for="amount in SPLIT_BETS"
            :key="amount"
            :disabled="busy || data.balance < amount || data.dailyLimit.remaining < amount"
            :aria-pressed="bet === amount"
            @click="bet = amount"
          >
            {{ amount }} 🍌
          </button>
        </div>
        <p
          v-if="data.balance < bet"
          class="hint"
        >
          Du har ikke bananer nok til den indsats.
        </p>
        <p
          v-else-if="data.dailyLimit.remaining < bet"
          class="hint"
        >
          Vælg en mindre indsats eller vent til dagsgrænsen nulstilles kl. 04.00.
        </p>
      </section>
      <div class="split-tools">
        <CasinoLimit
          :limit="data.dailyLimit"
          compact
        />
        <button
          :aria-pressed="soundEnabled"
          aria-label="Spillyd"
          @click="toggleSound"
        >
          Lyd {{ soundEnabled ? 'til' : 'fra' }}
        </button>
      </div>
    </template>
    <AppDialog
      v-if="chosen !== null && selected"
      label="Vælg topping"
      centered
      @close="!busy && (chosen = null)"
    >
      <section class="topping-dialog">
        <header>
          <h2>Topping til skål {{ chosen + 1 }}</h2>
          <AppCloseButton
            :disabled="busy"
            label="Luk toppingvalg"
            @click="!busy && (chosen = null)"
          />
        </header>
        <p>
          {{ selected.value.toLocaleString('da-DK') }} 🍌 →
          <strong
            >{{ splitValue(game!.unit, selected.level + 1).toLocaleString('da-DK') }} 🍌</strong
          >
          ved god topping
        </p>
        <div class="toppings">
          <button
            v-for="choice in [0, 1]"
            :key="choice"
            :disabled="busy"
            :class="{
              good: reveal?.goodChoice === choice,
              rotten: reveal && reveal.goodChoice !== undefined && reveal.goodChoice !== choice,
            }"
            @click="choose(choice)"
          >
            <BananasplitToppingArt
              :result="
                reveal?.goodChoice === undefined
                  ? undefined
                  : reveal.goodChoice === choice
                    ? 'good'
                    : 'rotten'
              "
            />
            <b>{{
              reveal?.goodChoice === choice
                ? 'God topping'
                : reveal && reveal.goodChoice !== undefined
                  ? 'Rådden topping'
                  : `Topping ${choice === 0 ? 'A' : 'B'}`
            }}</b>
          </button>
        </div>
        <p
          class="topping-note"
          role="status"
        >
          {{
            reveal
              ? reveal.kind === 'rotten'
                ? 'Den skål er tabt.'
                : reveal.kind === 'maximum'
                  ? 'Fem gode toppings! Skålen indløses automatisk.'
                  : 'Desserten vokser!'
              : 'Én er god. Én er rådden. Dit valg gælder kun denne skål.'
          }}
        </p>
      </section>
    </AppDialog>
    <AppDialog
      v-if="rules"
      label="Sådan spiller du Bananasplit"
      @close="rules = false"
    >
      <section class="rules">
        <header>
          <h2>Sådan spiller du</h2>
          <AppCloseButton
            label="Luk regler"
            @click="rules = false"
          />
        </header>
        <p>
          Din indsats deles ligeligt mellem tre skåle. Du spiller hver skål uafhængigt af de andre.
        </p>
        <p>
          <strong>Én kugle mere:</strong> Vælg mellem to skjulte toppings. Én er god og øger skålens
          værdi med 1,9× pr. succes. Den anden er rådden og taber den skål.
        </p>
        <p>
          <strong>Spis gevinsten:</strong> Efter første gode topping kan du indløse skålen. De andre
          skåle kan fortsætte. Ved {{ SPLIT_MAX_LEVEL }} gode toppings indløses skålen automatisk.
        </p>
        <p>
          Udbetalinger inkluderer skålens indsats og rundes ned til hele bananer. Tilbagebetalingen
          afhænger af, hvornår du stopper: 90–95 % efter ét valg og lavere ved flere valg. Afrunding
          kan reducere den lidt yderligere.
        </p>
        <p>
          Højeste indsats er 45 bananer. Højeste udbetaling er
          {{ (3 * splitValue(15, SPLIT_MAX_LEVEL)).toLocaleString('da-DK') }} bananer, hvis alle tre
          skåle når fem gode toppings. Udfaldet vælges på serveren. Din runde gemmes, hvis du
          forlader spillet.
        </p>
        <p>
          Alle skåle deler casinoets daglige tabsgrænse med de andre casinospil. Åbne skåle
          reserverer deres indsats, indtil de afsluttes.
        </p>
      </section>
    </AppDialog>
  </div>
</template>
<style scoped>
.split-page {
  max-width: 500px;
  margin: 0 auto;
  padding: calc(12px + var(--safe-t)) 12px 6px;
}
.launch-panel {
  text-align: center;
  margin: 20px 0;
}
.launch-panel > .split-art {
  width: 180px;
  height: 190px;
  margin: 0 auto;
  display: block;
}
.launch-panel h2 {
  margin: 10px 0;
}
.launch-panel p {
  color: var(--muted);
  font-size: 13px;
}
.launch-panel .launch-countdown {
  margin-top: 20px;
}
.launch-eyebrow {
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--title);
  font-weight: 800;
}
.split-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
}
.split-tools :deep(.casino-limit) {
  flex: 1;
  min-width: 0;
}
.split-tools button {
  flex-shrink: 0;
  min-height: 40px;
  padding: 8px 13px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface);
  color: var(--muted);
  font-size: 12px;
}
.info-button {
  width: 40px;
  height: 40px;
  border: 1px solid var(--hairline);
  border-radius: 13px;
  background: var(--surface);
  color: var(--muted);
  font-size: 22px;
}
.split-totals {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin: 10px 0 8px;
}
.split-totals div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.split-totals div:last-child {
  text-align: right;
}
.split-totals span {
  font-size: 12px;
  color: var(--muted);
}
.split-totals strong {
  font-size: 25px;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
}
.positive {
  color: light-dark(#257348, #7ad9a0);
}
.negative {
  color: light-dark(#a53746, #ff9daa);
}
.round-line {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  border-top: 1px solid var(--hairline);
  padding: 8px 0;
  font-size: 12px;
  color: var(--muted);
}
.bowls {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 7px;
}
.round-finished :deep(.settled) {
  display: none;
}
.round-finished :deep(.dessert) {
  height: clamp(65px, 11svh, 110px);
}
.dessert-preview {
  min-height: 140px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  padding: 0 12px;
}
.dessert-preview .split-art {
  width: 34%;
  height: 140px;
}
.dessert-preview .split-art:nth-child(2) {
  transform: translateY(-12px) scale(1.12);
}
.round-result {
  min-height: 48px;
  padding: 6px 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  text-align: center;
  font-size: 12px;
}
.round-result strong {
  font-size: 24px;
}
.eat-all {
  width: 100%;
  min-height: 44px;
  margin: 8px 0;
}
.start-controls {
  margin-bottom: 14px;
}
.start {
  width: 100%;
  min-height: 53px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 19px;
  border: 1px solid #bd965c;
  border-radius: 15px;
  background: linear-gradient(145deg, #fff0bb, #edc477 45%, #d3a15a);
  box-shadow: 0 3px 0 #81572f;
  color: #3b2930;
  font: inherit;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.1;
  cursor: pointer;
}
.start > span + span {
  font-size: 28px;
}
.start:disabled {
  opacity: 0.6;
  cursor: default;
}
.start:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 4px;
}
.start:active:not(:disabled) {
  transform: translateY(2px);
  box-shadow: 0 1px 0 #81572f;
}
.bets {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-top: 14px;
}
.bets button {
  min-height: 44px;
  padding: 6px 2px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
}
.bets button[aria-pressed='true'] {
  background: var(--accent-soft);
  border-color: var(--accent);
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.hint {
  font-size: 12px;
  color: var(--muted);
}
.panel,
.error {
  padding: 16px;
  background: var(--surface);
  border: 1px solid var(--hairline);
  border-radius: 18px;
}
.error {
  margin: 10px 0;
  font-size: 12px;
}
.error button {
  margin-top: 8px;
}
.login p {
  font-size: 13px;
  color: var(--muted);
}
.topping-dialog,
.rules {
  padding: 22px 18px;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
h2 {
  font-size: 22px;
}
.topping-dialog p,
.rules p {
  font-size: 13px;
  line-height: 1.65;
  color: var(--muted);
}
.toppings {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 18px;
}
.toppings button {
  min-height: 170px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border: 1px solid var(--hairline);
  border-radius: 18px;
  background: var(--surface-2);
  color: var(--text);
}
.toppings span {
  font-size: 48px;
}
.toppings b {
  font-size: 13px;
}
.toppings .good {
  border-color: #609c75;
  background: light-dark(#e2f1e7, #244e38);
  opacity: 1;
}
.toppings .rotten {
  border-color: #bd7780;
  background: light-dark(#fbe7e9, #592d35);
  opacity: 1;
}
.topping-note {
  min-height: 44px;
  text-align: center;
}
</style>
