<script setup lang="ts">
defineProps<{ portfolioValue: number }>()
const { walletState } = useEconomy()
</script>

<template>
  <BananaBalance
    v-if="walletState"
    :balance="walletState.wallet.balance"
    :portfolio-value="portfolioValue"
  />
</template>
