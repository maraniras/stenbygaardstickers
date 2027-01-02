<script setup lang="ts">
import { SLOT_RTP } from '../../../shared/utils/slots'
const launch = useBananasplitLaunch()
useHead({ title: 'Casino · Stenbygaard Stickers' })
const { walletState: state } = useEconomy()
const { season: christmasSeason } = useChristmasGames()
const { bananjackEnabled, banandittenEnabled, banansplitEnabled } = useRuntimeConfig().public
</script>

<template>
  <div class="casino-page">
    <PageHeader title="Spil"
      ><template #actions
        ><BananaBalance
          v-if="state"
          :balance="state.wallet.balance" /></template
    ></PageHeader>
    <GameSectionNav
      section="casino"
      :christmas-visible="christmasSeason.navigationVisible"
    />
    <CasinoLimit
      class="casino-budget"
      :limit="state?.casinoLimit"
    />
    <CompactGameCard
      title="Bananasplit"
      kind="split"
      :to="banansplitEnabled ? '/spil/bananasplit' : undefined"
      :action="launch.open.value ? 'Spil nu' : 'Kommer snart'"
      :coming-soon="!launch.open.value"
      meta="15–45 🍌 fordelt på tre skåle"
    >
      <template #status><span class="table-label">TRE SKÅLE · DIT VALG</span></template>
      Byg desserten. Spis gevinsten. Undgå rådden topping.
      <template #art
        ><BananasplitArt
          class="split-menu-art"
          :level="5"
      /></template>
      <template
        v-if="!launch.open.value && launch.config.value?.opensAt"
        #extra
        ><GameLaunchCountdown
          :opens-at="launch.config.value.opensAt"
          :now="launch.clock.value"
      /></template>
    </CompactGameCard>
    <CompactGameCard
      title="Bananjack"
      kind="jack"
      :to="bananjackEnabled ? '/spil/bananjack' : undefined"
      :action="bananjackEnabled ? 'Spil nu' : 'Kommer snart'"
      meta="10–50 🍌 i startindsats"
    >
      <template #status><span class="table-label">ÉN SPILLER</span></template>
      {{ bananjackEnabled ? 'Dig mod dealeren. Ram 21.' : 'Vi gør bordet klar.' }}
      <template #art><CasinoMenuArt kind="jack" /></template>
    </CompactGameCard>
    <CompactGameCard
      title="Bananditten"
      kind="slots"
      :to="banandittenEnabled ? '/spil/bananditten' : undefined"
      :action="banandittenEnabled ? 'Spil nu' : 'Kommer snart'"
      meta="5–25 🍌 pr. spin"
    >
      <template #status
        ><span class="table-label">ÉN SPILLER · {{ SLOT_RTP }} % RTP</span></template
      >
      {{ banandittenEnabled ? 'Tre hjul. Bananer eller miv.' : 'Vi gør hjulene klar.' }}
      <template #art><CasinoMenuArt kind="slots" /></template>
    </CompactGameCard>
    <CompactGameCard
      title="Bananhjulet"
      kind="roulette"
      to="/spil/roulette"
      action="Spil nu"
      meta="5–50 🍌 pr. runde"
    >
      <template #status><span class="table-label">FÆLLES BORD · 0 + 00</span></template>
      Find din plads rundt om bordet.
      <template #art><CasinoMenuArt kind="roulette" /></template>
    </CompactGameCard>

    <NuxtLink
      class="daily-link"
      to="/spil"
      ><span>Dagens ekstra chance</span
      ><b>Tag dagens gratis spil <span aria-hidden="true">→</span></b></NuxtLink
    >
  </div>
</template>
<style scoped>
.split-menu-art {
  width: 86px;
  height: 98px;
  margin-top: -6px;
}
.casino-page {
  max-width: 480px;
  margin: 0 auto;
  padding: calc(20px + var(--safe-t)) 16px 18px;
}
.casino-budget {
  margin-bottom: 14px;
}
.table-label {
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.1em;
  color: #e2cf9a;
}
.daily-link {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 16px;
  padding: 14px 16px;
  border: 1px solid var(--hairline);
  border-radius: 17px;
  background: var(--surface);
  color: var(--text);
  text-decoration: none;
}
.daily-link > span {
  font-size: 10px;
  color: var(--muted);
}
.daily-link b {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}
a:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 3px;
}
</style>
