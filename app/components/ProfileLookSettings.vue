<script setup lang="ts">
import { profileFrame } from '../../shared/utils/profile-frames'
import { profileBanner } from '../../shared/utils/profile-banners'
const { name } = useUser()
const frames = useProfileFrames(),
  banners = useProfileBanners()
const frame = ref<string | null>(null),
  banner = ref<string | null>(null),
  success = ref('')
const saving = ref(false)
const loading = computed(() => frames.loading.value || banners.loading.value)
const error = computed(() => frames.error.value || banners.error.value)
watch(
  () => frames.inventory.value.equipped,
  (id) => {
    frame.value = id
  },
  { immediate: true },
)
watch(
  () => banners.inventory.value.equipped,
  (id) => {
    banner.value = id
  },
  { immediate: true },
)
const changed = computed(
  () =>
    frame.value !== frames.inventory.value.equipped ||
    banner.value !== banners.inventory.value.equipped,
)
const ownedFrames = computed(() =>
  frames.inventory.value.owned.flatMap((id) => {
    const f = profileFrame(id)
    return f ? [f] : []
  }),
)
const ownedBanners = computed(() =>
  banners.inventory.value.owned.flatMap((id) => {
    const b = profileBanner(id)
    return b ? [b] : []
  }),
)
watch([frame, banner], () => {
  success.value = ''
})
async function save() {
  if (saving.value || loading.value || !changed.value) return
  saving.value = true
  try {
    await Promise.all([
      frame.value !== frames.inventory.value.equipped
        ? frames.equip(frame.value)
        : Promise.resolve(),
      banner.value !== banners.inventory.value.equipped
        ? banners.equip(banner.value)
        : Promise.resolve(),
    ])
    if (!error.value) success.value = 'Dit nye look er gemt.'
  } finally {
    saving.value = false
  }
}
function undo() {
  frame.value = frames.inventory.value.equipped
  banner.value = banners.inventory.value.equipped
}
function retry() {
  void Promise.all([frames.load(), banners.load()])
}
</script>
<template>
  <section class="look-settings">
    <h2>Dit profil-look</h2>
    <p>Prøv ramme og banner sammen, før du gemmer.</p>
    <LoadingCards
      v-if="loading"
      :count="1"
      label="Henter dit profil-look…"
    />
    <template v-else>
      <ProfileLookPreview
        :name="name"
        :frame="frame"
        :banner="banner"
      />
      <fieldset :disabled="saving">
        <legend>Profilramme</legend>
        <div class="choices">
          <button
            :aria-pressed="frame === null"
            @click="frame = null"
          >
            <ProfileFramePreview :name="name" /><span>Ingen ramme</span>
          </button>
          <button
            v-for="item in ownedFrames"
            :key="item.id"
            :aria-pressed="frame === item.id"
            @click="frame = item.id"
          >
            <ProfileFramePreview
              :name="name"
              :frame="item"
            /><span>{{ item.name }}</span>
          </button>
        </div>
      </fieldset>
      <fieldset :disabled="saving">
        <legend>Profilbanner</legend>
        <div class="choices banners">
          <button
            :aria-pressed="banner === null"
            @click="banner = null"
          >
            <span class="no-banner">Intet banner</span>
          </button>
          <button
            v-for="item in ownedBanners"
            :key="item.id"
            :aria-pressed="banner === item.id"
            @click="banner = item.id"
          >
            <ProfileBannerPreview
              :banner="item"
              :name="name"
            /><span>{{ item.name }}</span>
          </button>
        </div>
      </fieldset>
      <div class="actions">
        <button
          class="btn"
          :disabled="saving || !changed"
          @click="save"
        >
          {{ saving ? 'Gemmer…' : 'Gem look' }}</button
        ><button
          v-if="changed"
          class="chip"
          :disabled="saving"
          @click="undo"
        >
          Fortryd
        </button>
      </div>
      <p
        v-if="success"
        class="success"
        role="status"
      >
        {{ success }}
      </p>
      <p v-if="!ownedFrames.length && !ownedBanners.length">
        Her kan du vælge de rammer og bannere, du køber eller vinder.
      </p>
      <NuxtLink to="/shop">Find rammer og bannere i shoppen →</NuxtLink>
    </template>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
      <button
        class="chip"
        @click="retry"
      >
        Prøv igen
      </button>
    </p>
  </section>
</template>
<style scoped>
.look-settings {
  padding: 18px;
  border-radius: var(--radius);
  background: var(--surface);
}
h2 {
  font-size: 18px;
}
p {
  font-size: 13px;
  color: var(--muted);
  line-height: 1.6;
}
fieldset {
  margin: 20px 0;
  padding: 0;
  border: 0;
  min-width: 0;
}
legend {
  font-size: 14px;
  font-weight: 700;
  margin-bottom: 12px;
}
.choices {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(95px, 1fr));
  gap: 10px;
}
.banners {
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
}
.choices button {
  min-width: 0;
  min-height: 44px;
  padding: 10px;
  border: 2px solid transparent;
  border-radius: 14px;
  color: var(--text);
  background: var(--surface-2);
  cursor: pointer;
}
.choices [aria-pressed='true'] {
  border-color: var(--accent);
}
.choices span {
  display: block;
  font-size: 12px;
  margin-top: 6px;
}
.no-banner {
  padding-block: 22px;
}
.actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.success {
  color: #6cdb9d;
}
a {
  color: var(--text);
  font-size: 13px;
}
</style>
