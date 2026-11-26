<script setup lang="ts">
const { online, reads } = useConnectionHealth()
const route = useRoute()
const relevant = computed(() =>
  Object.entries(reads.value).filter(([key]) => {
    if (route.path.startsWith('/marked')) return key.startsWith('/api/market')
    if (route.path.startsWith('/spil/')) {
      const game = (
        {
          bananjack: 'bananjack',
          bananditten: 'slots',
          roulette: 'roulette',
          krydsord: 'crossword',
          pakkeleg: 'parcel',
          julekalender: 'advent',
        } as Record<string, string>
      )[route.path.split('/')[2]!]
      return game ? key.startsWith(`/api/games/${game}`) : key === '/api/economy/me'
    }
    return ['/', '/liste', '/lande'].includes(route.path) ||
      route.path.startsWith('/person/') ||
      route.path.startsWith('/sticker/')
      ? key === '/api/stickers'
      : false
  }),
)
const failed = computed(() => relevant.value.some(([, value]) => value.failed))
const last = computed(() =>
  Math.min(...relevant.value.filter(([, v]) => v.at !== null).map(([, v]) => v.at!)),
)
const time = computed(() =>
  Number.isFinite(last.value)
    ? new Date(last.value).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' })
    : null,
)
</script>
<template>
  <aside
    v-if="!online || failed"
    class="connection-status"
    role="status"
  >
    <b>{{ !online ? 'Du er offline' : 'Forbindelsen er afbrudt' }}</b
    ><span
      >{{
        time ? `Viser gemte data · senest opdateret kl. ${time}.` : 'Data kan ikke hentes lige nu.'
      }}
      Prøv igen, når forbindelsen er tilbage.</span
    >
  </aside>
</template>
<style scoped>
.connection-status {
  margin: 12px 16px;
  padding: 12px 14px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  background: var(--surface-2);
  font-size: 12px;
  line-height: 1.5;
}
.connection-status b,
.connection-status span {
  display: block;
}
.connection-status span {
  color: var(--muted);
}
</style>
