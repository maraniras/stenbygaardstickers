<script setup lang="ts">
import type { CrosswordHelp, CrosswordView } from '../../shared/types/crossword'
import { DANISH_KEY_ROWS } from '../../shared/utils/danish-keyboard'
import type { CrosswordStealHelp, CrosswordStealResult } from '../../shared/utils/crossword-steals'
import {
  CROSSWORD_LETTER_PRICES,
  type CrosswordLetterShop,
} from '../../shared/utils/crossword-letters'
const props = defineProps<{
  puzzle: NonNullable<CrosswordView['puzzle']>
  puzzleId: string
  owner: string
  preview: boolean
  localDemo?: boolean
  stealFriends?: string[]
  checkAnswers?: (answers: Record<string, string>) => Promise<{ correct: boolean }>
  readOnly?: boolean
  solution?: Record<string, string>
  correctLetters?: Record<string, string>
  readOnlyLabel?: string
  title?: string
  backTo?: string
  helpAt?: string | null
  helpAvailable?: boolean
  completed?: boolean
  checkHelp?: (answers: Record<string, string>) => Promise<CrosswordHelp>
  letterShop?: CrosswordLetterShop
  buyLetter?: (cell: string, price: number) => Promise<CrosswordLetterShop>
  stealHelp?: CrosswordStealHelp
  stealLetter?: (cell: string, from: string, request: string) => Promise<CrosswordStealResult>
}>()
const entries = props.puzzle.entries
const columns = props.puzzle.columns
const rows = props.puzzle.rows
const imageEntries = entries.flatMap((entry, index) =>
  entry.image ? [{ index, ...entry.image }] : [],
)
const imageOpen = ref<number | null>(null)
const openedImage = computed(() => (imageOpen.value === null ? null : entries[imageOpen.value]))
function openImageClue(index: number) {
  chooseWord(index)
  imageOpen.value = index
}
function imageArrowStyle(index: number) {
  const entry = entries[index]!
  const image = entry.image
  if (!image || image.width === 1) return
  if (image.arrowRow !== undefined && image.arrowCol !== undefined)
    return {
      width: `${100 / image.width}%`,
      height: `${100 / image.height}%`,
      left: `${((image.arrowCol - image.col) / image.width) * 100}%`,
      top: `${((image.arrowRow - image.row) / image.height) * 100}%`,
      bottom: 'auto',
      right: 'auto',
    }
  const size = { width: `${100 / image.width}%`, height: `${100 / image.height}%` }
  return entry.down
    ? { ...size, left: `${((entry.col - image.col) / image.width) * 100}%` }
    : { ...size, top: `${((entry.row - image.row) / image.height) * 100}%` }
}
const key = (row: number, col: number) => `${row}:${col}`
const wordCells = entries.map((entry) =>
  Array.from({ length: entry.length }, (_, index) => ({
    key: key(entry.row + (entry.down ? index : 0), entry.col + (entry.down ? 0 : index)),
  })),
)
const answerCells = Object.fromEntries(wordCells.flat().map((cell) => [cell.key, true]))
const clueCells = new Map<string, number[]>()
entries.forEach((entry, index) => {
  if (entry.image) return
  const cell = key(
    entry.clueRow ?? entry.row - (entry.down ? 1 : 0),
    entry.clueCol ?? entry.col - (entry.down ? 0 : 1),
  )
  clueCells.set(cell, [...(clueCells.get(cell) || []), index])
})
const decorations = props.puzzle.decorations || []
const cells = Array.from({ length: columns * rows }, (_, index) => {
  const row = Math.floor(index / columns)
  const col = index % columns
  return {
    key: key(row, col),
    row,
    col,
    clue: clueCells.get(key(row, col))?.[0],
    clues: clueCells.get(key(row, col)) || [],
  }
}).filter(
  (cell) =>
    !decorations.some(
      (image) =>
        cell.row >= image.row &&
        cell.row < image.row + image.height &&
        cell.col >= image.col &&
        cell.col < image.col + image.width,
    ) &&
    !imageEntries.some(
      (image) =>
        cell.row >= image.row &&
        cell.row < image.row + image.height &&
        cell.col >= image.col &&
        cell.col < image.col + image.width,
    ),
)
const letters = ref<Record<string, string>>({})
const selected = ref(0)
const cursor = ref(wordCells[0]![0]!.key)
const lifelinePreview = computed(() => {
  const [row = 0, col = 0] = cursor.value.split(':').map(Number)
  const top = Math.max(0, Math.min(row - 2, rows - 5))
  const left = Math.max(0, Math.min(col - 2, columns - 5))
  return {
    top,
    left,
    cells: cells.filter(
      (cell) =>
        (cell.clue !== undefined || cell.key in answerCells) &&
        cell.row >= top &&
        cell.row < top + 5 &&
        cell.col >= left &&
        cell.col < left + 5,
    ),
    images: [...imageEntries, ...decorations].filter(
      (image) =>
        image.row < top + 5 &&
        image.row + image.height > top &&
        image.col < left + 5 &&
        image.col + image.width > left,
    ),
  }
})
const board = ref<HTMLElement>()
const boardViewport = ref<HTMLElement>()
const zoom = ref(1)
const MAX_ZOOM = 5
const zoomed = computed(() => zoom.value > 1)
const zoomLabel = computed(() => `${Number(zoom.value.toFixed(1))}×`)
const showInfo = ref(false)
let pinch: { distance: number; zoom: number; x: number; y: number } | undefined
let zoomRevision = 0
const dragging = ref(false)
let pan: { id: number; x: number; y: number; left: number; top: number } | undefined
let suppressClick = false
function startPan(event: PointerEvent) {
  suppressClick = false
  if (!zoomed.value || event.pointerType !== 'mouse' || event.button !== 0) return
  const viewport = boardViewport.value
  if (!viewport) return
  pan = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    left: viewport.scrollLeft,
    top: viewport.scrollTop,
  }
}
function movePan(event: PointerEvent) {
  const viewport = boardViewport.value
  if (!pan || pan.id !== event.pointerId || !viewport) return
  const dx = event.clientX - pan.x
  const dy = event.clientY - pan.y
  if (!dragging.value && Math.hypot(dx, dy) < 5) return
  if (!dragging.value) viewport.setPointerCapture(event.pointerId)
  dragging.value = true
  suppressClick = true
  event.preventDefault()
  viewport.scrollLeft = pan.left - dx
  viewport.scrollTop = pan.top - dy
}
function endPan(event: PointerEvent) {
  if (!pan || pan.id !== event.pointerId) return
  pan = undefined
  dragging.value = false
  const viewport = boardViewport.value
  if (viewport?.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId)
  if (event.type === 'pointercancel') suppressClick = false
}
function onBoardClick(event: MouseEvent) {
  if (!suppressClick) return
  event.preventDefault()
  event.stopPropagation()
  suppressClick = false
}
function touchPair(event: TouchEvent) {
  const a = event.touches[0]
  const b = event.touches[1]
  if (!a || !b) return
  return {
    distance: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY),
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
  }
}
function startPinch(event: TouchEvent) {
  const pair = touchPair(event)
  const rect = board.value?.getBoundingClientRect()
  if (!pair || !rect || !pair.distance || !rect.width || !rect.height) return
  if (event.cancelable) event.preventDefault()
  pan = undefined
  dragging.value = false
  suppressClick = true
  pinch = {
    distance: pair.distance,
    zoom: zoom.value,
    x: (pair.x - rect.left) / rect.width,
    y: (pair.y - rect.top) / rect.height,
  }
}
async function movePinch(event: TouchEvent) {
  const pair = touchPair(event)
  const gesture = pinch
  if (!pair || !gesture) return
  if (event.cancelable) event.preventDefault()
  suppressClick = true
  const revision = ++zoomRevision
  zoom.value = Math.max(1, Math.min(MAX_ZOOM, (gesture.zoom * pair.distance) / gesture.distance))
  await nextTick()
  const viewport = boardViewport.value
  const rect = board.value?.getBoundingClientRect()
  if (revision !== zoomRevision || !viewport || !rect) return
  viewport.scrollTo({
    left: viewport.scrollLeft + rect.left + gesture.x * rect.width - pair.x,
    top: viewport.scrollTop + rect.top + gesture.y * rect.height - pair.y,
  })
}
function endPinch(event: TouchEvent) {
  if (event.touches.length < 2) pinch = undefined
}
async function setZoom(value: number) {
  pinch = undefined
  zoomRevision++
  zoom.value = Math.max(1, Math.min(MAX_ZOOM, Math.round(value)))
  await nextTick()
  const viewport = boardViewport.value
  const active = board.value?.querySelector<HTMLElement>('.letter-cell[aria-pressed="true"]')
  if (!viewport) return
  if (zoom.value === 1 || !active) {
    viewport.scrollTo({ left: 0, top: 0 })
    return
  }
  const cell = active.getBoundingClientRect()
  const frame = viewport.getBoundingClientRect()
  viewport.scrollTo({
    left: viewport.scrollLeft + cell.left - frame.left - (frame.width - cell.width) / 2,
    top: viewport.scrollTop + cell.top - frame.top - (frame.height - cell.height) / 2,
  })
}
const loaded = ref(false)
const lifelinesOpen = ref(false)
const demoMode = computed(() => import.meta.dev && props.localDemo)
const stealCell = ref<string | null>(null)
const stealMessage = ref('')
const canSteal = computed(
  () =>
    !!props.stealHelp &&
    !!props.stealLetter &&
    (!props.preview || (import.meta.dev && props.localDemo)) &&
    !props.readOnly &&
    !props.completed,
)
function offerSteal() {
  lifelinesOpen.value = false
  stealMessage.value = ''
  stealCell.value = cursor.value
}
function receiveStolenLetter(value: string) {
  const cell = stealCell.value
  if (!cell || lockedCell(cell)) {
    stealCell.value = null
    return
  }
  letters.value[cell] = value
  clearIncorrect(cell)
  stealCell.value = null
  stealMessage.value = 'Bogstavet er stjålet. Du ved ikke, om det er rigtigt.'
}
const purchase = ref<{ cell: string; price: number } | null>(null)
const buying = ref(false)
const purchaseError = ref('')
const canBuy = computed(
  () =>
    !!props.letterShop &&
    !!props.buyLetter &&
    (!props.preview || (import.meta.dev && props.localDemo)) &&
    !props.readOnly &&
    !props.completed,
)
const { reload: reloadBalance } = useEconomy()
function offerLetter() {
  if (!canBuy.value || props.letterShop?.nextPrice == null || correctCell(cursor.value)) return
  lifelinesOpen.value = false
  purchaseError.value = ''
  purchase.value = { cell: cursor.value, price: props.letterShop.nextPrice }
}
async function confirmLetter() {
  if (!purchase.value || !props.buyLetter || buying.value) return
  buying.value = true
  purchaseError.value = ''
  const target = { ...purchase.value }
  try {
    const shop = await props.buyLetter(target.cell, target.price)
    if (stopped) return
    Object.assign(letters.value, shop.letters)
    purchase.value = null
    // Refresh the visual balance after the revealed letter is on screen.
    await nextTick()
    if (!(import.meta.dev && props.localDemo)) void reloadBalance()
  } catch (err: any) {
    if (!stopped)
      purchaseError.value =
        err?.data?.statusMessage || err?.message || 'Bogstavet kunne ikke købes. Prøv igen.'
  } finally {
    buying.value = false
  }
}
watch(
  [() => props.letterShop?.letters, loaded],
  () => {
    if (loaded.value && props.letterShop) Object.assign(letters.value, props.letterShop.letters)
  },
  { deep: true },
)
const dailyHelp = ref<CrosswordHelp | null>(null)
const clearedIncorrect = ref<Record<string, true>>({})
let feedbackDay: string | null = null
const helpError = ref(false)
let progressTimer: ReturnType<typeof setTimeout> | undefined
let progressClock: ReturnType<typeof setInterval> | undefined
let syncingProgress = false
let syncAgain = false
let stopped = false
const firstHelpTime = computed(() =>
  props.helpAt
    ? new Date(props.helpAt).toLocaleString('da-DK', {
        timeZone: 'Europe/Copenhagen',
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '',
)
function lockedCell(cell: string) {
  return (
    !!props.letterShop?.letters[cell] ||
    !!(dailyHelp.value?.available && dailyHelp.value.correctLetters[cell])
  )
}
function incorrectCell(cell: string) {
  return (
    !props.readOnly &&
    !!dailyHelp.value?.available &&
    !clearedIncorrect.value[cell] &&
    !!letters.value[cell] &&
    dailyHelp.value.incorrectLetters?.[cell] === letters.value[cell] &&
    !lockedCell(cell)
  )
}
function clearIncorrect(cell: string) {
  if (!dailyHelp.value?.incorrectLetters?.[cell]) return
  clearedIncorrect.value[cell] = true
  try {
    localStorage.setItem(
      storageKey + ':feedback',
      JSON.stringify({ day: feedbackDay, cells: Object.keys(clearedIncorrect.value) }),
    )
  } catch {}
}
function correctCell(cell: string) {
  if (props.letterShop?.letters[cell] && props.letterShop.letters[cell] === letters.value[cell])
    return true
  if (props.readOnly)
    return !!letters.value[cell] && props.correctLetters?.[cell] === letters.value[cell]
  return (
    !props.readOnly &&
    dailyHelp.value?.available &&
    !!letters.value[cell] &&
    dailyHelp.value.correctLetters[cell] === letters.value[cell]
  )
}
function scheduleProgress(delay = 650) {
  if (
    stopped ||
    props.readOnly ||
    props.preview ||
    props.completed ||
    !props.checkHelp ||
    !loaded.value
  )
    return
  clearTimeout(progressTimer)
  progressTimer = setTimeout(() => void syncProgress(), delay)
}
async function syncProgress() {
  if (stopped || props.readOnly || props.preview || props.completed || !props.checkHelp) return
  if (syncingProgress) {
    syncAgain = true
    return
  }
  syncingProgress = true
  helpError.value = false
  try {
    const response = await props.checkHelp({ ...letters.value })
    if (!stopped) {
      if (response.checkedDay !== feedbackDay) {
        feedbackDay = response.checkedDay
        clearedIncorrect.value = {}
        try {
          const saved = JSON.parse(localStorage.getItem(storageKey + ':feedback') || '{}')
          if (saved.day === feedbackDay && Array.isArray(saved.cells))
            clearedIncorrect.value = Object.fromEntries(
              saved.cells
                .filter((cell: unknown) => typeof cell === 'string' && cell in answerCells)
                .map((cell: string) => [cell, true]),
            )
        } catch {}
      }
      dailyHelp.value = response
      if (response.available) Object.assign(letters.value, response.correctLetters)
    }
  } catch {
    if (!stopped) helpError.value = true
  } finally {
    syncingProgress = false
    if (syncAgain && !stopped) {
      syncAgain = false
      scheduleProgress(0)
    }
  }
}
function resumeProgress() {
  if (!document.hidden) scheduleProgress(0)
}
watch([letters, loaded, () => props.helpAvailable], () => scheduleProgress(), { deep: true })
const saveError = ref(false)
const activeEntry = computed(() => entries[selected.value]!)
const activeCells = computed(() => wordCells[selected.value]!)
const count = computed(() => Object.keys(answerCells).filter((cell) => letters.value[cell]).length)
const total = Object.keys(answerCells).length
const result = ref('')
const checking = ref(false)
const retryable = ref(false)
let checkTimer: ReturnType<typeof setTimeout> | undefined
let checkRevision = 0
const storageKey =
  'stenbygaard-crossword:' +
  props.puzzleId +
  ':' +
  props.puzzle.revision +
  ':' +
  props.owner +
  (props.preview ? ':preview' : '')
let celebratedCompletion = false
async function checkWholePuzzle() {
  if (props.readOnly || !props.checkAnswers || count.value !== total || checking.value) return
  const canCelebrate = !props.preview && !props.completed && !celebratedCompletion
  const revision = ++checkRevision
  checking.value = true
  retryable.value = false
  try {
    const response = await props.checkAnswers({ ...letters.value })
    if (revision !== checkRevision) return
    result.value = response.correct
      ? props.preview
        ? 'Hele krydsordet er korrekt. Preview giver ingen præmie.'
        : 'Hele krydsordet er korrekt!'
      : 'Der er stadig fejl i løsningen. Du kan rette videre.'
    if (response.correct && canCelebrate) {
      celebratedCompletion = true
      await nextTick()
      if (revision === checkRevision) void shootConfetti().catch(() => {})
    }
  } catch (error: any) {
    if (revision !== checkRevision) return
    result.value =
      error?.data?.statusMessage || error?.message || 'Kunne ikke tjekke løsningen. Prøv igen.'
    retryable.value = true
  } finally {
    checking.value = false
  }
}
watch(
  [letters, loaded],
  () => {
    clearTimeout(checkTimer)
    checkRevision++
    result.value = ''
    if (!props.readOnly && loaded.value && count.value === total)
      checkTimer = setTimeout(() => void checkWholePuzzle(), 350)
  },
  { deep: true },
)
onBeforeUnmount(() => {
  stopped = true
  clearTimeout(progressTimer)
  clearInterval(progressClock)
  document.removeEventListener('visibilitychange', resumeProgress)
  clearTimeout(checkTimer)
  checkRevision++
})
watch(checking, (value) => {
  if (!props.readOnly && !value && !result.value && loaded.value && count.value === total) {
    clearTimeout(checkTimer)
    checkTimer = setTimeout(() => void checkWholePuzzle(), 350)
  }
})
onMounted(() => {
  if (props.readOnly) {
    letters.value = Object.fromEntries(
      Object.entries(props.solution || {}).filter(
        ([cell, letter]) => cell in answerCells && /^[A-ZÆØÅ]$/.test(letter),
      ),
    )
    loaded.value = true
    return
  }
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) || '{}')
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      letters.value = Object.fromEntries(
        Object.entries(saved).filter(
          ([cell, letter]) =>
            cell in answerCells && typeof letter === 'string' && /^[A-ZÆØÅ]$/.test(letter),
        ),
      )
    }
  } catch {
    saveError.value = true
  }
  loaded.value = true
  if (!props.preview) {
    document.addEventListener('visibilitychange', resumeProgress)
    progressClock = setInterval(() => {
      const nextAt = dailyHelp.value ? dailyHelp.value.nextAt : props.helpAt
      if (!props.completed && !document.hidden && nextAt && Date.parse(nextAt) <= Date.now())
        scheduleProgress(0)
    }, 1000)
  }
})
watch(
  letters,
  (value) => {
    if (props.readOnly || !loaded.value) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(value))
      saveError.value = false
    } catch {
      saveError.value = true
    }
  },
  { deep: true },
)
function chooseWord(index: number) {
  selected.value = index
  cursor.value =
    wordCells[index]!.find((cell) => !letters.value[cell.key])?.key || wordCells[index]![0]!.key
  board.value?.focus({ preventScroll: true })
}
function chooseCell(cell: string) {
  const words = wordCells.flatMap((cells, index) =>
    cells.some((item) => item.key === cell) ? [index] : [],
  )
  if (cursor.value === cell && words.length > 1) {
    selected.value = words[(words.indexOf(selected.value) + 1) % words.length]!
  } else if (!words.includes(selected.value)) selected.value = words[0]!
  cursor.value = cell
  board.value?.focus({ preventScroll: true })
}
function typeLetter(letter: string) {
  if (props.readOnly) return
  const index = activeCells.value.findIndex((cell) => cell.key === cursor.value)
  if (letter === '⌫') {
    if (lockedCell(cursor.value)) return
    if (!letters.value[cursor.value] && index > 0) {
      let previous = index - 1
      while (previous >= 0 && lockedCell(activeCells.value[previous]!.key)) previous--
      if (previous < 0) return
      cursor.value = activeCells.value[previous]!.key
    }
    clearIncorrect(cursor.value)
    delete letters.value[cursor.value]
  } else if (/^[A-ZÆØÅ]$/.test(letter)) {
    if (lockedCell(cursor.value)) return
    clearIncorrect(cursor.value)
    letters.value[cursor.value] = letter
    let next = index + 1
    while (next < activeCells.value.length && lockedCell(activeCells.value[next]!.key)) next++
    if (next < activeCells.value.length) cursor.value = activeCells.value[next]!.key
  }
}
function onKey(event: KeyboardEvent) {
  if (props.readOnly) return
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (event.key === 'Backspace' || /^[a-zæøå]$/i.test(event.key)) {
    event.preventDefault()
    typeLetter(event.key === 'Backspace' ? '⌫' : event.key.toLocaleUpperCase('da-DK'))
  }
}
</script>

