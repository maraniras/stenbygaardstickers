<script setup lang="ts">
useHead({ title: 'Daglige spil · Stenbygaard Stickers' })
const { season: christmasSeason } = useChristmasGames()
const { name, ready } = useUser()
const features = useFeatures()
const { state, error, loading, reload } = useEconomy({ daily: true })
const cityDone = computed(() =>
  Boolean(
    state.value?.city.finished ||
    state.value?.city.won ||
    (state.value?.city.guesses.length ?? 0) >= 5,
  ),
)
const wheelDone = computed(
  () =>
    !!state.value &&
    (state.value.wheelSpinsUsed ?? (state.value.wheel ? 1 : 0)) >=
      (state.value.wheelSpinLimit ?? 1),
)
const wordleDone = computed(() =>
  Boolean(
    state.value?.wordle?.finished ||
    state.value?.wordle?.won ||
    (state.value?.wordle?.guesses.length ?? 0) >= 6,
  ),
)
</script>
<template>
  <div class="daily-page">
    <PageHeader title="Spil">
      <template #actions
        ><BananaBalance
          v-if="state"
          :balance="state.wallet.balance"
      /></template>
    </PageHeader>
    <GameSectionNav
      section="daily"
      :christmas-visible="christmasSeason.navigationVisible"
    />
    <div class="daily-reset">
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <circle
          cx="12"
          cy="12"
          r="9"
        />
        <path d="M12 7v5l3 2" />
      </svg>
      <div>
        <b>{{
          cityDone && wheelDone && wordleDone ? 'Du er med igen i morgen' : 'En ny chance hver dag'
        }}</b
        ><span>Nye spil kl. 04.00</span>
      </div>
    </div>
    <div
      v-if="ready && !name"
      class="login-box"
    >
      <b>Hvem spiller med?</b>
      <p>
        Vælg dit navn, og få 250 bananer i startsaldo. Dine spil og bananer følger dig på alle dine
        enheder.
      </p>
      <NuxtLink
        class="btn"
        to="/mig"
        >Vælg mit navn</NuxtLink
      >
    </div>
    <div
      v-if="error"
      class="error"
      role="alert"
    >
      {{ error }} <button @click="reload">Prøv igen</button>
    </div>

    <p
      v-if="loading && !state && name"
      class="loading-note"
      role="status"
    >
      Henter dagens spil…
    </p>
    <template v-if="features.state('daily').visible">
      <CompactGameCard
        title="Wordle"
        kind="wordle"
        to="/spil/wordle"
        :completed="wordleDone"
        :action="
          wordleDone ? 'Se resultat' : state?.wordle?.guesses.length ? 'Fortsæt' : 'Spil Wordle'
        "
        :meta="wordleDone ? undefined : 'Op til 50 🍌'"
      >
        <template #status
          ><GameStatus
            :done="wordleDone"
            :remaining="
              name && state ? Math.max(0, 6 - (state.wordle?.guesses.length ?? 0)) : undefined
            "
            :started="!!state?.wordle?.guesses.length"
            :loading="!ready || (!!name && !state)"
        /></template>
        {{
          wordleDone
            ? state?.wordle?.won
              ? `Dagens ord er løst · +${state.wordle.reward} 🍌`
              : 'Seks forsøg brugt. Nyt ord i morgen.'
            : 'Gæt dagens ord på fem bogstaver.'
        }}
        <template #art
          ><div class="letter-art">
            <span
              v-for="(letter, index) in ['O', 'R', 'D', 'E', 'T']"
              :key="index"
              :class="{ yellow: index === 1, grey: index === 3 }"
              >{{ letter }}</span
            >
          </div></template
        >
      </CompactGameCard>
      <CompactGameCard
        title="Emil er faret vild"
        kind="city"
        to="/spil/byen"
        :completed="cityDone"
        :action="cityDone ? 'Se resultat' : state?.city.guesses.length ? 'Fortsæt' : 'Find Emil'"
        :meta="cityDone ? undefined : 'Op til 50 🍌'"
      >
        <template #status
          ><GameStatus
            :done="cityDone"
            :remaining="name && state ? Math.max(0, 5 - state.city.guesses.length) : undefined"
            :started="!!state?.city.guesses.length"
            :loading="!ready || (!!name && !state)"
        /></template>
        {{
          cityDone
            ? state?.city.won
              ? `Du fandt ${state.city.answer?.name} · +${state.city.reward} 🍌`
              : `Emil var i ${state?.city.answer?.name}. Ny by i morgen.`
            : 'Find hovedstaden fra oven.'
        }}
        <template #art
          ><DailyGameArt
            kind="city"
            compact
        /></template>
      </CompactGameCard>
      <CompactGameCard
        title="Dagens lykkehjul"
        kind="wheel"
        to="/spil/hjulet"
        :completed="wheelDone"
        :action="wheelDone ? 'Se resultat' : 'Spind hjulet'"
        :meta="wheelDone ? undefined : 'Gratis hver dag'"
      >
        <template #status
          ><GameStatus
            :done="wheelDone"
            :remaining="
              name && state
                ? Math.max(
                    0,
                    (state.wheelSpinLimit ?? 1) - (state.wheelSpinsUsed ?? (state.wheel ? 1 : 0)),
                  )
                : undefined
            "
            :loading="!ready || (!!name && !state)"
        /></template>
        {{
          wheelDone
            ? state?.wheel?.prize
              ? `Du vandt ${state.wheel.prize} 🍌 ${state.wheelSpinLimit > 1 ? 'på dit seneste spin' : 'i dag'}.`
              : 'Miv i dag. Måske i morgen?'
            : 'Ét spin. Bananer eller bare… Miv.'
        }}
        <template #art
          ><DailyGameArt
            kind="wheel"
            compact
        /></template>
      </CompactGameCard>
    </template>

    <div
      v-if="state"
      class="streaks"
    >
      <span
        >🌍 {{ state.wallet.stats.cityStreak }}
        {{ state.wallet.stats.cityStreak === 1 ? 'dags' : 'dages' }} vinderstime</span
      >
      <span
        >🎡 {{ state.wallet.stats.wheelStreak }}
        {{ state.wallet.stats.wheelStreak === 1 ? 'dags' : 'dages' }} hjulstime</span
      >
    </div>
  </div>
