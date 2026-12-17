<script setup lang="ts">
import type { SplitBowl } from '../../shared/types/banansplit'
defineProps<{ bowl: SplitBowl; index: number; disabled: boolean }>()
defineEmits<{ more: []; cashout: [] }>()
</script>
<template>
  <section
    class="split-bowl"
    :class="bowl.status"
    :style="{ '--bowl-tint': ['#ef9bb7', '#edc572', '#8dc9b9'][index] }"
    :aria-label="`Skål ${index + 1}`"
  >
    <span class="bowl-label">Skål {{ index + 1 }}</span>
    <div
      class="dessert"
      aria-hidden="true"
    >
      <div class="dessert-halo" />
      <BananasplitArt
        :level="bowl.level"
        :variant="index"
        :lost="bowl.status === 'lost'"
        hide-status-mark
      />
      <span
        v-if="bowl.status !== 'active'"
        class="status-seal"
        :class="bowl.status"
        >{{ bowl.status === 'cashed' ? '✓' : '×' }}</span
      >
    </div>
    <div
      class="topping-progress"
      aria-hidden="true"
    >
      <i
        v-for="step in 5"
        :key="step"
        :class="{ filled: step <= bowl.level }"
      />
    </div>
    <strong class="bowl-value">{{ bowl.value.toLocaleString('da-DK') }} 🍌</strong>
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
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(
      ellipse at 50% 30%,
      color-mix(in srgb, var(--bowl-tint) 11%, transparent),
      transparent 68%
    ),
    var(--surface);
  border: 1px solid var(--hairline);
  border-radius: 20px;
  box-shadow:
    inset 0 1px 0 #ffffff09,
    0 8px 22px #0000000a;
}
.bowl-label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: var(--muted);
  font-weight: 700;
}
.dessert {
  width: calc(100% + 10px);
  height: clamp(80px, 16svh, 140px);
  position: relative;
  display: grid;
  place-items: center;
  isolation: isolate;
}
.dessert-halo {
  position: absolute;
  width: 84%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--bowl-tint) 20%, transparent),
    transparent 70%
  );
  z-index: -1;
}
.dessert :deep(.split-art) {
  position: absolute;
  inset: 0;
  min-width: 0;
  min-height: 0;
}
.status-seal {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #368865;
  color: white;
  border: 2px solid var(--surface);
  font-size: 13px;
  font-weight: 800;
}
.status-seal.lost {
  background: #442a38;
  border-color: #ee879c;
  color: #ffa9b9;
}
.topping-progress {
  display: flex;
  gap: 4px;
  padding: 0 0 10px;
}
.topping-progress i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--muted) 24%, transparent);
}
.topping-progress .filled {
  background: var(--bowl-tint);
  box-shadow: 0 0 7px color-mix(in srgb, var(--bowl-tint) 35%, transparent);
}
.bowl-value {
  margin-top: 12px;
  margin-bottom: 6px;
  font-size: clamp(16px, 4.7vw, 22px);
  white-space: nowrap;
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
}

button {
  width: 100%;
  min-height: 44px;
  padding: 6px 2px;
  border-radius: 11px;
  font-size: 11px;
  font-weight: 700;
}
.more {
  border: 0;
  background: var(--accent);
  color: var(--on-accent);
  box-shadow: inset 0 1px 0 #ffffff20;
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
.lost .bowl-value {
  color: light-dark(#a53746, #ff9daa);
}
.cashed .bowl-value {
  color: light-dark(#257348, #7ad9a0);
}
.cashed {
  border-color: color-mix(in srgb, #53ac7a 45%, var(--hairline));
}
</style>
