<script setup lang="ts">
import type { ShopItem } from '../../shared/types/shop'
import { profileFrame } from '../../shared/utils/profile-frames'
import { profileBanner } from '../../shared/utils/profile-banners'
defineProps<{ item: ShopItem; name?: string | null }>()
</script>
<template>
  <ProfileFramePreview
    v-if="item.category === 'frames'"
    :frame="profileFrame(item.id)"
    :name="name"
  /><ProfileBannerPreview
    v-else
    :banner="profileBanner(item.id)!"
    :name="name"
  />
</template>