<template>
  <div class="crossword-page">
    <PageHeader
      :title="title || 'På Tværs'"
      :back-to="backTo || '/spil/oevrige'"
      compact
    >
      <template #actions
        ><slot name="actions" />
        <button
          type="button"
          class="info-trigger"
          aria-label="Information om krydsord og hjælp"
          title="Information og hjælp"
          @click="showInfo = true"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              stroke-width="1.7"
            />
            <path
              d="M12 11v6"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
            />
            <circle
              cx="12"
              cy="7"
              r="1"
              fill="currentColor"
            />
          </svg>
        </button>
        <span class="preview-label">{{
          readOnly ? readOnlyLabel || 'Facit' : preview ? 'Preview' : '#' + puzzleId
        }}</span></template
      >
    </PageHeader>
    <div class="puzzle-toolbar">
      <span
        >{{ puzzleId === 'marvel' ? 'Doomsday Special' : 'Krydsord nr. ' + puzzleId }} ·
        {{ entries.length }} ord</span
      ><span>{{ count }} / {{ total }} felter</span>
      <div
        class="zoom-controls"
        aria-label="Zoom på krydsord"
      >
        <button
          type="button"
          aria-label="Zoom ud"
          :disabled="zoom === 1"
          @click="setZoom(Math.floor(zoom - 0.001))"
        >
          −
        </button>
        <span aria-live="polite">{{ zoomLabel }}</span>
        <button
          type="button"
          aria-label="Zoom ind"
          :disabled="zoom >= MAX_ZOOM"
          @click="setZoom(Math.ceil(zoom + 0.001))"
        >
          +
        </button>
      </div>
    </div>
    <div
      class="board-frame"
      :class="{ zoomed }"
      :style="{ '--crossword-zoom': zoom, '--columns': columns, '--rows': rows }"
    >
      <div
        ref="boardViewport"
        class="board-scroll"
        :class="{ dragging }"
        @pointerdown="startPan"
        @pointermove="movePan"
        @pointerup="endPan"
        @pointercancel="endPan"
        @lostpointercapture="endPan"
        @click.capture="onBoardClick"
        @touchstart="startPinch"
        @touchmove="movePinch"
        @touchend="endPinch"
        @touchcancel="endPinch"
      >
        <div
          ref="board"
          class="crossword-board"
          tabindex="0"
          role="group"
          :aria-label="`Krydsord, ${columns} kolonner og ${rows} rækker. ${readOnly ? (readOnlyLabel || 'Facit') + '. Vælg et felt for at se ledetråden.' : 'Vælg et felt og skriv med tastaturet.'}`"
          @keydown="onKey"
        >
          <img
            v-for="decoration in decorations"
            :key="decoration.src"
            class="board-decoration"
            :src="decoration.src"
            :alt="decoration.alt"
            :style="{
              gridRow: decoration.row + 1 + ' / span ' + decoration.height,
              gridColumn: decoration.col + 1 + ' / span ' + decoration.width,
            }"
          />
          <div
            v-for="image in imageEntries"
            :key="image.index"
            class="image-clue"
            :class="{ 'selected-image': selected === image.index, 'icon-clue': image.width === 1 }"
            :style="{
              gridRow: image.row + 1 + ' / span ' + image.height,
              gridColumn: image.col + 1 + ' / span ' + image.width,
            }"
          >
            <button
              type="button"
              class="image-open"
              :aria-label="entries[image.index]!.clue + ', vis billedet større'"
              @click="openImageClue(image.index)"
            >
              <img
                :src="image.src"
                draggable="false"
                :alt="image.alt"
                :style="{
                  objectFit: (image.fit as 'cover' | 'contain') || undefined,
                  objectPosition: image.position,
                }"
              />
              <span
                v-if="image.width > 1 && !image.hideCaption"
                class="image-caption"
                >{{ entries[image.index]!.clue }} <span aria-hidden="true">⤢</span></span
              >
            </button>
            <button
              type="button"
              class="image-arrow"
              :style="imageArrowStyle(image.index)"
              :class="{ down: entries[image.index]!.down }"
              :aria-label="
                'Vælg billedets ord: ' +
                entries[image.index]!.clue +
                ', ' +
                (entries[image.index]!.down ? 'lodret' : 'vandret')
              "
              :aria-pressed="selected === image.index"
              @click="chooseWord(image.index)"
            >
              <span aria-hidden="true">{{ entries[image.index]!.down ? '↓' : '→' }}</span>
            </button>
          </div>
          <template
            v-for="cell in cells"
            :key="cell.key"
          >
            <div
              v-if="cell.clue !== undefined"
              class="clue-group"
              :style="{ gridRow: cell.row + 1, gridColumn: cell.col + 1 }"
            >
              <button
                v-for="index in cell.clues"
                :key="index"
                type="button"
                class="clue-cell"
                :class="{
                  'selected-clue': selected === index,
                  'split-clue': cell.clues.length > 1,
                }"
                :aria-label="
                  entries[index]!.clue + ', ' + (entries[index]!.down ? 'lodret' : 'vandret')
                "
                @click="chooseWord(index)"
              >
                <span
                  v-if="entries[index]!.iconKind === 'denmark'"
                  class="denmark-icon"
                  aria-hidden="true"
                />
                <span
                  v-else-if="entries[index]!.icon"
                  class="clue-emoji"
                  >{{ entries[index]!.icon }}</span
                >
                <span
                  v-else-if="entries[index]!.iconKind === 'pepper'"
                  class="pepper-mill"
                  aria-hidden="true"
                  ><i class="mill-knob" /><i class="mill-head" /><i class="mill-neck" /><i
                    class="mill-body" /><i class="mill-foot"
                /></span>
                <span
                  v-else-if="entries[index]!.iconKind === 'cube'"
                  class="blue-cube"
                  aria-hidden="true"
                  >🧊</span
                >
                <span
                  v-else-if="entries[index]!.iconKind === 'ace'"
                  class="ace-card"
                  aria-hidden="true"
                  >A♠</span
                >
                <span v-else>{{ entries[index]!.clue }}</span
                ><b aria-hidden="true">{{
                  entries[index]!.clueRow !== undefined
                    ? entries[index]!.down
                      ? '↘↓'
                      : '↘→'
                    : entries[index]!.down
                      ? '↓'
                      : '→'
                }}</b>
              </button>
            </div>
            <button
              v-else-if="cell.key in answerCells"
              type="button"
              class="letter-cell"
              :style="{ gridRow: cell.row + 1, gridColumn: cell.col + 1 }"
              :class="{
                'in-word': activeCells.some((item) => item.key === cell.key),
                current: cursor === cell.key,
                'correct-letter': correctCell(cell.key),
                'incorrect-letter': incorrectCell(cell.key),
              }"
              :aria-label="`Række ${cell.row + 1}, felt ${cell.col + 1}: ${letters[cell.key] || 'tomt'}${correctCell(cell.key) ? ', korrekt og låst' : incorrectCell(cell.key) ? ', forkert ved seneste tjek' : ''}`"
              :aria-pressed="cursor === cell.key"
              @click="chooseCell(cell.key)"
            >
              {{ letters[cell.key] }}
            </button>
            <span
              v-else
              class="blank-cell"
              :style="{ gridRow: cell.row + 1, gridColumn: cell.col + 1 }"
              aria-hidden="true"
            />
          </template>
        </div>
      </div>
    </div>
    <p
      v-if="readOnly || saveError"
      class="saved"
    >
      {{
        readOnly
          ? (readOnlyLabel || 'Facit') + ' · Kun synligt for admin'
          : 'Kunne ikke gemme på denne enhed'
      }}
    </p>
    <div class="active-clue">
      <button
        type="button"
        aria-label="Forrige ord"
        @click="chooseWord((selected + entries.length - 1) % entries.length)"
      >
        ‹
      </button>
      <div>
        <small
          >{{ activeEntry.down ? 'LODRET' : 'VANDRET' }} · {{ activeEntry.length }} BOGSTAVER</small
        ><strong>{{ activeEntry.clue }}</strong>
      </div>
      <button
        type="button"
        aria-label="Næste ord"
        @click="chooseWord((selected + 1) % entries.length)"
      >
        ›
      </button>
    </div>
    <button
      v-if="canBuy || canSteal"
      class="buy-letter"
      type="button"
      @click="lifelinesOpen = true"
    >
      Livlinier <span aria-hidden="true">›</span>
    </button>
    <p
      v-if="stealMessage"
      class="result"
      role="status"
    >
      {{ stealMessage }}
    </p>
    <p
      v-if="result || checking"
      class="result"
      role="status"
    >
      {{ checking ? 'Tjekker hele løsningen…' : result }}
      <button
        v-if="retryable && count === total"
        type="button"
        class="retry-check"
        @click="checkWholePuzzle"
      >
        Prøv igen
      </button>
    </p>
    <div
      v-if="!readOnly"
      class="keyboard"
      aria-label="Bogstavtastatur"
    >
      <div
        v-for="row in [DANISH_KEY_ROWS[0], DANISH_KEY_ROWS[1], DANISH_KEY_ROWS[2] + '⌫']"
        :key="row"
        class="keyboard-row"
      >
        <button
          v-for="letter in row"
          :key="letter"
          type="button"
          :aria-label="letter === '⌫' ? 'Slet bogstav' : letter"
          @click="typeLetter(letter)"
        >
          {{ letter }}
        </button>
      </div>
    </div>
    <p
      v-if="helpError"
      class="help-error"
      role="status"
    >
      Kunne ikke synkronisere hjælpen.
      <button
        type="button"
        @click="scheduleProgress(0)"
      >
        Prøv igen
      </button>
    </p>
    <AppDialog
      v-if="lifelinesOpen"
      label="Livlinier"
      centered
      @close="lifelinesOpen = false"
    >
      <section class="lifelines-dialog">
        <header>
          <h2>Livlinier</h2>
          <AppCloseButton
            label="Luk livlinier"
            @click="lifelinesOpen = false"
          />
        </header>
        <p>
          Hjælp til række {{ Number(cursor.split(':')[0]) + 1 }}, kolonne
          {{ Number(cursor.split(':')[1]) + 1 }}.
        </p>
        <div
          class="lifeline-preview"
          role="img"
          aria-label="Udsnit af krydsordet med det valgte felt markeret"
        >
          <div class="lifeline-preview-grid">
            <img
              v-for="(image, index) in lifelinePreview.images"
              :key="'image-' + index"
              :src="image.src"
              alt=""
              :style="{
                gridRow: `${image.row - lifelinePreview.top + 6} / span ${image.height}`,
                gridColumn: `${image.col - lifelinePreview.left + 6} / span ${image.width}`,
              }"
            />
            <div
              v-for="cell in lifelinePreview.cells"
              :key="cell.key"
              class="lifeline-preview-cell"
              :class="{
                'preview-clue': cell.clue !== undefined,
                'preview-letter': cell.key in answerCells,
                'in-word': activeCells.some((item) => item.key === cell.key),
                'correct-letter': correctCell(cell.key),
                'incorrect-letter': incorrectCell(cell.key),
                current: cursor === cell.key,
              }"
              :style="{
                gridRow: cell.row - lifelinePreview.top + 6,
                gridColumn: cell.col - lifelinePreview.left + 6,
              }"
            >
              <template v-if="cell.clue !== undefined">
                <span
                  v-for="index in cell.clues"
                  :key="index"
                  >{{ entries[index]!.icon || entries[index]!.clue }}
                  {{ entries[index]!.down ? '↓' : '→' }}</span
                >
              </template>
              <template v-else>{{ letters[cell.key] }}</template>
            </div>
          </div>
        </div>
        <p v-if="lockedCell(cursor)">Feltet er allerede bekræftet korrekt og låst.</p>
        <div class="lifeline-choices">
          <button
            v-if="canBuy"
            class="buy-letter"
            type="button"
            :disabled="buying || letterShop?.nextPrice == null || lockedCell(cursor)"
            @click="offerLetter"
          >
            <b>Køb valgt bogstav</b>
            <span>{{
              letterShop?.nextPrice == null
                ? 'Alle bogstaver er købt'
                : `${letterShop.nextPrice} 🍌 · Giver det rigtige bogstav`
            }}</span>
            <small>{{ letterShop?.bought }}/{{ letterShop?.limit }} købt</small>
          </button>
          <button
            v-if="canSteal"
            class="buy-letter"
            type="button"
            :disabled="
              stealHelp!.used >= stealHelp!.limit ||
              lockedCell(cursor) ||
              stealHelp!.cells.includes(cursor)
            "
            @click="offerSteal"
          >
            <b>Stjæl fra en ven</b>
            <span>Gratis · Vennens bogstav kan være forkert</span>
            <small>{{ stealHelp?.used }}/{{ stealHelp?.limit }} felter brugt</small>
            <small v-if="stealHelp?.cells.includes(cursor)"
              >Du har allerede stjålet til dette felt</small
            >
          </button>
        </div>
      </section>
    </AppDialog>
    <CrosswordStealDialog
      v-if="stealCell && stealLetter"
      :cell="stealCell"
      :steal="stealLetter"
      :demo-friends="demoMode ? stealFriends : undefined"
      @close="stealCell = null"
      @stolen="receiveStolenLetter"
    />
    <AppDialog
      v-if="purchase"
      label="Køb bogstav"
      centered
      @close="!buying && (purchase = null)"
    >
      <section class="purchase-dialog">
        <span class="purchase-kicker"
          >Bogstav {{ (letterShop?.bought ?? 0) + 1 }} af {{ letterShop?.limit }}</span
        >
        <h2>En lille hjælp?</h2>
        <p>
          Afslør det rigtige bogstav i række {{ Number(purchase.cell.split(':')[0]) + 1 }}, kolonne
          {{ Number(purchase.cell.split(':')[1]) + 1 }}.
        </p>
        <div class="purchase-price">
          <img
            src="/badges/banana-baron.webp"
            alt=""
          /><strong>{{ purchase.price }}<small>bananer</small></strong>
        </div>
        <p class="purchase-note">Bogstavet gemmes på din bruger og følger med på alle enheder.</p>
        <p
          v-if="purchaseError"
          role="alert"
        >
          {{ purchaseError }}
        </p>
        <button
          type="button"
          class="purchase-confirm"
          :disabled="buying"
          @click="confirmLetter"
        >
          {{ buying ? 'Afslører bogstav…' : `Køb for ${purchase.price} bananer` }}
        </button>
        <button
          type="button"
          class="purchase-cancel"
          :disabled="buying"
          @click="purchase = null"
        >
          Annuller
        </button>
      </section>
    </AppDialog>
    <AppDialog
      v-if="showInfo"
      label="Information om krydsord og hjælp"
      @close="showInfo = false"
    >
      <section class="image-dialog">
        <header>
          <h2>Information og hjælp</h2>
          <AppCloseButton
            label="Luk information"
            @click="showInfo = false"
          />
        </header>
        <p>Hele løsningen tjekkes, når alle felter er udfyldt.</p>
        <p v-if="letterShop">
          Vælg et felt og tryk på »Køb valgt bogstav« for at få det rigtige bogstav. Du kan købe
          højst {{ letterShop.limit }} pr. krydsord. Prisen starter på
          {{ CROSSWORD_LETTER_PRICES[0] }} bananer og stiger med 50 for hvert køb, op til
          {{ CROSSWORD_LETTER_PRICES.at(-1) }} bananer. Købsgrænsen og prisen nulstilles for hvert
          krydsord. Købte bogstaver gemmes på din bruger og markeres grønt.
        </p>
        <p>
          {{
            dailyHelp?.available
              ? 'Grønne felter er korrekte og låst. Røde felter var forkerte ved det seneste daglige tjek. Den røde markering forsvinder, når du retter eller sletter bogstavet.'
              : firstHelpTime
                ? 'Hjælp starter ' + firstHelpTime + ' (dansk tid).'
                : 'Hjælp starter kl. 04.00 efter åbningsdagen og én hel ekstra dag.'
          }}
        </p>
        <p>
          Derefter tjekkes dine gemte bogstaver igen hver dag kl. 04.00 dansk tid, indtil du har
          løst krydsordet.
        </p>
        <p v-if="stealHelp">
          Stjæl fra en ven kan bruges på tre forskellige felter pr. krydsord. Du får vennens gemte
          bogstav uden at vide, om det er rigtigt. Tomme felter bruger ingen mulighed. Vennen får
          besked og beholder sit bogstav.
        </p>
        <p>
          Zoom med to fingre inde i krydsordet, og træk for at flytte rundt. Zoomknapperne vælger
          præcis 1×, 2× eller 3×.
        </p>
        <button
          type="button"
          class="btn"
          @click="showInfo = false"
        >
          Tilbage til krydsordet
        </button>
      </section>
    </AppDialog>
    <AppDialog
      v-if="openedImage?.image"
      label="Billedledetråd"
      @close="imageOpen = null"
    >
      <section class="image-dialog">
        <header>
          <h2>{{ openedImage.clue }}</h2>
          <AppCloseButton
            label="Luk billedet"
            @click="imageOpen = null"
          />
        </header>
        <img
          :src="openedImage.image.src"
          :alt="openedImage.image.alt"
        />
        <p>
          {{ openedImage.length }} bogstaver · {{ openedImage.down ? 'Lodret' : 'Vandret' }} fra
          billedets pil
        </p>
        <button
          type="button"
          class="btn"
          @click="imageOpen = null"
        >
          Tilbage til krydsordet
        </button>
      </section>
    </AppDialog>
  </div>
