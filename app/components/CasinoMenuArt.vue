<script setup lang="ts">
import { slotSymbolImage } from '../../shared/utils/slots'
defineProps<{ kind: 'jack' | 'slots' | 'roulette' }>()
</script>
<template>
  <div
    class="menu-art"
    aria-hidden="true"
  >
    <div
      v-if="kind === 'jack'"
      class="table-art"
      aria-hidden="true"
    >
      <div class="table-ring" />
      <div class="playing-card ace">
        <b>A</b
        ><svg viewBox="0 0 32 40">
          <path
            d="M16 2C11 9 2 14 2 22c0 7 8 10 13 5-1 5-3 8-6 10h14c-3-2-5-5-6-10 5 5 13 2 13-5C30 14 21 9 16 2Z"
          /></svg
        ><b class="corner">A</b>
      </div>
      <div class="playing-card king">
        <b>K</b
        ><svg
          viewBox="0 0 64 72"
          aria-hidden="true"
        >
          <path
            d="M9 22 23 35 32 13 41 35 55 22 49 55H15Z"
            fill="#d3a34e"
            stroke="#8f6429"
            stroke-width="3"
            stroke-linejoin="round"
          />
          <path
            d="M16 61H48"
            stroke="#8f6429"
            stroke-width="5"
            stroke-linecap="round"
          />
          <circle
            cx="32"
            cy="43"
            r="4"
            fill="#78538b"
          /></svg
        ><b class="corner">K</b>
      </div>
      <span class="chip chip-one" /><span class="chip chip-two" /><span class="chip chip-three" />
      <img
        class="banana"
        src="/badges/banana-baron.webp"
        alt=""
      />
    </div>
    <div
      v-else-if="kind === 'slots'"
      class="mini-reels"
      aria-hidden="true"
    >
      <img
        v-for="id in ['lemon', 'faxe-kondi', 'crowned-banana']"
        :key="id"
        :src="slotSymbolImage(id)"
        alt=""
      />
    </div>
    <div
      v-else
      class="roulette-art"
      aria-hidden="true"
    >
      <div class="roulette-wheel"><span class="roulette-ball" /></div>
    </div>
  </div>
</template>
<style scoped>
.menu-art {
  position: relative;
  width: 100%;
  height: 100%;
}
.table-art {
  position: absolute;
  width: 300px;
  height: 207px;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) scale(0.42);
  isolation: isolate;
}
.mini-reels {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 3px;
  padding: 5px;
  border: 2px solid #d5ac65;
  border-radius: 12px;
  background: #7d5d87;
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  transform: translateY(-50%) rotate(-5deg);
}
.mini-reels img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: contain;
  background: linear-gradient(#f1e5f7, #fff7db, #e2d1ec);
  border-radius: 5px;
}
.roulette-art {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
}
.roulette-wheel {
  position: relative;
  width: 88px;
  height: 88px;
  box-sizing: border-box;
  border: 5px solid #c49b54;
  border-radius: 50%;
  background:
    conic-gradient(from -5deg, #32865a 0deg 9.73deg, transparent 9.73deg),
    repeating-conic-gradient(from -5deg, #b94551 0deg 9.73deg, #26342c 9.73deg 19.46deg);
  box-shadow:
    0 6px 12px #0005,
    inset 0 0 0 2px #f2d9a366;
  transform: rotate(-12deg);
}
.roulette-wheel::before {
  content: '';
  position: absolute;
  inset: 14px;
  border: 3px solid #d8b46d;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 30%, #60734e, #18342b 75%);
}
.roulette-wheel::after {
  content: '';
  position: absolute;
  inset: 29px;
  border: 2px solid #f5d99c;
  border-radius: 50%;
  background: #d8b46d;
}
.roulette-ball {
  position: absolute;
  top: 5px;
  left: 25px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #fffbed;
}
.table-ring {
  position: absolute;
  width: 300px;
  height: 180px;
  left: 50%;
  top: 25px;
  transform: translateX(-50%);
  border: 1px solid #e2cf9a25;
  border-radius: 50%;
  box-shadow:
    0 0 0 14px #e2cf9a05,
    0 0 0 15px #e2cf9a12;
}
.playing-card {
  position: absolute;
  width: 98px;
  height: 142px;
  top: 29px;
  left: 50%;
  border: 1px solid #fff8df;
  border-radius: 12px;
  background: linear-gradient(145deg, #fffdf4, #e8dfca);
  color: #19392e;
  box-shadow: 0 10px 16px #001c2455;
}
.playing-card > b {
  position: absolute;
  left: 9px;
  top: 7px;
  font-family: Georgia, serif;
  font-size: 22px;
  line-height: 1;
}
.playing-card > .corner {
  top: auto;
  left: auto;
  bottom: 7px;
  right: 9px;
  transform: rotate(180deg);
}
.ace {
  transform: translateX(-82%) rotate(-17deg);
}
.ace svg {
  position: absolute;
  left: 28px;
  top: 43px;
  width: 40px;
  height: 51px;
  fill: currentColor;
}
.king {
  transform: translateX(-6%) rotate(13deg);
  background: linear-gradient(145deg, #fff8dd, #ead4a1);
}
.king svg {
  position: absolute;
  width: 58px;
  height: 78px;
  object-fit: contain;
  left: 19px;
  top: 31px;
}
.chip {
  position: absolute;
  width: 37px;
  height: 37px;
  border-radius: 50%;
  border: 5px dashed #f6e6bd;
  background: #b98b35;
  box-shadow:
    inset 0 0 0 2px #7b5b23,
    0 3px 0 #8b682d,
    0 6px 8px #001d2466;
}
.chip-one {
  left: calc(50% - 115px);
  top: 151px;
  transform: rotate(-13deg);
}
.chip-two {
  left: calc(50% - 89px);
  top: 160px;
  transform: rotate(11deg);
}
.chip-three {
  left: calc(50% - 91px);
  top: 151px;
  transform: rotate(31deg);
}
.banana {
  position: absolute;
  width: 57px;
  height: 57px;
  object-fit: contain;
  left: calc(50% + 56px);
  top: 141px;
  transform: rotate(14deg);
  filter: drop-shadow(0 5px 4px #001d2444);
}
</style>
