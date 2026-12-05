<script setup lang="ts">
import type { CrosswordView } from '../../../shared/types/crossword'
import type { CrosswordStealHelp } from '../../../shared/utils/crossword-steals'
import {
  CROSSWORD_LETTER_PRICES,
  type CrosswordLetterShop,
} from '../../../shared/utils/crossword-letters'
import type {
  CrosswordLifelineView,
  CrosswordLifelineRequest,
  CrosswordLifelineResult,
} from '../../../shared/utils/crossword-lifelines'
if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Livlinier · Lokal demo' })
const { data: puzzle, error } =
  await useFetch<NonNullable<CrosswordView['puzzle']>>('/api/dev/crossword-demo')
const revision = ref(0)
const help = ref<CrosswordStealHelp>({ used: 0, limit: 3, cells: [] })
const shop = ref<CrosswordLetterShop>({
  bought: 0,
  limit: 10,
  nextPrice: CROSSWORD_LETTER_PRICES[0],
  letters: {},
})
const push = ref('')
const lifelines = ref<CrosswordLifelineView>({ fifty: {}, wordChecks: [] })
async function buyLifeline(input: CrosswordLifelineRequest): Promise<CrosswordLifelineResult> {
  if (input.kind === 'fifty') {
    const saved = lifelines.value.fifty[input.cell]
    if (!saved) {
      const result = await $fetch<{ options: string[] }>('/api/dev/crossword-demo', {
        method: 'POST',
        body: input,
      })
      lifelines.value.fifty[input.cell] = result.options
    }
    return {
      kind: 'fifty',
      options: lifelines.value.fifty[input.cell],
      charged: saved ? 0 : 25,
      help: lifelines.value,
    }
  }
  const saved = lifelines.value.wordChecks.find(
    (check) => check.entry === input.entry && check.answer === input.answer,
  )
  const correct =
    saved?.correct ??
    (await $fetch<{ correct: boolean }>('/api/dev/crossword-demo', { method: 'POST', body: input }))
      .correct
  if (!saved) lifelines.value.wordChecks.push({ entry: input.entry, answer: input.answer, correct })
  return {
    kind: 'word',
    correct,
    charged: saved ? 0 : input.answer.length * 15,
    help: lifelines.value,
  }
}
function reset() {
  lifelines.value = { fifty: {}, wordChecks: [] }
  help.value = { used: 0, limit: 3, cells: [] }
  shop.value = { bought: 0, limit: 10, nextPrice: CROSSWORD_LETTER_PRICES[0], letters: {} }
  push.value = ''
  revision.value++
}
async function steal(cell: string, from: string) {
  if (from === 'Norsk') return { empty: true, cell, help: help.value }
  if (help.value.used >= 3 || help.value.cells.includes(cell))
    throw Error('Vælg et nyt felt, eller nulstil demoen.')
  help.value = { used: help.value.used + 1, limit: 3, cells: [...help.value.cells, cell] }
  push.value = `🕵️ Anna stjal et bogstav fra dig\nPå Tværs #2: Dit bogstav står nu også hos Anna. Du beholder selv bogstavet.`
  return { empty: false, cell, value: from === 'Nicole' ? 'K' : 'M', help: help.value }
}
async function buy(cell: string) {
  if (shop.value.letters[cell]) return shop.value
  const { value } = await $fetch<{ value: string }>('/api/dev/crossword-demo', {
    method: 'POST',
    body: { kind: 'letter', cell },
  })
  shop.value = {
    bought: shop.value.bought + 1,
    limit: 10,
    nextPrice: CROSSWORD_LETTER_PRICES[shop.value.bought + 1] ?? null,
    letters: { ...shop.value.letters, [cell]: value },
  }
  return shop.value
}
</script>
<template>
  <div class="theft-demo">
    <aside>
      <div>
        <b>Lokal demo · ingen rigtige køb, tyverier eller push</b>
        <p>
          50/50, ordtjek og køb af bogstaver bruger krydsordets rigtige facit uden at trække
          bananer. Vennerne er fiktive: Nicole og Emil har eksempelbogstaver, Norsk har tomme
          felter.
        </p>
      </div>
      <button
        class="chip"
        @click="reset"
      >
        Nulstil
      </button>
    </aside>
    <details v-if="push">
      <summary>Se den fiktive pushbesked</summary>
      <p class="push-example">{{ push }}</p>
    </details>
    <p v-if="error">Demoen kunne ikke indlæses.</p>
    <CrosswordBoard
      v-if="puzzle"
      :key="revision"
      :puzzle="puzzle"
      puzzle-id="2"
      :owner="'tyveri-demo-' + revision"
      title="På Tværs #2 · demo"
      :preview="true"
      local-demo
      :steal-friends="['Nicole', 'Emil', 'Norsk']"
      :steal-help="help"
      :steal-letter="steal"
      :letter-shop="shop"
      :buy-letter="buy"
      :lifelines="lifelines"
      :buy-lifeline="buyLifeline"
    />
  </div>
</template>
<style scoped>
.theft-demo {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.theft-demo :deep(.crossword-page) {
  flex: 1;
  min-height: 0;
}
aside {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 12px 16px;
  background: var(--surface-2);
  font-size: 11px;
}
aside > div {
  flex: 1;
}
aside p {
  margin: 4px 0 0;
  color: var(--muted);
  line-height: 1.5;
}
details {
  padding: 8px 16px;
  font-size: 12px;
  background: var(--surface);
}
.push-example {
  white-space: pre-line;
  line-height: 1.6;
}
</style>
