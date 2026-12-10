<script setup lang="ts">
import type { SplitStats } from '../../shared/types/banansplit'
const props = defineProps<{ stats: SplitStats }>()
const note = computed(() => {
  const base = 'Netto er udbetalt minus indsat i afsluttede runder. Badgebonusser tæller ikke med.'
  const covered = props.stats.financialRounds ?? 0
  return covered < props.stats.rounds
    ? `${base} Økonomitallene dækker ${covered} af ${props.stats.rounds} registrerede runder; ældre beløb kan ikke genskabes.`
    : base
})
</script>
<template>
  <CasinoProfileStats
    v-if="stats.rounds > 0"
    title="Bananasplit"
    image="/badges/custom/bananasplit-rounds.webp"
    :summary="`${stats.rounds.toLocaleString('da-DK')} runder · ${(stats.profitableRounds ?? 0).toLocaleString('da-DK')} med overskud`"
    :rows="[
      { label: 'Runder', value: stats.rounds },
      { label: 'Runder med overskud', value: stats.profitableRounds ?? 0 },
      { label: 'Skåle på maksimum', value: stats.maximumBowls },
      { label: 'Perfekte runder', value: stats.perfectRounds },
      { label: 'Samlet indsat', value: stats.totalStaked ?? 0 },
      { label: 'Samlet udbetalt', value: stats.totalPaid ?? 0 },
      { label: 'Største nettogevinst', value: stats.biggestNet, bananas: true },
      { label: 'Netto fra spillet', value: stats.net ?? 0, bananas: true },
    ]"
    :note="note"
  />
</template>
