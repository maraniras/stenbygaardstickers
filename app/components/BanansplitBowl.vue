<script setup lang="ts">
import type { SplitBowl } from '../../shared/types/banansplit'
defineProps<{ bowl: SplitBowl; index: number; disabled: boolean }>()
defineEmits<{ more: []; cashout: [] }>()
</script>
<template>
  <section
    class="split-bowl"
    :class="bowl.status"
    :aria-label="`Skål ${index + 1}`"
  >
    <span class="bowl-label">Skål {{ index + 1 }}</span>
    <div
      class="dessert"
      aria-hidden="true"
    >
      <span
        v-for="scoop in Math.min(5, 2 + bowl.level)"
        :key="scoop"
        class="scoop"
      />
      <span class="banana" /><span
        class="cherry"
        :style="{ bottom: `${80 + Math.min(bowl.level, 3) * 17}px` }"
        >{{ bowl.status === 'lost' ? '×' : '●' }}</span
      >
      <span class="glass" /><span class="foot" /><span class="plate" />
    </div>
    <strong class="bowl-value">{{ bowl.value.toLocaleString('da-DK') }} 🍌</strong>
    <span class="bowl-state">{{
      bowl.status === 'lost'
        ? 'Rådden topping'
        : bowl.status === 'cashed'
          ? 'Gevinst sikret'
          : bowl.level
            ? `${bowl.level}/5 gode toppings`
            : 'Første topping venter'
    }}</span>
    <template v-if="bowl.status === 'active'">
      <button
        class="more"
        :disabled="disabled"
        :aria-label="`Én kugle mere i skål ${index + 1}`"
        @click="$emit('more')"
      >
        Én kugle mere
      </button>
      <button
        class="cashout"
        :disabled="disabled || !bowl.level"
        :aria-label="`Spis gevinsten fra skål ${index + 1}: ${bowl.value} bananer`"
        @click="$emit('cashout')"
      >
        Spis {{ bowl.value.toLocaleString('da-DK') }} 🍌
      </button>
    </template>
    <span
      v-else
      class="settled"
      >{{ bowl.status === 'lost' ? 'Skålen er tabt' : 'Spist og betalt' }}</span
    >
  </section>
</template>
<style scoped>
.split-bowl {
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 6px 7px;
  background: var(--surface);
  border: 1px solid var(--hairline);
  border-radius: 17px;
}
.bowl-label {
  font-size: 11px;
  color: var(--muted);
}
.dessert {
  width: 100%;
  height: 145px;
  position: relative;
  display: grid;
  place-items: end center;
  isolation: isolate;
}
.plate {
  position: absolute;
  bottom: 13px;
  width: 85%;
  height: 14px;
  background: var(--surface-2);
  border-radius: 50%;
}
.glass {
  position: absolute;
  bottom: 23px;
  width: 80%;
  height: 40px;
  border-radius: 8px 8px 50px 50px;
  background: linear-gradient(
    110deg,
    color-mix(in srgb, var(--text) 12%, var(--surface)),
    color-mix(in srgb, var(--text) 28%, var(--surface))
  );
  box-shadow: inset 4px 0 0 #ffffff28;
  z-index: 5;
}
.glass::before {
  content: '';
  position: absolute;
  left: 8%;
  top: 6px;
  width: 84%;
  height: 7px;
  border-radius: 50%;
  background: var(--surface);
  opacity: 0.5;
}
.foot {
  position: absolute;
  bottom: 20px;
  width: 6px;
  height: 9px;
  background: var(--surface-2);
  z-index: 6;
}
.scoop {
  position: absolute;
  width: 40px;
  height: 38px;
  border-radius: 48% 52% 43% 48%;
  background: #f6e5bb;
  bottom: 53px;
  z-index: 3;
  box-shadow: inset -5px -5px 0 #0000000c;
  animation: scoop-arrive 0.3s ease both;
}
.scoop:nth-child(2) {
  background: #e795a8;
  margin-left: -35px;
  bottom: 48px;
}
.scoop:nth-child(3) {
  background: #8cbe9c;
  margin-right: -35px;
  bottom: 48px;
}
.scoop:nth-child(4) {
  bottom: 76px;
  z-index: 2;
}
.scoop:nth-child(5) {
  background: #e795a8;
  bottom: 99px;
  z-index: 1;
}
.banana {
  position: absolute;
  bottom: 44px;
  width: 66%;
  height: 55px;
  border-bottom: 11px solid #f7d15c;
  border-radius: 0 0 80% 80%;
  transform: rotate(-30deg);
  left: 3%;
  z-index: 4;
}
.cherry {
  position: absolute;
  z-index: 7;
  color: #d84c65;
  font-size: 21px;
  line-height: 1;
}
.bowl-value {
  font-size: clamp(16px, 4.7vw, 22px);
  white-space: nowrap;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
}
.bowl-state {
  min-height: 32px;
  text-align: center;
  display: grid;
  place-items: center;
  font-size: 10px;
  color: var(--muted);
}
button {
  width: 100%;
  min-height: 44px;
  padding: 6px 2px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 700;
}
.more {
  border: 0;
  background: var(--accent);
  color: var(--on-accent);
}
.cashout {
  border: 1px solid var(--hairline);
  background: transparent;
  color: var(--text);
  margin-top: 5px;
}
button:disabled {
  opacity: 0.45;
  cursor: default;
}
.settled {
  height: 93px;
  display: grid;
  place-items: center;
  text-align: center;
  color: var(--muted);
  font-size: 11px;
}
.lost .dessert {
  filter: grayscale(0.85);
  opacity: 0.4;
}
.lost .bowl-value {
  color: light-dark(#a53746, #ff9daa);
}
.cashed .bowl-value {
  color: light-dark(#257348, #7ad9a0);
}
@keyframes scoop-arrive {
  from {
    opacity: 0;
    scale: 0.7;
    translate: 0 -12px;
  }
  to {
    opacity: 1;
    scale: 1;
    translate: 0 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .scoop {
    animation: none;
  }
}
</style>
