<script setup lang="ts">
const route = useRoute()
const query = computed(() => (import.meta.dev && route.query.demo === '1' ? { demo: '1' } : {}))
const active = computed(() =>
  route.path === '/marked/historik'
    ? 'history'
    : route.query.view === 'companies'
      ? 'companies'
      : 'portfolio',
)
</script>
<template>
  <nav
    class="market-tabs"
    aria-label="Bananbørsen"
  >
    <NuxtLink
      :to="{ path: '/marked', query }"
      :class="{ active: active === 'portfolio' }"
      :aria-current="active === 'portfolio' ? 'page' : undefined"
      >Overblik</NuxtLink
    >
    <NuxtLink
      :to="{ path: '/marked', query: { ...query, view: 'companies' } }"
      :class="{ active: active === 'companies' }"
      :aria-current="active === 'companies' ? 'page' : undefined"
      >Firmaer</NuxtLink
    >
    <NuxtLink
      :to="{ path: '/marked/historik', query }"
      :class="{ active: active === 'history' }"
      :aria-current="active === 'history' ? 'page' : undefined"
      >Historik</NuxtLink
    >
    <MarketInfo />
  </nav>
</template>
