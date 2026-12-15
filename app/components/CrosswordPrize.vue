<script setup lang="ts">
import { CROSSWORD_PHYSICAL_PRIZE } from '../../shared/utils/crossword'
import {
  SECOND_FRAME,
  CHRISTMAS_FRAME,
  THIRD_FRAME,
  FOURTH_FRAME,
} from '../../shared/utils/profile-frames'
defineProps<{ puzzleId?: string }>()
</script>
<template>
  <div class="crossword-prize">
    <img
      :src="
        puzzleId === '4'
          ? FOURTH_FRAME.image
          : puzzleId === 'christmas'
            ? CHRISTMAS_FRAME.image
            : puzzleId === '3'
              ? THIRD_FRAME.image
              : puzzleId === '2'
                ? SECOND_FRAME.image
                : puzzleId === 'marvel'
                  ? '/badges/custom/crossword-marvel-winner.webp'
                  : CROSSWORD_PHYSICAL_PRIZE.image
      "
      :alt="
        puzzleId === '4'
          ? FOURTH_FRAME.name
          : puzzleId === 'christmas'
            ? CHRISTMAS_FRAME.name
            : puzzleId === '3'
              ? THIRD_FRAME.name
              : puzzleId === '2'
                ? SECOND_FRAME.name
                : puzzleId === 'marvel'
                  ? 'Marvel-vinderbadge'
                  : 'RTA-kop'
      "
    /><span>{{
      puzzleId === 'christmas'
        ? '500 bananer + juleprofilramme og banner · Øvrige løsninger: 50 bananer'
        : puzzleId === '3'
          ? 'En pose Haribo Vampyrer + 1.000 bananer + profilramme og banner · Øvrige løsninger: 50 bananer'
          : puzzleId === '2' || puzzleId === '4'
            ? '1.000 bananer + profilramme og banner · Øvrige løsninger: 50 bananer'
            : puzzleId === 'marvel'
              ? '500 bananer + vinderbadge + profilramme og banner · Øvrige løsninger: 50 bananer'
              : 'RTA-kop + 1.000 bananer + vinderbadge + profilramme og banner'
    }}</span>
  </div>
</template>
<style scoped>
.crossword-prize {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.4;
}
img {
  width: 44px;
  height: 44px;
  flex: none;
  object-fit: contain;
}
</style>
