<script setup lang="ts">
import { NuxtLink } from '#components'
const props = defineProps<{
  title: string
  to?: string
  kind: string
  action: string
  meta?: string
  completed?: boolean
  comingSoon?: boolean
}>()
const titleParts = computed(() => props.title.match(/^(Banana|Banan)(.*)$/i))
</script>
<template>
  <component
    :is="to ? NuxtLink : 'article'"
    :to="to"
    class="compact-game"
    :class="[kind, { completed, unavailable: !to }]"
  >
    <span
      v-if="comingSoon"
      class="coming-ribbon"
      >Kommer snart</span
    >
    <div class="copy">
      <div
        v-if="$slots.status"
        class="status"
      >
        <slot name="status" />
      </div>
      <h2>
        <template v-if="titleParts"
          ><span class="banana-name">{{ titleParts[1] }}</span
          >{{ titleParts[2] }}</template
        ><template v-else>{{ title }}</template>
      </h2>
      <p
        v-if="$slots.default"
        class="description"
      >
        <slot />
      </p>
      <div class="footer">
        <span
          v-if="meta"
          class="meta"
          >{{ meta }}</span
        ><strong
          >{{ action }}
          <span
            v-if="to"
            aria-hidden="true"
            >→</span
          ></strong
        >
      </div>
    </div>
    <div
      class="art"
      aria-hidden="true"
    >
      <slot name="art" />
    </div>
    <div
      v-if="$slots.extra"
      class="game-extra"
    >
      <slot name="extra" />
    </div>
  </component>
</template>
<style scoped>
.compact-game {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(82px, 24vw, 110px);
  align-items: center;
  gap: 12px;
  min-height: 144px;
  padding: 16px;
  box-sizing: border-box;
  margin-bottom: 12px;
  border: 1px solid var(--hairline);
  border-radius: 22px;
  background: var(--surface);
  color: var(--text);
  text-decoration: none;
  overflow: hidden;
  box-shadow: var(--shadow-sm);
  transition:
    border-color 0.15s,
    transform 0.15s;
}
.coming-ribbon {
  position: absolute;
  z-index: 3;
  right: -34px;
  top: 21px;
  width: 156px;
  padding: 6px 0;
  transform: rotate(35deg);
  text-align: center;
  background: #e8c278;
  color: #382919;
  font-size: 10px;
  font-weight: 850;
  box-shadow: 0 2px 6px #00000028;
  pointer-events: none;
}
.game-extra {
  grid-column: 1 / -1;
}
.copy {
  min-width: 0;
  position: relative;
  z-index: 1;
}
.status {
  min-height: 23px;
  display: flex;
  align-items: center;
  margin-bottom: 5px;
}
h2 {
  font-size: clamp(18px, 4.7vw, 23px);
  line-height: 1.15;
  letter-spacing: -0.035em;
  margin: 0;
  overflow-wrap: anywhere;
}
.banana-name {
  color: var(--game-name-accent, light-dark(#89551b, #f5cb70));
}
.description {
  margin: 7px 0 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.45;
}
.footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 12px;
  row-gap: 7px;
  margin-top: 12px;
}
.meta {
  color: var(--muted);
  font-size: 10px;
}
.footer strong {
  font-size: 12px;
  font-weight: 800;
  white-space: nowrap;
}
.art {
  width: 100%;
  min-width: 0;
  height: 110px;
  position: relative;
  border-radius: 18px;
  overflow: hidden;
}
.completed {
  border-style: dashed;
}
.completed .art {
  opacity: 0.65;
}
.jack,
.slots,
.roulette {
  --game-name-accent: #f5cb70;
  color: #fff8e8;
  border-color: #cda75f55;
  --muted: #e2d7bd;
}
.jack {
  background: radial-gradient(ellipse at 100% 50%, #29594c, #102720 85%);
}
.slots {
  background: radial-gradient(ellipse at 100% 50%, #594267, #231a30 85%);
}
.roulette {
  background: radial-gradient(ellipse at 100% 50%, #555245, #252d29 85%);
}
.wheel {
  background: light-dark(#f7f2fd, #282032);
}
.wordle {
  background: linear-gradient(
    110deg,
    var(--surface) 50%,
    color-mix(in srgb, #387b57 12%, var(--surface))
  );
}
.compact-game:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 3px;
}
.compact-game[href]:active {
  transform: scale(0.99);
}
@media (prefers-reduced-motion: reduce) {
  .compact-game {
    transition: none;
  }
}
@media (max-width: 350px) {
  .compact-game {
    padding: 13px;
    gap: 9px;
  }
  .art {
    height: 96px;
  }
}
</style>
