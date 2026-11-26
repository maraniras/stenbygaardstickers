<script setup lang="ts">
const route = useRoute()
const { name } = useUser()
const { readyCount } = useDailyAvailability()
const { entry } = useExplore()
const features = useFeatures()
const tab = computed(() => {
  if (
    route.path === '/' ||
    route.path === '/liste' ||
    route.path === '/lande' ||
    route.path === '/upload' ||
    route.path.startsWith('/sticker/')
  )
    return 'explore'
  if (route.path === '/spil' || route.path.startsWith('/spil/')) return 'games'
  if (route.path === '/shop' || route.path.startsWith('/shop/')) return 'shop'
  if (
    route.path === '/mig' ||
    route.path === '/notifikationer' ||
    route.path === '/aktivitet' ||
    route.path === '/nyheder' ||
    route.path === '/praemier' ||
    route.path.startsWith('/admin') ||
    (name.value && route.path === personUrl(name.value))
  )
    return 'me'
  if (route.path === '/rangliste' || route.path.startsWith('/person/')) return 'users'
  return undefined
})
</script>

<template>
  <nav
    class="nav"
    aria-label="Hovedmenu"
  >
    <NuxtLink
      v-if="features.state('stickers').visible"
      :to="entry"
      :class="{ on: tab === 'explore' }"
      :aria-current="tab === 'explore' ? 'page' : undefined"
      aria-label="Udforsk stickers"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4Zm0 0v13.5m6-11V20" />
      </svg>
      <span class="nav-label">Udforsk</span>
    </NuxtLink>
    <NuxtLink
      to="/spil"
      :class="{ on: tab === 'games' }"
      :aria-current="tab === 'games' ? 'page' : undefined"
      :aria-label="readyCount ? `Spil – ${readyCount} daglige spil klar` : 'Spil'"
    >
      <span
        v-if="readyCount"
        class="ready-dot"
        aria-hidden="true"
      />
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path d="M8 6h8c3 0 4 3 5 9 .5 3-2 4-4 1l-1-1H8l-1 1c-2 3-4.5 2-4-1C4 9 5 6 8 6Z" />
        <path d="M8 9v5m-2.5-2.5h5" />
        <circle
          cx="16"
          cy="10"
          r=".8"
        />
        <circle
          cx="18"
          cy="13"
          r=".8"
        />
      </svg>
      <span class="nav-label">Spil</span>
    </NuxtLink>
    <NuxtLink
      v-if="features.state('shop').visible"
      to="/shop"
      :class="{ on: tab === 'shop' }"
      :aria-current="tab === 'shop' ? 'page' : undefined"
      aria-label="Shop"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path d="m8 3-4 7m12-7 4 7M2 10h20l-3 11H5L2 10Zm7 4v3m6-3v3" />
      </svg>
      <span class="nav-label">Shop</span>
    </NuxtLink>
    <NuxtLink
      to="/rangliste"
      :class="{ on: tab === 'users' }"
      :aria-current="tab === 'users' ? 'page' : undefined"
      aria-label="Fællesskab – brugere og rangliste"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <circle
          cx="9"
          cy="8"
          r="3"
        />
        <path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2" />
      </svg>
      <span class="nav-label">Fællesskab</span>
    </NuxtLink>
    <NuxtLink
      :to="name ? personUrl(name) : '/mig'"
      :class="{ on: tab === 'me' }"
      :aria-current="tab === 'me' ? 'page' : undefined"
      aria-label="Mig"
    >
      <UserAvatar
        v-if="name"
        class="me"
        :name="name"
      />
      <svg
        v-else
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <circle
          cx="12"
          cy="8"
          r="4"
        />
        <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
      </svg>
      <span class="nav-label">Mig</span>
    </NuxtLink>
  </nav>
</template>

<style scoped>
.nav {
  position: relative;
  z-index: 1000;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  width: 100%;
  min-height: var(--nav-height);
  gap: 3px;
  padding: 6px max(8px, env(safe-area-inset-right, 0px), calc((100% - 720px) / 2))
    calc(6px + var(--safe-b)) max(8px, env(safe-area-inset-left, 0px), calc((100% - 720px) / 2));
  border-top: 1px solid var(--hairline);
  background: var(--surface);
}
a {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 3px;
  height: 52px;
  padding: 4px;
  border-radius: 12px;
  font-weight: 700;
  font-size: 12px;
  text-decoration: none;
  white-space: nowrap;
  color: var(--muted);
  transition:
    background 0.2s,
    color 0.2s;
}
.ready-dot {
  position: absolute;
  top: 5px;
  left: calc(50% + 8px);
  width: 9px;
  height: 9px;
  border: 2px solid var(--surface);
  border-radius: 50%;
  background: var(--accent);
}
a.on {
  background: var(--ink);
  color: #fff;
}
svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.me {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--accent);
  color: var(--on-accent);
  font-size: 12px;
  font-weight: 800;
}
a:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}
@media (max-width: 389px) {
  .nav-label {
    display: none;
  }
}
</style>