</template>
<style scoped>
.daily-page {
  max-width: 480px;
  margin: 0 auto;
  padding: calc(20px + var(--safe-t)) 16px 18px;
}
.daily-reset {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 14px 0;
}
.daily-reset > svg {
  width: 32px;
  height: 32px;
  padding: 8px;
  flex: none;
  border-radius: 11px;
  background: var(--surface);
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}
.daily-reset b {
  display: block;
  font-size: 12px;
}
.daily-reset div > span {
  display: block;
  color: var(--muted);
  font-size: 11px;
  margin-top: 2px;
}
.letter-art {
  display: grid;
  grid-template-columns: repeat(3, 26px);
  place-content: center;
  gap: 5px;
  width: 100%;
  height: 100%;
  transform: rotate(-5deg);
}
.letter-art span {
  display: grid;
  place-items: center;
  width: 26px;
  height: 30px;
  border-radius: 5px;
  background: #387b57;
  color: white;
  font-size: 18px;
  font-weight: 850;
  box-shadow: 0 3px 7px #0002;
}
.letter-art .yellow {
  background: #a27924;
  transform: rotate(7deg);
}
.letter-art .grey {
  background: #646975;
}
.streaks {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  padding-top: 8px;
  color: var(--muted);
  font-size: 10px;
}
.login-box {
  margin-bottom: 16px;
  padding: 16px;
  border-radius: 18px;
  background: var(--accent-soft);
}
.login-box b {
  font-size: 15px;
}
.login-box p,
.error,
.loading-note {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}
.login-box .btn {
  min-height: 44px;
  font-size: 13px;
}
.error {
  margin-bottom: 15px;
}
.error button {
  min-height: 44px;
  border: 0;
  background: none;
  color: var(--text);
  text-decoration: underline;
}
button:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 3px;
}
@media (max-width: 350px) {
  .letter-art {
    grid-template-columns: repeat(3, 22px);
    gap: 4px;
  }
  .letter-art span {
    width: 22px;
    height: 27px;
    font-size: 15px;
  }
}
</style>
