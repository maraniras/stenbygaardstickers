<script setup lang="ts">
import { crosswordCompletionTiming } from '../utils/crosswordCompletion'
import { crosswordCompletionRewards } from '../utils/crosswordRewards'
const props = defineProps<{ title: string; won: boolean; puzzleId: string; bananas?: number }>()
const emit = defineEmits<{ finished: []; close: [] }>()
const dialog = ref<HTMLDialogElement>()
const finished = ref(false)
const textFinished = ref(false)
const confettiFinished = ref(false)
const confettiCanvas = ref<HTMLCanvasElement>()
const rewards = computed(() => crosswordCompletionRewards(props.puzzleId, props.won, props.bananas))
const open = useState('crossword-completion-open', () => false)
const timing = crosswordCompletionTiming(
  window.matchMedia('(prefers-reduced-motion: reduce)').matches,
)
function finish() {
  textFinished.value = true
  finishWhenReady()
}
function finishWhenReady() {
  if (!textFinished.value || !confettiFinished.value) return
  if (finished.value) return
  finished.value = true
  emit('finished')
}
onMounted(() => {
  open.value = true
  dialog.value?.showModal()
  void shootConfetti('normal', true, confettiCanvas.value)
    .catch(() => {})
    .finally(() => {
      confettiFinished.value = true
      finishWhenReady()
    })
})
onBeforeUnmount(() => {
  open.value = false
  dialog.value?.close()
})
</script>
<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      class="completion-dialog"
      :aria-label="(won ? 'Du vandt! ' : 'Du løste ') + title"
      @cancel.prevent
      @click="finished && emit('close')"
    >
      <div class="completion-overlay">
        <canvas
          ref="confettiCanvas"
          class="completion-confetti"
          aria-hidden="true"
        />
        <header
          class="completion-headline"
          :style="{ animationDuration: `${timing.text}ms` }"
          @animationend.self="finish"
        >
          <p>{{ won ? 'Du vandt!' : 'Du løste' }}</p>
          <h1>{{ title }}</h1>
          <div class="completion-banana-prize">
            <img
              src="/badges/banana-baron.webp"
              alt=""
            /><strong>{{ rewards.bananas.toLocaleString('da-DK') }}</strong
            ><span>bananer</span>
          </div>
          <div
            v-if="rewards.items.length"
            class="completion-prizes"
            aria-label="Dine vinderpræmier"
          >
            <div
              v-for="item in rewards.items"
              :key="item.kind"
              class="completion-prize"
              :class="item.kind"
            >
              <img
                :src="item.image"
                :alt="item.name"
              /><span>{{ item.label }}</span>
            </div>
          </div>
        </header>
        <button
          type="button"
          class="close-completion"
          :disabled="!finished"
        >
          Luk
        </button>
      </div>
    </dialog>
  </Teleport>
</template>
<style scoped>
.completion-dialog {
  position: fixed;
  inset: 0;
  width: 100%;
  max-width: none;
  height: 100dvh;
  max-height: none;
  padding: 0;
  margin: 0;
  border: 0;
  background: transparent;
  color: var(--text);
  overflow: hidden;
}
.completion-dialog::backdrop {
  background: light-dark(#ffffff8c, #00000066);
}
.completion-overlay {
  position: relative;
  height: 100%;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  gap: 20px;
  justify-items: center;
  padding: calc(28px + var(--safe-t)) 20px calc(28px + var(--safe-b));
}
.completion-headline {
  position: relative;
  z-index: 2;
  max-height: 100%;
  overflow: auto;
  padding: 8px;
  align-self: center;
  max-width: 620px;
  text-align: center;
  animation: victory-title 0.8s cubic-bezier(0.16, 1, 0.3, 1) both;
  text-shadow:
    0 2px 20px var(--bg),
    0 0 50px var(--bg);
}
.completion-headline p {
  margin: 0 0 12px;
  font-size: clamp(30px, 8vw, 52px);
  line-height: 1.15;
  font-weight: 800;
  color: light-dark(#164a28, #d4f7df);
}
.completion-headline h1 {
  margin: 0;
  font-size: clamp(24px, 6vw, 38px);
  line-height: 1.25;
  color: var(--text);
  overflow-wrap: anywhere;
}
.close-completion {
  position: relative;
  z-index: 2;
  min-width: 150px;
  min-height: 48px;
  padding: 12px 32px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  background: var(--surface);
  color: var(--text);
  box-shadow: var(--shadow-sm);
  font: inherit;
  font-weight: 700;
}
.completion-confetti {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 1;
}
.completion-banana-prize {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 20px;
  font-size: 15px;
}
.completion-banana-prize img {
  width: 30px;
  height: 30px;
  object-fit: contain;
}
.completion-banana-prize strong {
  font-size: 28px;
  font-variant-numeric: tabular-nums;
}
.completion-prizes {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin-top: 18px;
}
.completion-prize {
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 7px;
  width: 112px;
  padding: 10px 6px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  text-shadow: none;
  font-size: 11px;
  font-weight: 700;
}
.completion-prize img {
  width: 64px;
  height: 64px;
  object-fit: contain;
}
.completion-prize.banner img {
  width: 96px;
  height: 64px;
}
.close-completion:disabled {
  visibility: hidden;
}
.close-completion:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
@keyframes victory-title {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@media (prefers-reduced-motion: reduce) {
  @keyframes victory-title {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
}
</style>