</template>

<style scoped>
.denmark-icon {
  display: block;
  width: 80%;
  height: 60%;
  margin: auto;
  background:
    linear-gradient(90deg, transparent 29%, white 29% 41%, transparent 41%),
    linear-gradient(transparent 42%, white 42% 58%, transparent 58%), #c8102e;
}
.purchase-dialog {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 26px 22px 22px;
  text-align: center;
}
.purchase-kicker {
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.purchase-dialog h2 {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
}
.purchase-dialog p {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
  line-height: 1.5;
}
.purchase-price {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 15px;
  border: 1px solid var(--hairline);
  border-radius: 18px;
  background: var(--surface-2);
}
.purchase-price img {
  width: 50px;
  height: 50px;
  object-fit: contain;
}
.purchase-price strong {
  display: grid;
  text-align: left;
  font-size: 30px;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}
.purchase-price small {
  margin-top: 4px;
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
}
.purchase-dialog .purchase-note {
  font-size: 12px;
}
.purchase-confirm,
.purchase-cancel {
  width: 100%;
  min-height: 48px;
  padding: 12px 16px;
  border-radius: 14px;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.purchase-confirm {
  margin-top: 4px;
  border: 1px solid transparent;
  background: var(--accent);
  color: var(--on-accent);
}
.purchase-cancel {
  border: 1px solid var(--hairline);
  background: var(--surface-2);
  color: var(--text);
}
.purchase-confirm:focus-visible,
.purchase-cancel:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
.purchase-confirm:disabled,
.purchase-cancel:disabled {
  opacity: 0.6;
  cursor: wait;
}
.lifelines-dialog {
  padding: 24px;
}
.lifelines-dialog header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.lifelines-dialog h2 {
  margin: 0;
  font-size: 23px;
}
.lifelines-dialog p {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}
.lifeline-preview {
  position: relative;
  width: min(100%, 220px);
  aspect-ratio: 1;
  margin: 14px auto;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
}
.lifeline-preview-grid {
  position: absolute;
  width: 300%;
  height: 300%;
  left: -100%;
  top: -100%;
  display: grid;
  grid-template-columns: repeat(15, minmax(0, 1fr));
  grid-template-rows: repeat(15, minmax(0, 1fr));
}
.lifeline-preview-grid > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.lifeline-preview-cell {
  display: grid;
  place-content: center;
  text-align: center;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--text) 20%, transparent);
  font-size: 24px;
  font-weight: 750;
  line-height: 1;
}
.lifeline-preview-cell.preview-clue {
  font-size: 7px;
  line-height: 1.15;
  overflow-wrap: anywhere;
  padding: 2px;
  background: color-mix(in srgb, var(--accent) 12%, var(--surface));
}
.lifeline-preview-cell.current {
  outline: 3px solid var(--accent);
  outline-offset: -3px;
  z-index: 1;
}
.lifeline-choices {
  display: grid;
  gap: 8px;
  margin-top: 18px;
}
.lifeline-choices > button {
  width: 100%;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  text-align: left;
  padding: 14px;
}
.lifeline-choices > button > span {
  font-size: 11px;
  color: var(--muted);
}
.buy-letter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
  min-height: 38px;
  margin: 4px 0;
  padding: 8px 12px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--text);
  font: inherit;
  font-size: 12px;
}
.buy-letter small {
  color: var(--muted);
  white-space: nowrap;
}
.buy-letter:disabled {
  opacity: 0.6;
}
.board-decoration {
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}
.clue-group {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.clue-group .clue-cell {
  flex: 1;
  width: 100%;
  min-height: 0;
}
.clue-group .split-clue {
  font-size: calc(100cqi / var(--columns) * 0.15);
}
.clue-cell .clue-emoji {
  font-size: calc(100cqi / var(--columns) * 0.56);
}
.clue-cell .blue-cube {
  font-size: calc(100cqi / var(--columns) * 0.6);
}
.clue-cell .ace-card {
  color: #18222a;
  background: #fffefa;
  border: 1px solid #8c929a;
  font-size: calc(100cqi / var(--columns) * 0.36);
  padding: 1px;
}
.pepper-mill {
  position: relative;
  display: block;
  width: 50%;
  height: 80%;
}
.pepper-mill i {
  position: absolute;
  display: block;
  background: linear-gradient(90deg, #64351c, #bd8950 35%, #8f542a 70%, #4c2918);
}
.mill-knob {
  top: 0;
  left: 42%;
  width: 24%;
  height: 10%;
  border-radius: 2px;
  background: #cdd4d9 !important;
}
.mill-head {
  top: 10%;
  left: 12%;
  width: 76%;
  height: 33%;
  border-radius: 50%;
}
.mill-neck {
  top: 41%;
  left: 24%;
  width: 52%;
  height: 11%;
  border-radius: 2px;
}
.mill-body {
  top: 48%;
  left: 12%;
  width: 76%;
  height: 41%;
  clip-path: polygon(20% 0, 80% 0, 67% 36%, 76% 65%, 100% 100%, 0 100%, 24% 65%, 33% 36%);
}
.mill-foot {
  bottom: 0;
  left: 0;
  width: 100%;
  height: 15%;
  border-radius: 2px;
}

.retry-check {
  margin-left: 8px;
  border: 1px solid var(--hairline);
  border-radius: 8px;
  padding: 4px 7px;
  background: var(--surface);
}
.crossword-page {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
  max-width: 560px;
  margin: 0 auto;
  padding: calc(10px + var(--safe-t)) 12px 10px;
  overflow: hidden;
}
.crossword-page :deep(.page-heading) {
  margin-bottom: 0;
}
.preview-label {
  border: 1px solid var(--hairline);
  border-radius: 999px;
  padding: 5px 10px;
  font-size: 11px;
  color: var(--muted);
}
.puzzle-toolbar {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  flex: none;
  font-size: 11px;
  color: var(--muted);
}
.board-frame {
  position: relative;
  flex: 1;
  min-height: 0;
  container-type: size;
  border-radius: 16px;
  background: var(--surface-2);
  border: 1px solid var(--hairline);
  overflow: hidden;
}
.board-scroll {
  position: absolute;
  inset: 6px;
  display: grid;
  place-items: center;
  overflow: hidden;
  touch-action: pan-x pan-y;
  overscroll-behavior: contain;
}
.zoomed .board-scroll {
  display: block;
  overflow: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  cursor: grab;
  user-select: none;
}
.zoomed .board-scroll :is(button, .crossword-board) {
  cursor: inherit;
}
.zoomed .board-scroll.dragging {
  cursor: grabbing;
}
.zoomed .board-scroll::-webkit-scrollbar {
  display: none;
}
.zoom-controls {
  display: flex;
  align-items: center;
  gap: 5px;
}
.zoom-controls button {
  width: 32px;
  height: 32px;
  border: 1px solid var(--hairline);
  border-radius: 9px;
  background: var(--surface);
  font-size: 20px;
}
.zoom-controls button:disabled {
  opacity: 0.35;
}
.zoom-controls span {
  min-width: 19px;
  text-align: center;
  font-size: 10px;
}
.crossword-board {
  container-type: inline-size;
  -webkit-text-size-adjust: none;
  text-size-adjust: none;
  width: min(calc(100cqw - 12px), calc((100cqh - 12px) * var(--columns) / var(--rows)));
  aspect-ratio: var(--columns) / var(--rows);
  display: grid;
  grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
  grid-template-rows: repeat(var(--rows), minmax(0, 1fr));
  gap: 0;
}
.zoomed .crossword-board {
  width: calc(
    min(calc(100cqw - 12px), calc((100cqh - 12px) * var(--columns) / var(--rows))) *
      var(--crossword-zoom)
  );
  margin: 0 auto;
}
.crossword-board > * {
  min-width: 0;
  min-height: 0;
  padding: 0;
}
.image-clue {
  position: relative;
  border: 1px solid var(--hairline);
  border-radius: 5px;
  overflow: hidden;
  background: var(--surface);
  cursor: pointer;
}
.image-open {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.image-clue img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 75%;
}
.image-caption {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  justify-content: space-between;
  gap: calc(100cqi / var(--columns) * 0.08);
  padding: calc(100cqi / var(--columns) * 0.15);
  background: linear-gradient(transparent, #000c);
  color: white;
  font-size: calc(100cqi / var(--columns) * 0.3);
  line-height: 1.1;
  font-weight: 800;
}
.image-arrow {
  border: 0;
  padding: 0;
  cursor: pointer;
  z-index: 1;
  position: absolute;
  right: 0;
  top: 0;
  display: grid;
  place-items: center;
  width: 24%;
  height: 24%;
  background: var(--accent);
  color: var(--on-accent);
  font-size: calc(100cqi / var(--columns) * 0.6);
  line-height: 1;
  border-radius: 0 0 0 5px;
}
.image-arrow.down {
  top: auto;
  right: auto;
  bottom: 0;
  left: 0;
  border-radius: 0 5px 0 0;
}
.selected-image {
  box-shadow: inset 0 0 0 2px var(--accent);
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.icon-clue {
  border-radius: 2px;
  background: var(--surface);
}
.icon-clue img {
  object-fit: contain;
  padding: 1px;
}
.icon-clue .image-arrow {
  width: 30%;
  height: 30%;
  font-size: calc(100cqi / var(--columns) * 0.23);
}
.image-dialog {
  padding: 18px;
}
.image-dialog header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.image-dialog h2 {
  font-size: 22px;
}
.image-dialog header button {
  width: 44px;
  height: 44px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  background: var(--surface-2);
  font-size: 25px;
}
.image-dialog img {
  display: block;
  width: 100%;
  max-height: 62dvh;
  object-fit: contain;
  border-radius: 12px;
}
.image-dialog p {
  color: var(--muted);
  font-size: 12px;
  text-align: center;
}
.image-dialog .btn {
  width: 100%;
}
.clue-cell,
.letter-cell {
  position: relative;
  border: 1px solid color-mix(in srgb, var(--text) 20%, transparent);
  border-radius: 2px;
  background: color-mix(in srgb, var(--surface) 90%, var(--text));
}
.clue-cell {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  background: color-mix(in srgb, var(--accent) 12%, var(--surface));
  cursor: pointer;
  line-height: 1.05;
  overflow-wrap: anywhere;
  overflow: hidden;
}
.clue-cell span {
  font-size: calc(100cqi / var(--columns) * 0.15);
  font-weight: 800;
  line-height: 1.1;
  padding: calc(100cqi / var(--columns) * 0.025);
  max-width: 100%;
  box-sizing: border-box;
}
.clue-cell b {
  font-size: calc(100cqi / var(--columns) * 0.2);
  line-height: 0.9;
}
.letter-cell {
  display: grid;
  place-items: center;
  font-size: calc(100cqi / var(--columns) * 0.62);
  line-height: 1;
  font-weight: 750;
  cursor: pointer;
  overflow: hidden;
}
.in-word {
  background: color-mix(in srgb, var(--accent) 24%, var(--surface));
}
.current {
  background: var(--accent);
  color: var(--on-accent);
  box-shadow: inset 0 0 0 2px var(--on-accent);
}
.selected-clue {
  border-color: var(--accent);
}
.letter-cell.correct-letter,
.preview-letter.correct-letter {
  background: light-dark(#d7efdf, #244e38);
  border-color: light-dark(#529b69, #609c75);
  color: light-dark(#1d5934, #b8f0ca);
}
.letter-cell.correct-letter.current {
  box-shadow: inset 0 0 0 2px light-dark(#287343, #95d7ac);
}
.letter-cell.incorrect-letter,
.preview-letter.incorrect-letter {
  background: light-dark(#fbe0df, #672e35);
  border-color: light-dark(#ca7774, #d7868b);
  color: light-dark(#872e2b, #ffe0e1);
}
.letter-cell.incorrect-letter.current {
  box-shadow: inset 0 0 0 2px light-dark(#aa3935, #f4b6bb);
}
.help-error {
  margin: 0;
  font-size: 10px;
  color: var(--muted);
  text-align: center;
}
.help-error button {
  border: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  text-decoration: underline;
}
.saved {
  flex: none;
  font-size: 10px;
  color: var(--muted);
  margin: 0;
  text-align: center;
}
.active-clue {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: var(--surface);
  border: 1px solid var(--hairline);
  border-radius: 15px;
  padding: 3px;
}
.active-clue div {
  text-align: center;
}
.active-clue small {
  display: block;
  color: var(--muted);
  font-size: 9px;
  letter-spacing: 0.05em;
}
.active-clue strong {
  display: block;
  margin-top: 2px;
  font-size: 14px;
}
.active-clue button {
  flex: none;
  border: 0;
  background: transparent;
  border-radius: 10px;
  width: 44px;
  height: 44px;
  font-size: 28px;
}
.keyboard {
  flex: none;
  display: grid;
  gap: 4px;
}
.keyboard-row {
  display: flex;
  gap: 4px;
}
.keyboard-row button {
  flex: 1;
  min-width: 0;
  height: clamp(32px, 5dvh, 42px);
  padding: 0;
  border: 1px solid var(--hairline);
  border-radius: 8px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  font-size: 13px;
  font-weight: 750;
  touch-action: manipulation;
}
.keyboard-row:last-child {
  padding-inline: 13.6%;
}
.result {
  flex: none;
  margin: 0;
  padding: 8px;
  background: var(--accent-soft);
  border-radius: 12px;
  color: var(--text);
  font-size: 12px;
}
.info-trigger {
  display: grid;
  place-items: center;
  flex: none;
  width: 34px;
  height: 34px;
  border: 1px solid var(--hairline);
  border-radius: 10px;
  color: var(--muted);
  background: var(--surface-2);
}
.info-trigger svg {
  width: 20px;
  height: 20px;
}
button:focus-visible,
.crossword-board:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
@media (max-height: 650px) {
  .crossword-page {
    gap: 5px;
    padding-top: 6px;
    padding-bottom: 6px;
  }
  .saved {
    display: none;
  }
}
</style>
