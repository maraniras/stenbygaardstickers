<script setup lang="ts">
import type { CrosswordView } from '../../../shared/types/crossword'
import type { CrosswordStealHelp } from '../../../shared/utils/crossword-steals'
import type { CrosswordLetterShop } from '../../../shared/utils/crossword-letters'
if (!import.meta.dev) throw createError({ statusCode: 404 })
useHead({ title: 'Stjæl fra en ven · Lokal demo' })
const { data: puzzle, error } =
  await useFetch<NonNullable<CrosswordView['puzzle']>>('/api/dev/crossword-demo')
const revision = ref(0)
const help = ref<CrosswordStealHelp>({ used: 0, limit: 3, cells: [] })
const shop = ref<CrosswordLetterShop>({ bought: 0, limit: 10, nextPrice: 50, letters: {} })
const push = ref('')
function reset() {
  help.value = { used: 0, limit: 3, cells: [] }
  shop.value = { bought: 0, limit: 10, nextPrice: 50, letters: {} }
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
  shop.value = {
    bought: shop.value.bought + 1,
    limit: 10,
    nextPrice: shop.value.bought + 1 >= 10 ? null : (shop.value.bought + 2) * 50,
    letters: { ...shop.value.letters, [cell]: 'A' },
  }
  return shop.value
}
</script>
<template>
  <div class="theft-demo">
    <aside>
      <div>
        <b>Lokal demo · ingen rigtige tyverier eller push</b>
        <p>
          Vælg et felt og prøv Nicole eller Emil. Norsk har tomme felter. Køb bruger også kun
          eksempelbogstaver.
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
      owner="tyveri-demo"
      title="På Tværs #2 · demo"
      :preview="true"
      local-demo
      :steal-friends="['Nicole', 'Emil', 'Norsk']"
      :steal-help="help"
      :steal-letter="steal"
      :letter-shop="shop"
      :buy-letter="buy"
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
