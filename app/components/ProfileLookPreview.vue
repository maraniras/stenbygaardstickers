<script setup lang="ts">
import { profileFrame } from '../../shared/utils/profile-frames'
import { profileBanner } from '../../shared/utils/profile-banners'
const props = defineProps<{ name?: string | null; frame?: string | null; banner?: string | null }>()
const background = computed(() => profileBanner(props.banner ?? ''))
</script>
<template>
  <div
    class="look-preview"
    role="img"
    :aria-label="`Profilpreview for ${name || 'dig'}`"
  >
    <ProfileBanner
      v-if="background"
      :src="background.image"
    />
    <div class="identity">
      <ProfileFramePreview
        class="portrait"
        :name="name"
        :frame="profileFrame(frame ?? '')"
      /><strong>{{ name || 'Dit navn' }}</strong>
    </div>
  </div>
</template>
<style scoped>
.look-preview {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  min-height: 180px;
  border-radius: 20px;
  background: var(--surface-2);
}
.identity {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 180px;
  padding: 18px;
}
.look-preview:has(.profile-banner) strong {
  color: white;
  text-shadow: 0 1px 5px #000;
}
.portrait {
  width: clamp(90px, 30vw, 150px);
  flex-shrink: 0;
}
strong {
  overflow-wrap: anywhere;
  font-size: 22px;
}
</style>
