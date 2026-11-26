<script setup lang="ts">
import { restoreContentScroll } from './utils/restoreScroll'
const { unlocked } = useUnlock()
const { ready, failed, reload } = useStickers()

// Sæsontema på <html>, så CSS-variablerne skifter overalt
const { theme } = useTheme()
watchEffect(() => {
  document.documentElement.dataset.theme = theme.value
})
const { dark } = useAppearance()
useEconomy()
useActivity()
useChristmasDiscovery()
useHead(() => ({ meta: [{ name: 'theme-color', content: dark.value ? '#141418' : '#f4f4f6' }] }))

// Det er .content og ikke vinduet der scroller, så Vue Router kan ikke selv nulstille.
// Nye sider starter øverst; med tilbage-knappen kommer man tilbage hvor man var.
const content = ref<HTMLElement>()
const router = useRouter()
const mapView = computed(() => router.currentRoute.value.path === '/')
const requiresStickers = computed(() =>
  /^(\/$|\/liste$|\/lande$|\/sticker\/|\/person\/)/.test(router.currentRoute.value.path),
)
const saved = useViewState<Record<string, number>>('scroll-positions', () => ({}))
let stopRestore = () => {}
let back = false
let previousPath = ''
if (import.meta.client)
  window.addEventListener('popstate', () => {
    back = true
  })
router.beforeEach((_to, from) => {
  stopRestore()
  previousPath = from.path
  if (content.value) {
    saved.value = {
      ...Object.fromEntries(Object.entries(saved.value).slice(-49)),
      [from.fullPath]: content.value.scrollTop,
    }
  }
})
useNuxtApp().hook('page:finish', () => {
  if (content.value) {
    const target =
      back ||
      (['/', '/liste', '/marked', '/rangliste'].includes(router.currentRoute.value.path) &&
        router.currentRoute.value.path !== previousPath)
        ? (saved.value[router.currentRoute.value.fullPath] ?? 0)
        : 0
    stopRestore = restoreContentScroll(content.value, target)
  }
  back = false
})
</script>

<template>
  <LockScreen v-if="!unlocked" />
  <div
    v-else
    class="shell"
    :class="{ 'map-view': mapView }"
  >
    <main
      ref="content"
      class="content"
    >
      <ConnectionStatus />
      <FeatureGate>
        <div
          v-if="requiresStickers && !ready"
          class="loading"
          role="status"
        >
          <img
            src="/marker.png"
            alt=""
            :class="{ pulse: !failed }"
          />
          <p>{{ failed ? 'Kunne ikke hente stickers' : 'Henter stickers…' }}</p>
          <button
            v-if="failed"
            class="btn"
            @click="reload()"
          >
            Prøv igen
          </button>
          <NuxtLink
            to="/spil"
            class="chip"
            >Gå til spil</NuxtLink
          >
        </div>
        <NuxtPage v-else />
      </FeatureGate>
    </main>
    <BottomNav />
    <ThemeDecor />
    <ReleaseNews />
    <InstallPrompt />
    <NamePrompt />
    <PushPrompt />
    <UpdateToast />
    <BadgePopup v-if="ready" />
    <AdventGiftPopup />
  </div>
</template>

<style scoped>
.shell {
  position: relative;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  height: 100dvh;
}
/* On the map, pinch belongs to Leaflet rather than the browser viewport.
   Allow ordinary scrolling in sheets and filters; other pages keep browser zoom. */
.shell.map-view,
.shell.map-view :deep(*) {
  touch-action: pan-x pan-y;
}
.shell.map-view :deep(.leaflet-container),
.shell.map-view :deep(.leaflet-container *) {
  touch-action: none;
}
.content {
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}
.loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  height: 100%;
  color: var(--muted);
  font-weight: 600;
}
.loading img {
  width: 72px;
}
.loading p {
  margin: 0;
}
.pulse {
  animation: pulse 1s ease-in-out infinite alternate;
}
@keyframes pulse {
  to {
    transform: scale(0.88);
    opacity: 0.6;
  }
}
</style>
