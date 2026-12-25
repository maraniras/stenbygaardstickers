<script setup lang="ts">
import type { CrosswordHelp, CrosswordView } from '../../shared/types/crossword'
import { DANISH_KEY_ROWS } from '../../shared/utils/danish-keyboard'
import { crosswordClueCells } from '../utils/crosswordClues'
import { crosswordClueOptions } from '../utils/crosswordClueOptions'
import { crosswordComparisonCells } from '../utils/crosswordComparison'
import { crosswordDirection } from '../utils/crosswordDirections'
import {
  crosswordExplosionPlan,
  crosswordCompletionRadius,
  crosswordCompletionTiles,
  crosswordCompletionTiming,
} from '../utils/crosswordCompletion'
import {
  crosswordOpeningKey,
  crosswordOpeningTiles,
  shouldPlayCrosswordOpening,
} from '../utils/crosswordOpening'
import type { CrosswordStealHelp, CrosswordStealResult } from '../../shared/utils/crossword-steals'
import {
  CROSSWORD_FIFTY_PRICE,
  CROSSWORD_FIFTY_LIMIT,
  CROSSWORD_WORD_CHECK_PRICE,
  type CrosswordLifelineView,
  type CrosswordLifelineRequest,
  type CrosswordLifelineResult,
} from '../../shared/utils/crossword-lifelines'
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
  openingIntro?: boolean
  stealFriends?: string[]
  checkAnswers?: (answers: Record<string, string>) => Promise<{ correct: boolean; won?: boolean }>
  readOnly?: boolean
  solution?: Record<string, string>
  correctLetters?: Record<string, string>
  comparisonSolution?: Record<string, string>
  readOnlyLabel?: string
  title?: string
  backTo?: string
  helpAt?: string | null
  helpAvailable?: boolean
  completed?: boolean
  completedLetters?: Record<string, string>
  winnerPrize?: number
  completionPrize?: number
  checkHelp?: (answers: Record<string, string>) => Promise<CrosswordHelp>
  letterShop?: CrosswordLetterShop
  buyLetter?: (cell: string, price: number) => Promise<CrosswordLetterShop>
  stealHelp?: CrosswordStealHelp
  lifelines?: CrosswordLifelineView
  buyLifeline?: (input: CrosswordLifelineRequest) => Promise<CrosswordLifelineResult>
  stealLetter?: (cell: string, from: string, request: string) => Promise<CrosswordStealResult>
}>()
const opening = ref(false)
const showIntroPreview = computed(
  () => import.meta.dev && props.openingIntro && props.preview && !props.readOnly,
)
const revealingBoard = ref(false)
let openingRevealTimer: ReturnType<typeof setTimeout> | undefined
function rememberOpening() {
  if (!props.openingIntro || props.preview || props.readOnly) return
  try {
    localStorage.setItem(crosswordOpeningKey(props.puzzleId, props.owner), '1')
  } catch {}
}
function finishOpening() {
  if (!opening.value) return
  rememberOpening()
  opening.value = false
  revealingBoard.value = true
  clearTimeout(openingRevealTimer)
  openingRevealTimer = setTimeout(() => {
    revealingBoard.value = false
  }, 1100)
}
const openingTiles = crosswordOpeningTiles(props.puzzle)
const openingOrder = new Map(openingTiles.map((tile, index) => [`${tile.row}:${tile.col}`, index]))
const buildDelay = (row: number, col: number) =>
  `${((openingOrder.get(`${row}:${col}`) ?? 0) / Math.max(1, openingTiles.length - 1)) * 600}ms`
const entries = props.puzzle.entries
const directions = entries.map(crosswordDirection)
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
const clueCells = crosswordClueCells(entries)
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
const comparisonCells = computed(() =>
  props.readOnly && props.comparisonSolution
    ? crosswordComparisonCells(letters.value, props.comparisonSolution)
    : {},
)
const selected = ref(0)
const clueSearch = ref('')
const clueOptions = computed(() => crosswordClueOptions(entries, clueSearch.value))
const selectedClueOption = computed(() =>
  clueOptions.value.some((option) => option.index === selected.value) ? String(selected.value) : '',
)

async function findClue(value: string) {
  if (!props.readOnly || value === '') return
  const index = Number(value)
  if (!Number.isInteger(index) || !entries[index]) return
  chooseWord(index)
  cursor.value = wordCells[index]![0]!.key
  await nextTick()
  const viewport = boardViewport.value
  const selectedCells = board.value?.querySelectorAll<HTMLElement>('.letter-cell.in-word')
  if (!viewport || !selectedCells?.length) return
  const rects = Array.from(selectedCells, (cell) => cell.getBoundingClientRect())
  const left = Math.min(...rects.map((rect) => rect.left)),
    right = Math.max(...rects.map((rect) => rect.right))
  const top = Math.min(...rects.map((rect) => rect.top)),
    bottom = Math.max(...rects.map((rect) => rect.bottom))
  const frame = viewport.getBoundingClientRect()
  viewport.scrollTo({
    left: viewport.scrollLeft + (left + right) / 2 - frame.left - frame.width / 2,
    top: viewport.scrollTop + (top + bottom) / 2 - frame.top - frame.height / 2,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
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
const MAX_ZOOM = 7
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
  if (completionPending.value) return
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
  if (rejectedLetter(cell, value)) {
    stealCell.value = null
    stealMessage.value = 'Bogstavet er allerede udelukket i feltet.'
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
const completionPending = ref(false)
const completionSweep = ref(false)
const completionStage = ref<'idle' | 'zoom' | 'explode' | 'rebuild' | 'flash'>('idle')
const completionBuilt = ref(false)
const explosionStyles = ref<Record<string, Record<string, string>>>({})
const explosionLast = ref('')
function prepareExplosion() {
  const keys = [
    ...cells.flatMap((cell) =>
      cell.clue !== undefined
        ? [`clue:${cell.key}`]
        : cell.key in answerCells
          ? [`letter:${cell.key}`]
          : [],
    ),
    ...imageEntries.map((image) => `image:${image.index}`),
    ...decorations.map((decoration) => `decoration:${decoration.src}`),
  ]
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const plan = crosswordExplosionPlan(keys, reduced)
  explosionLast.value = plan.at(-1)?.key ?? ''
  explosionStyles.value = Object.fromEntries(
    plan.map((item) => [
      item.key,
      {
        '--explosion-delay': `${item.delay}ms`,
        '--explosion-duration': reduced ? '120ms' : '460ms',
        '--explosion-x': `${item.x}px`,
        '--explosion-y': `${item.y}px`,
        '--explosion-rotation': `${item.rotation}deg`,
      },
    ]),
  )
}
const completedVisual = ref(false)
const completionGreen = ref<Record<string, true>>({})
const completionLit = ref<Record<string, true>>({})
const completionPlan = ref<ReturnType<typeof crosswordCompletionTiles>>([])
const completionTiming = crosswordCompletionTiming(
  window.matchMedia('(prefers-reduced-motion: reduce)').matches,
)
const completionRadii = new Map(
  openingTiles.map((tile) => [
    `${tile.row}:${tile.col}`,
    crosswordCompletionRadius(props.puzzle, tile.row, tile.col),
  ]),
)
function completionBuildDelay(row: number, col: number) {
  const radius =
    completionRadii.get(`${row}:${col}`) ?? crosswordCompletionRadius(props.puzzle, row, col)
  return `${radius * completionTiming.fill}ms`
}
const completionDelays = computed(() =>
  Object.fromEntries(
    completionPlan.value.map((tile) => [
      `${tile.row}:${tile.col}`,
      completionBuildDelay(tile.row, tile.col),
    ]),
  ),
)
// CSS paints individual cells; Vue only updates when the whole wave finishes.
const completionEnded = new Set<string>()
let completionFrame: number | undefined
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
    !!props.completed ||
    completedVisual.value ||
    completionPending.value ||
    !!props.letterShop?.letters[cell] ||
    !!(dailyHelp.value?.available && dailyHelp.value.correctLetters[cell])
  )
}
function rejectedLetter(cell: string, letter: string) {
  const options = props.lifelines?.fifty[cell]
  return (
    !!dailyHelp.value?.rejectedLetters?.[cell]?.includes(letter) ||
    dailyHelp.value?.incorrectLetters?.[cell] === letter ||
    (!!options && !options.includes(letter))
  )
}
function incorrectCell(cell: string) {
  return (
    !props.readOnly &&
    !lockedCell(cell) &&
    !!letters.value[cell] &&
    (!clearedIncorrect.value[cell] ||
      dailyHelp.value?.incorrectLetters?.[cell] !== letters.value[cell]) &&
    rejectedLetter(cell, letters.value[cell]!)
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
const redCells = computed(() => Object.keys(letters.value).filter(incorrectCell))
function clearRedLetters() {
  for (const cell of redCells.value) {
    clearIncorrect(cell)
    delete letters.value[cell]
  }
}
function correctCell(cell: string) {
  if (completionPending.value) return !!(completionGreen.value[cell] || completionLit.value[cell])
  if ((!props.preview && !props.readOnly && props.completed) || completedVisual.value) return true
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
const canPaidLifeline = computed(
  () =>
    !!props.lifelines &&
    !!props.buyLifeline &&
    (!props.preview || demoMode.value) &&
    !props.readOnly &&
    !props.completed,
)
const activeAnswer = computed(() =>
  activeCells.value.map((cell) => letters.value[cell.key] || '').join(''),
)
const wordFilled = computed(() => activeCells.value.every((cell) => !!letters.value[cell.key]))
const wordCheckPrice = computed(() => activeEntry.value.length * CROSSWORD_WORD_CHECK_PRICE)
const fiftyUsed = computed(() => Object.keys(props.lifelines?.fifty ?? {}).length)
const fiftyAvailable = computed(
  () => !!props.lifelines?.fifty[cursor.value] || fiftyUsed.value < CROSSWORD_FIFTY_LIMIT,
)
const cachedWordCheck = computed(() =>
  props.lifelines?.wordChecks.find(
    (check) => check.entry === selected.value && check.answer === activeAnswer.value,
  ),
)
const lifelineOffer = ref<CrosswordLifelineRequest | null>(null)
const lifelineResult = ref<CrosswordLifelineResult | null>(null)
const lifelineBusy = ref(false)
const lifelineError = ref('')
function openLifelines() {
  lifelineOffer.value = null
  lifelineResult.value = null
  lifelineError.value = ''
  lifelinesOpen.value = true
}
function offerFifty() {
  if (!fiftyAvailable.value) return
  lifelineOffer.value = { kind: 'fifty', cell: cursor.value, price: CROSSWORD_FIFTY_PRICE }
  lifelineResult.value = props.lifelines?.fifty[cursor.value]
    ? {
        kind: 'fifty',
        options: props.lifelines.fifty[cursor.value],
        charged: 0,
        help: props.lifelines,
      }
    : null
  lifelineError.value = ''
}
function offerWordCheck() {
  lifelineOffer.value = {
    kind: 'word',
    entry: selected.value,
    answer: activeAnswer.value,
    price: wordCheckPrice.value,
  }
  lifelineResult.value = cachedWordCheck.value
    ? { kind: 'word', correct: cachedWordCheck.value.correct, charged: 0, help: props.lifelines! }
    : null
  lifelineError.value = ''
}
async function confirmLifeline() {
  if (!lifelineOffer.value || !props.buyLifeline || lifelineBusy.value) return
  lifelineBusy.value = true
  lifelineError.value = ''
  try {
    const result = await props.buyLifeline({ ...lifelineOffer.value })
    if (stopped) return
    lifelineResult.value = result
    await nextTick()
    if (!demoMode.value) void reloadBalance()
  } catch (error: any) {
    if (!stopped)
      lifelineError.value =
        error?.data?.statusMessage || error?.message || 'Livlinjen kunne ikke købes.'
  } finally {
    lifelineBusy.value = false
  }
}
function chooseFifty(letter: string) {
  const offer = lifelineOffer.value
  if (
    offer?.kind !== 'fifty' ||
    lockedCell(offer.cell) ||
    !lifelineResult.value?.options?.includes(letter) ||
    rejectedLetter(offer.cell, letter)
  )
    return
  letters.value[offer.cell] = letter
  clearIncorrect(offer.cell)
  lifelinesOpen.value = false
}
const count = computed(() => Object.keys(answerCells).filter((cell) => letters.value[cell]).length)
const showCorrectCount = computed(
  () =>
    !!dailyHelp.value?.available ||
    !!props.correctLetters ||
    !!props.completed ||
    completedVisual.value,
)
const correctCount = computed(
  () => Object.keys(answerCells).filter((cell) => correctCell(cell)).length,
)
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
const celebration = useCrosswordCelebration()
const completing = ref(false)
const completionWon = ref(false)
let celebrationId = 0
function finishCompletion() {
  celebration.finished(celebrationId, () => {})
}
function prepareCompletion() {
  prepareExplosion()
  completionGreen.value = Object.fromEntries(
    Object.keys(answerCells)
      .filter(correctCell)
      .map((cell) => [cell, true]),
  )
  completionLit.value = {}
  completionEnded.clear()
  completionPlan.value = crosswordCompletionTiles(props.puzzle, completionGreen.value)
  completionPending.value = true
}
function cancelCompletion() {
  celebration.cancel(celebrationId)
  completionPending.value = false
  completionSweep.value = false
  completionStage.value = 'idle'
}
async function smoothCompletionZoom() {
  const viewport = boardViewport.value
  if (zoom.value <= 1 || !viewport) return
  pinch = undefined
  zoomRevision++
  const initial = zoom.value,
    left = viewport.scrollLeft,
    top = viewport.scrollTop
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    zoom.value = 1
    viewport.scrollTo({ left: 0, top: 0 })
    return
  }
  await new Promise<void>((resolve) => {
    const start = performance.now()
    const frame = async (now: number) => {
      if (stopped) {
        resolve()
        return
      }
      const progress = Math.min(1, (now - start) / 850)
      const remaining = (1 - progress) ** 3
      zoom.value = 1 + (initial - 1) * remaining
      await nextTick()
      viewport.scrollTo({ left: left * remaining, top: top * remaining })
      if (progress < 1) completionFrame = requestAnimationFrame(frame)
      else {
        zoom.value = 1
        resolve()
      }
    }
    completionFrame = requestAnimationFrame(frame)
  })
}
function finishSweep() {
  if (!completionPending.value || stopped) return
  completedVisual.value = true
  completionSweep.value = false
  completionPending.value = false
  completionStage.value = 'idle'
  completing.value = true
}
function maybeFinishRebuild() {
  if (completionStage.value !== 'rebuild' || !completionBuilt.value) return
  if (completionEnded.size < completionPlan.value.length) return
  completionLit.value = Object.fromEntries(
    completionPlan.value.map((tile) => [`${tile.row}:${tile.col}`, true]),
  )
  completionSweep.value = false
  completionStage.value = 'flash'
}
function completionBoardAnimation(event: AnimationEvent) {
  const animation = event.animationName
  if (
    completionStage.value === 'explode' &&
    animation.startsWith('completed-explode') &&
    (event.target as HTMLElement).dataset.explosionLast === '1'
  ) {
    completionBuilt.value = false
    completionStage.value = 'rebuild'
    completionSweep.value = true
  } else if (event.target === event.currentTarget) {
    if (completionStage.value === 'flash' && animation.startsWith('completed-flash')) finishSweep()
  } else if (
    animation.startsWith('completed-form') &&
    (event.target as HTMLElement).dataset.completionLast === '1'
  ) {
    completionBuilt.value = true
    maybeFinishRebuild()
  }
}
function completionCellFinished(cell: string, event: AnimationEvent) {
  if (
    event.target !== event.currentTarget ||
    !event.animationName.startsWith('completed-cell') ||
    !completionSweep.value
  )
    return
  completionEnded.add(cell)
  maybeFinishRebuild()
}
async function startBoardCompletion() {
  celebration.playing(
    celebrationId,
    completionTiming.total + 3200,
    () => {
      completing.value = false
      completionPending.value = false
      completionSweep.value = false
      completionStage.value = 'idle'
    },
    () => stopped,
  )
  completionStage.value = 'zoom'
  await smoothCompletionZoom()
  if (stopped) return
  completionStage.value = 'explode'
}
function previewCompletion(won: boolean) {
  if (!showIntroPreview.value || completing.value || completionPending.value) return
  completedVisual.value = false
  prepareCompletion()
  celebrationId = celebration.begin()
  completionWon.value = won
  void startBoardCompletion()
}
let celebratedCompletion = false
async function checkWholePuzzle() {
  if (props.readOnly || !props.checkAnswers || count.value !== total || checking.value) return
  const canCelebrate = !props.preview && !props.completed && !celebratedCompletion
  if (canCelebrate) {
    prepareCompletion()
    celebrationId = celebration.begin()
  }
  const revision = ++checkRevision
  checking.value = true
  retryable.value = false
  try {
    const response = await props.checkAnswers({ ...letters.value })
    if (revision !== checkRevision) {
      if (canCelebrate) cancelCompletion()
      return
    }
    result.value = response.correct
      ? props.preview
        ? 'Hele krydsordet er korrekt. Preview giver ingen præmie.'
        : 'Hele krydsordet er korrekt!'
      : 'Der er stadig fejl i løsningen. Du kan rette videre.'
    if (response.correct && canCelebrate) {
      celebratedCompletion = true
      completionWon.value = !!response.won
      void startBoardCompletion()
    } else if (canCelebrate) cancelCompletion()
  } catch (error: any) {
    if (canCelebrate) cancelCompletion()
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
    if (!props.readOnly && !props.completed && loaded.value && count.value === total)
      checkTimer = setTimeout(() => void checkWholePuzzle(), 350)
  },
  { deep: true },
)
onBeforeUnmount(() => {
  if (completionFrame !== undefined) cancelAnimationFrame(completionFrame)
  if (!celebratedCompletion && celebrationId) celebration.cancel(celebrationId)
  clearTimeout(openingRevealTimer)
  stopped = true
  clearTimeout(progressTimer)
  clearInterval(progressClock)
  document.removeEventListener('visibilitychange', resumeProgress)
  clearTimeout(checkTimer)
  checkRevision++
})
watch(checking, (value) => {
  if (
    !props.readOnly &&
    !props.completed &&
    !value &&
    !result.value &&
    loaded.value &&
    count.value === total
  ) {
    clearTimeout(checkTimer)
    checkTimer = setTimeout(() => void checkWholePuzzle(), 350)
  }
})
watch(
  [() => props.completedLetters, loaded, completionPending],
  () => {
    if (!loaded.value || !props.completed || completionPending.value || !props.completedLetters)
      return
    Object.assign(letters.value, props.completedLetters)
  },
  { immediate: true },
)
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
  let seen = false
  try {
    seen = localStorage.getItem(crosswordOpeningKey(props.puzzleId, props.owner)) === '1'
  } catch {}
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const hasProgress = Object.keys(letters.value).length > 0 || !!props.letterShop?.bought
  opening.value = shouldPlayCrosswordOpening({
    enabled: !!props.openingIntro && !props.localDemo,
    preview: props.preview,
    readOnly: props.readOnly,
    completed: props.completed,
    hasProgress,
    seen,
    reducedMotion,
  })
  if (hasProgress || props.completed || reducedMotion) rememberOpening()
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
    if (lockedCell(cursor.value) || rejectedLetter(cursor.value, letter)) return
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
  <div
    class="crossword-page"
    :class="{ 'completion-running': completionPending, 'doomsday-board': puzzleId === 'marvel' }"
  >
    <CrosswordAnimationLock v-if="completionPending" />
    <CrosswordCompletion
      v-if="completing"
      :title="title || 'På Tværs'"
      :won="completionWon"
      :puzzle-id="puzzleId"
      :bananas="completionWon ? winnerPrize : completionPrize"
      @finished="finishCompletion"
      @close="completing = false"
    />
    <CrosswordOpening
      v-if="opening"
      :puzzle="puzzle"
      :title="title || 'På Tværs'"
      @close="finishOpening"
    />
    <PageHeader
      :title="title || 'På Tværs'"
      :back-to="backTo || '/spil/oevrige'"
      compact
      inline-back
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
        <span
          v-if="readOnly || preview"
          class="preview-label"
          >{{ readOnly ? readOnlyLabel || 'Facit' : 'Preview' }}</span
        ></template
      >
    </PageHeader>
    <button
      v-if="showIntroPreview"
      type="button"
      class="preview-intro"
      @click="opening = true"
    >
      Se intro
    </button>
    <div
      v-if="showIntroPreview"
      class="completion-preview-actions"
    >
      <button
        type="button"
        @click="previewCompletion(false)"
      >
        Se afslutning
      </button>
      <button
        type="button"
        @click="previewCompletion(true)"
      >
        Se vinderanimation
      </button>
    </div>
    <div
      v-if="readOnly"
      class="admin-clue-finder"
      role="group"
      aria-label="Find ord via ledetråd"
    >
      <input
        v-model="clueSearch"
        type="search"
        placeholder="Søg ledetråd…"
        aria-label="Søg i ledetråde"
      />
      <select
        :value="selectedClueOption"
        aria-label="Vælg ledetråd"
        @change="findClue(($event.target as HTMLSelectElement).value)"
      >
        <option
          value=""
          disabled
        >
          {{ clueOptions.length ? 'Vælg ledetråd' : 'Ingen ledetråde matcher' }}
        </option>
        <option
          v-for="option in clueOptions"
          :key="option.index"
          :value="String(option.index)"
        >
          {{ option.label }}
        </option>
      </select>
    </div>
    <div class="puzzle-toolbar">
      <div class="puzzle-progress">
        <span
          ><strong>{{ count }}</strong> / {{ total }} udfyldt<span
            v-if="showCorrectCount"
            class="correct-count"
          >
            · {{ correctCount }} rigtige</span
          ></span
        >
        <div
          class="puzzle-progress-track"
          role="progressbar"
          aria-label="Udfyldte bogstavfelter"
          :aria-valuenow="count"
          :aria-valuemax="total"
          :aria-valuemin="0"
        >
          <span :style="{ width: `${total ? (count / total) * 100 : 0}%` }" />
        </div>
      </div>
      <div
        class="zoom-controls"
        aria-label="Zoom på krydsord"
      >
        <button
          type="button"
          aria-label="Zoom ud"
          :disabled="zoom === 1 || completionPending"
          @click="setZoom(Math.floor(zoom - 0.001))"
        >
          −
        </button>
        <span aria-live="polite">{{ zoomLabel }}</span>
        <button
          type="button"
          aria-label="Zoom ind"
          :disabled="zoom >= MAX_ZOOM || completionPending"
          @click="setZoom(Math.ceil(zoom + 0.001))"
        >
          +
        </button>
      </div>
    </div>
    <div
      class="board-frame"
      :class="{ zoomed, ['completion-' + completionStage]: completionPending }"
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
          :class="{ 'opening-obscured': opening, 'board-revealing': revealingBoard }"
          tabindex="0"
          role="group"
          :aria-label="`Krydsord, ${columns} kolonner og ${rows} rækker. ${readOnly ? (readOnlyLabel || 'Facit') + '. Vælg et felt for at se ledetråden.' : 'Vælg et felt og skriv med tastaturet.'}`"
          @keydown="onKey"
          @animationend="completionBoardAnimation"
        >
          <img
            v-for="decoration in decorations"
            :key="decoration.src"
            class="board-decoration"
            :data-explosion-last="
              explosionLast === `decoration:${decoration.src}` ? '1' : undefined
            "
            :src="decoration.src"
            :alt="decoration.alt"
            :style="{
              ...explosionStyles[`decoration:${decoration.src}`],
              gridRow: decoration.row + 1 + ' / span ' + decoration.height,
              gridColumn: decoration.col + 1 + ' / span ' + decoration.width,
              '--completion-build-delay': completionBuildDelay(
                decoration.row + (decoration.height - 1) / 2,
                decoration.col + (decoration.width - 1) / 2,
              ),
              '--completion-duration': `${completionTiming.tile}ms`,
            }"
          />
          <div
            v-for="image in imageEntries"
            :key="image.index"
            class="image-clue"
            :data-explosion-last="explosionLast === `image:${image.index}` ? '1' : undefined"
            :class="{ 'selected-image': selected === image.index, 'icon-clue': image.width === 1 }"
            :style="{
              ...explosionStyles[`image:${image.index}`],
              gridRow: image.row + 1 + ' / span ' + image.height,
              gridColumn: image.col + 1 + ' / span ' + image.width,
              '--build-delay': buildDelay(image.row, image.col),
              '--completion-build-delay': completionBuildDelay(
                image.row + (image.height - 1) / 2,
                image.col + (image.width - 1) / 2,
              ),
              '--completion-duration': `${completionTiming.tile}ms`,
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
                >{{ entries[image.index]!.clue }}</span
              >
              <span
                v-if="image.width > 1"
                class="image-zoom"
                aria-hidden="true"
                >⤢</span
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
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path :d="directions[image.index]!.path" />
              </svg>
            </button>
          </div>
          <template
            v-for="cell in cells"
            :key="cell.key"
          >
            <div
              v-if="cell.clue !== undefined"
              class="clue-group"
              :data-explosion-last="explosionLast === `clue:${cell.key}` ? '1' : undefined"
              :data-completion-last="
                openingOrder.get(cell.key) === openingTiles.length - 1 ? '1' : undefined
              "
              :style="{
                gridRow: cell.row + 1,
                gridColumn: cell.col + 1,
                ...explosionStyles[`${cell.clue !== undefined ? 'clue' : 'letter'}:${cell.key}`],
                '--build-delay': buildDelay(cell.row, cell.col),
                '--completion-build-delay': completionBuildDelay(cell.row, cell.col),
                '--completion-duration': `${completionTiming.tile}ms`,
              }"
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
                  entries[index]!.clue +
                  ', ' +
                  (entries[index]!.down ? 'lodret' : 'vandret') +
                  (directions[index]!.displaced
                    ? ', forskudt ledetråd — pilen viser første felt'
                    : '')
                "
                @click="chooseWord(index)"
              >
                <span
                  v-if="entries[index]!.iconKind === 'denmark'"
                  class="denmark-icon"
                  aria-hidden="true"
                />
                <span
                  v-else-if="entries[index]!.iconKind === 'norway'"
                  class="norway-icon"
                  aria-hidden="true"
                  ><img
                    src="/games/crossword-3/norway.svg"
                    alt=""
                /></span>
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
                ><svg
                  class="clue-direction"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path :d="directions[index]!.path" />
                </svg>
              </button>
            </div>
            <button
              v-else-if="cell.key in answerCells"
              type="button"
              class="letter-cell"
              :data-explosion-last="explosionLast === `letter:${cell.key}` ? '1' : undefined"
              :data-completion-last="
                openingOrder.get(cell.key) === openingTiles.length - 1 ? '1' : undefined
              "
              :style="{
                gridRow: cell.row + 1,
                gridColumn: cell.col + 1,
                ...explosionStyles[`${cell.clue !== undefined ? 'clue' : 'letter'}:${cell.key}`],
                '--build-delay': buildDelay(cell.row, cell.col),
                '--completion-delay': completionDelays[cell.key],
                '--completion-duration': `${completionTiming.tile}ms`,
                '--completion-build-delay': completionBuildDelay(cell.row, cell.col),
              }"
              :class="{
                'in-word': activeCells.some((item) => item.key === cell.key),
                current: cursor === cell.key,
                'correct-letter': correctCell(cell.key),
                'incorrect-letter': incorrectCell(cell.key),
                'comparison-own': !!comparisonCells[cell.key]?.entered,
                'comparison-empty':
                  !!comparisonCells[cell.key] && !comparisonCells[cell.key]?.entered,
                'comparison-wrong': !!comparisonCells[cell.key]?.wrong,
                'completion-light':
                  completionSweep && cell.key in completionDelays && !completionLit[cell.key],
              }"
              :aria-label="`Række ${cell.row + 1}, felt ${cell.col + 1}: ${letters[cell.key] || 'tomt'}${correctCell(cell.key) ? ', korrekt og låst' : incorrectCell(cell.key) ? ', forkert ved seneste tjek' : ''}${comparisonCells[cell.key] ? ', facit: ' + comparisonCells[cell.key]!.answer + (comparisonCells[cell.key]!.entered ? ', deltagerens svar: ' + comparisonCells[cell.key]!.entered : ', ikke udfyldt af deltageren') : ''}`"
              :aria-pressed="cursor === cell.key"
              @click="chooseCell(cell.key)"
              @animationend="completionCellFinished(cell.key, $event)"
            >
              <span>{{ letters[cell.key] || comparisonCells[cell.key]?.answer }}</span>
              <small
                v-if="comparisonCells[cell.key]?.wrong"
                class="comparison-answer"
                aria-hidden="true"
                >{{ comparisonCells[cell.key]!.answer }}</small
              >
            </button>
            <span
              v-else
              class="blank-cell"
              :style="{ gridRow: cell.row + 1, gridColumn: cell.col + 1 }"
              aria-hidden="true"
            />
          </template>
          <svg
            v-if="directions[selected]?.connector"
            class="clue-connector"
            :viewBox="`0 0 ${columns} ${rows}`"
            aria-hidden="true"
          >
            <path
              class="connector-halo"
              :d="directions[selected]!.connector!"
            />
            <path :d="directions[selected]!.connector!" />
          </svg>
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
      <div class="active-clue-text">
        <small
          >{{ activeEntry.down ? 'LODRET' : 'VANDRET' }} · {{ activeEntry.length }} BOGSTAVER</small
        >
        <strong>{{ activeEntry.clue }}</strong>
      </div>
      <div class="clue-navigation">
        <button
          type="button"
          aria-label="Forrige ord"
          @click="chooseWord((selected + entries.length - 1) % entries.length)"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="Næste ord"
          @click="chooseWord((selected + 1) % entries.length)"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </div>
      <button
        v-if="canBuy || canSteal || canPaidLifeline"
        class="lifelines-trigger"
        type="button"
        @click="openLifelines"
      >
        Livlinier
      </button>
    </div>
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
    <button
      v-if="redCells.length"
      class="lifelines-trigger clear-red-letters"
      type="button"
      @click="clearRedLetters"
    >
      Ryd røde bogstaver ({{ redCells.length }})
    </button>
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
          :disabled="letter !== '⌫' && rejectedLetter(cursor, letter)"
          :class="{ 'rejected-key': letter !== '⌫' && rejectedLetter(cursor, letter) }"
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
      @close="!lifelineBusy && (lifelinesOpen = false)"
    >
      <section class="lifelines-dialog">
        <header>
          <h2>Livlinier</h2>
          <AppCloseButton
            label="Luk livlinier"
            :disabled="lifelineBusy"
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
        <div
          v-if="lifelineOffer"
          class="lifeline-detail"
        >
          <h3>{{ lifelineOffer.kind === 'fifty' ? '50/50' : 'Er ordet rigtigt?' }}</h3>
          <p v-if="lifelineOffer.kind === 'word'">
            <strong>{{ lifelineOffer.answer }}</strong> ·
            {{ lifelineOffer.answer.length }} bogstaver × {{ CROSSWORD_WORD_CHECK_PRICE }} 🍌
          </p>
          <p v-else>
            Få to bogstaver at vælge mellem. Ét af dem er rigtigt. Valgmulighederne gemmes på
            feltet.
          </p>
          <template v-if="lifelineResult">
            <div
              v-if="lifelineResult.kind === 'fifty'"
              class="fifty-options"
            >
              <button
                v-for="letter in lifelineResult.options"
                :key="letter"
                type="button"
                :disabled="
                  lifelineOffer?.kind === 'fifty' && rejectedLetter(lifelineOffer.cell, letter)
                "
                :class="{
                  'rejected-key':
                    lifelineOffer?.kind === 'fifty' && rejectedLetter(lifelineOffer.cell, letter),
                }"
                @click="chooseFifty(letter)"
              >
                {{ letter }}
              </button>
            </div>
            <p
              v-else
              class="word-check-result"
              :class="{ 'word-check-wrong': !lifelineResult.correct }"
              role="status"
            >
              {{
                lifelineResult.correct ? 'Ja — ordet er rigtigt!' : 'Nej — ordet er ikke rigtigt.'
              }}
            </p>
          </template>
          <template v-else>
            <p>
              <strong>{{ lifelineOffer.price }} bananer</strong
              >{{ lifelineOffer.kind === 'word' ? ' · Du får kun ja eller nej.' : '' }}
            </p>
            <p
              v-if="lifelineError"
              role="alert"
            >
              {{ lifelineError }}
            </p>
            <button
              type="button"
              class="purchase-confirm"
              :disabled="lifelineBusy"
              @click="confirmLifeline"
            >
              {{ lifelineBusy ? 'Henter hjælp…' : `Bekræft · ${lifelineOffer.price} bananer` }}
            </button>
          </template>
          <button
            type="button"
            class="lifeline-back"
            :disabled="lifelineBusy"
            @click="lifelineOffer = null"
          >
            Tilbage til livlinier
          </button>
        </div>
        <div
          v-else
          class="lifeline-choices"
        >
          <button
            v-if="canPaidLifeline"
            class="buy-letter"
            type="button"
            :disabled="lockedCell(cursor) || !fiftyAvailable"
            @click="offerFifty"
          >
            <b>50/50</b
            ><span>{{
              lifelines?.fifty[cursor]
                ? 'Se dine to bogstaver igen · Gratis'
                : !fiftyAvailable
                  ? 'Alle tre 50/50-livlinier er brugt'
                  : `${CROSSWORD_FIFTY_PRICE} 🍌 · To bogstaver — ét er rigtigt`
            }}</span>
            <small>{{ fiftyUsed }}/{{ CROSSWORD_FIFTY_LIMIT }} brugt</small>
          </button>
          <button
            v-if="canPaidLifeline"
            class="buy-letter"
            type="button"
            :disabled="!wordFilled"
            @click="offerWordCheck"
          >
            <b>Er ordet rigtigt?</b
            ><span>{{
              cachedWordCheck
                ? 'Se dit tidligere tjek · Gratis'
                : `${wordCheckPrice} 🍌 · ${CROSSWORD_WORD_CHECK_PRICE} pr. bogstav`
            }}</span
            ><small v-if="!wordFilled">Udfyld hele ordet først</small>
          </button>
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
          {{ CROSSWORD_LETTER_PRICES[0] }} bananer og stiger med 25 for hvert køb, op til
          {{ CROSSWORD_LETTER_PRICES.at(-1) }} bananer. Købsgrænsen og prisen nulstilles for hvert
          krydsord. Købte bogstaver gemmes på din bruger og markeres grønt.
        </p>
        <p>
          {{
            dailyHelp?.available
              ? 'Grønne felter er korrekte og låst. Røde felter var forkerte ved det seneste daglige tjek. Den røde markering forsvinder, når du retter eller sletter bogstavet.'
              : firstHelpTime
                ? 'Hjælp starter ' + firstHelpTime + '.'
                : 'Hjælp starter kl. 04.00 to kalenderdage efter startdagen.'
          }}
        </p>
        <p>
          Derefter tjekkes dine gemte bogstaver igen hver dag kl. 04.00, indtil du har løst
          krydsordet.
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
.opening-obscured {
  opacity: 0;
}
.board-revealing .letter-cell,
.board-revealing .clue-group,
.board-revealing .image-clue {
  animation: crossword-arrive 0.4s cubic-bezier(0.16, 1, 0.3, 1) var(--build-delay, 0ms) both;
}
.norway-icon {
  display: grid;
  place-items: center;
  width: 100%;
}
.norway-icon img {
  display: block;
  width: 80%;
  height: auto;
}
.preview-intro {
  border: 1px solid var(--hairline);
  background: var(--surface-2);
  color: var(--text);
  border-radius: 9px;
  padding: 6px 9px;
  font-size: 11px;
  font-weight: 700;
}
@keyframes crossword-arrive {
  from {
    opacity: 0;
    transform: scale(0.75);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .board-revealing .letter-cell,
  .board-revealing .clue-group,
  .board-revealing .image-clue {
    animation: none;
  }
}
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
  background: var(--puzzle-backdrop);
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
  position: relative;
  display: grid;
  place-content: center;
  text-align: center;
  overflow: hidden;
  border: 1px solid var(--puzzle-edge);
  font-size: 24px;
  font-weight: 600;
  line-height: 1;
}
.lifeline-preview-cell.preview-clue {
  font-size: 7px;
  line-height: 1.15;
  overflow-wrap: anywhere;
  padding: 2px;
  background: var(--puzzle-clue);
}
.lifeline-preview-cell.preview-letter {
  background: var(--puzzle-field);
}
.lifeline-preview-cell.current {
  outline: 3px solid var(--puzzle-selection);
  outline-offset: -3px;
  z-index: 1;
}
.lifeline-choices {
  display: grid;
  gap: 8px;
  margin-top: 18px;
}
.lifeline-detail h3 {
  margin: 16px 0 8px;
  font-size: 19px;
}
.fifty-options {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  margin: 16px 0;
}
.fifty-options button {
  min-height: 64px;
  border: 1px solid var(--hairline);
  border-radius: 16px;
  background: var(--accent);
  color: var(--on-accent);
  font: inherit;
  font-size: 30px;
  font-weight: 800;
  cursor: pointer;
}
.lifeline-back {
  width: 100%;
  min-height: 44px;
  margin-top: 12px;
  border: 1px solid var(--hairline);
  border-radius: 14px;
  background: var(--surface-2);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
}
.lifelines-dialog p.word-check-result {
  padding: 14px;
  border-radius: 14px;
  background: light-dark(#d7efdf, #244e38);
  color: light-dark(#1d5934, #b8f0ca);
  font-weight: 750;
}
.lifelines-dialog p.word-check-wrong {
  background: light-dark(#fbe0df, #672e35);
  color: light-dark(#872e2b, #ffe0e1);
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
.crossword-page,
.lifelines-dialog {
  --puzzle-selection: light-dark(#2864bf, #3878d6);
  --puzzle-on-selection: #fff;
  --puzzle-word: color-mix(in srgb, var(--puzzle-selection) 15%, var(--surface));
  --puzzle-backdrop: light-dark(
    color-mix(in srgb, var(--surface) 92%, var(--text)),
    color-mix(in srgb, var(--surface) 72%, #000)
  );
  --puzzle-field: light-dark(var(--surface), color-mix(in srgb, var(--surface) 89%, var(--text)));
  --puzzle-clue: light-dark(
    color-mix(in srgb, var(--surface) 76%, var(--text)),
    color-mix(in srgb, var(--surface) 92%, #000)
  );
  --puzzle-edge: light-dark(
    color-mix(in srgb, var(--text) 23%, var(--surface)),
    color-mix(in srgb, var(--text) 31%, var(--surface))
  );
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
:global([data-theme='jul'] .crossword-page),
:global([data-theme='halloween'] .crossword-page),
:global([data-theme='paaske'] .crossword-page),
:global([data-theme='jul'] .lifelines-dialog),
:global([data-theme='halloween'] .lifelines-dialog),
:global([data-theme='paaske'] .lifelines-dialog) {
  --puzzle-selection: var(--accent);
  --puzzle-on-selection: var(--on-accent);
}
.crossword-page :deep(.page-heading) {
  margin-bottom: 0;
}
.completion-preview-actions {
  display: flex;
  gap: 8px;
}
.completion-preview-actions button {
  padding: 6px 10px;
  border: 1px solid var(--hairline);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: 11px;
}
.preview-label {
  border: 1px solid var(--hairline);
  border-radius: 999px;
  padding: 5px 10px;
  font-size: 11px;
  color: var(--muted);
}
.admin-clue-finder {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: 8px;
  flex: none;
}
.admin-clue-finder input,
.admin-clue-finder select {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  border: 1px solid var(--hairline);
  border-radius: 12px;
  padding: 8px 10px;
  background: var(--surface-2);
  color: var(--text);
  font: inherit;
  font-size: 16px;
}
.admin-clue-finder input::placeholder {
  color: var(--muted);
}
.admin-clue-finder input:focus-visible,
.admin-clue-finder select:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.puzzle-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex: none;
  font-size: 11px;
  color: var(--muted);
}
.puzzle-progress {
  flex: 1;
  min-width: 0;
  font-variant-numeric: tabular-nums;
  font-size: 12px;
}
.puzzle-progress strong {
  color: var(--text);
}
.correct-count {
  color: var(--success, #4ade80);
}
.puzzle-progress-track {
  height: 4px;
  margin-top: 6px;
  overflow: hidden;
  border-radius: 6px;
  background: var(--surface-2);
}
.puzzle-progress-track > span {
  display: block;
  height: 100%;
  background: var(--accent);
}
.board-frame {
  position: relative;
  flex: 1;
  min-height: 0;
  container-type: size;
  border-radius: 20px;
  background: var(--puzzle-backdrop);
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
  position: relative;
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
  border: 1px solid var(--puzzle-edge);
  border-radius: 2px;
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
.image-zoom {
  position: absolute;
  top: 4%;
  left: 4%;
  display: grid;
  place-items: center;
  width: 18%;
  aspect-ratio: 1;
  border-radius: 3px;
  background: color-mix(in srgb, var(--surface) 90%, transparent);
  color: var(--text);
  font-size: calc(100cqi / var(--columns) * 0.4);
  pointer-events: none;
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
  background: var(--puzzle-selection);
  color: var(--puzzle-on-selection);
  font-size: calc(100cqi / var(--columns) * 0.6);
  line-height: 1;
  border-radius: 0 0 0 5px;
}
.image-arrow svg,
.clue-direction {
  fill: none;
  stroke: currentColor;
  stroke-width: 2.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.image-arrow svg {
  width: 68%;
  height: 68%;
}
.clue-connector {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 3;
  pointer-events: none;
  overflow: visible;
}
.clue-connector path {
  fill: none;
  stroke: var(--puzzle-selection);
  stroke-width: 0.07;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.clue-connector .connector-halo {
  stroke: var(--surface);
  stroke-width: 0.14;
}
.image-arrow.down {
  top: auto;
  right: auto;
  bottom: 0;
  left: 0;
  border-radius: 0 5px 0 0;
}
.selected-image {
  box-shadow: inset 0 0 0 2px var(--puzzle-selection);
  outline: 2px solid var(--puzzle-selection);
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
  border: 1px solid var(--puzzle-edge);
  border-radius: 2px;
  background: var(--puzzle-field);
}
.clue-cell {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  background: var(--puzzle-clue);
  border-color: light-dark(
    color-mix(in srgb, var(--text) 48%, var(--surface)),
    color-mix(in srgb, var(--text) 18%, var(--surface))
  );
  box-shadow: inset 0 -2px 0
    light-dark(color-mix(in srgb, var(--text) 16%, transparent), rgb(0 0 0 / 20%));
  cursor: pointer;
  line-height: 1.05;
  overflow-wrap: anywhere;
  overflow: hidden;
}
.clue-cell span {
  font-size: calc(100cqi / var(--columns) * 0.15);
  font-weight: 700;
  line-height: 1.1;
  padding: calc(100cqi / var(--columns) * 0.025);
  max-width: 100%;
  box-sizing: border-box;
}
.clue-cell .clue-direction {
  width: 34%;
  height: calc(100cqi / var(--columns) * 0.27);
  min-height: 0;
  flex: none;
  align-self: flex-end;
  margin: 0 3% 2% 0;
  color: var(--text);
}
.clue-cell.selected-clue .clue-direction {
  color: var(--puzzle-selection);
}
.letter-cell {
  display: grid;
  place-items: center;
  font-size: calc(100cqi / var(--columns) * 0.62);
  line-height: 1;
  font-weight: 600;
  cursor: pointer;
  overflow: hidden;
}
.in-word {
  background: var(--puzzle-word);
  border-color: color-mix(in srgb, var(--puzzle-selection) 45%, var(--puzzle-edge));
}
.current {
  background: var(--puzzle-selection);
  color: var(--puzzle-on-selection);
  border-color: var(--puzzle-selection);
  box-shadow: inset 0 0 0 2px var(--puzzle-on-selection);
}
.selected-clue {
  border-color: var(--puzzle-selection);
  box-shadow: inset 0 0 0 1px var(--puzzle-selection);
}
.letter-cell.correct-letter,
.preview-letter.correct-letter {
  background: light-dark(#d7efdf, #244e38);
  border-color: light-dark(#529b69, #609c75);
  color: light-dark(#1d5934, #b8f0ca);
}
.letter-cell.correct-letter::after,
.preview-letter.correct-letter::after {
  content: '✓';
  position: absolute;
  right: 4%;
  bottom: 3%;
  font-size: 0.36em;
  line-height: 1;
  font-weight: 700;
  pointer-events: none;
}
.letter-cell.correct-letter.current,
.preview-letter.correct-letter.current {
  border-color: var(--puzzle-selection);
  box-shadow: inset 0 0 0 2px var(--puzzle-selection);
}
.letter-cell.incorrect-letter,
.preview-letter.incorrect-letter {
  background: light-dark(#fbe0df, #672e35);
  border-color: light-dark(#ca7774, #d7868b);
  color: light-dark(#872e2b, #ffe0e1);
}
.letter-cell.incorrect-letter.current,
.preview-letter.incorrect-letter.current {
  border-color: var(--puzzle-selection);
  box-shadow: inset 0 0 0 2px var(--puzzle-selection);
}
.letter-cell.comparison-own {
  font-weight: 900;
}
.letter-cell.comparison-own::before {
  content: '';
  position: absolute;
  top: 5%;
  left: 5%;
  width: 0.14em;
  height: 0.14em;
  border-radius: 50%;
  background: currentColor;
}
.letter-cell.comparison-empty {
  background: var(--puzzle-field);
  color: var(--muted);
  font-weight: 400;
  font-style: italic;
}
.letter-cell.comparison-empty.in-word {
  background: var(--puzzle-word);
}
.letter-cell.comparison-empty.current {
  background: var(--puzzle-selection);
  color: var(--puzzle-on-selection);
}
.letter-cell.comparison-wrong {
  grid-template-rows: 1fr 0.65fr;
  background: light-dark(#fbe0df, #672e35);
  border-color: light-dark(#ca7774, #d7868b);
  color: light-dark(#872e2b, #ffe0e1);
  font-size: calc(100cqi / var(--columns) * 0.45);
}
.letter-cell.comparison-wrong.current {
  box-shadow: inset 0 0 0 2px var(--puzzle-selection);
}
.comparison-answer {
  align-self: stretch;
  width: 100%;
  background: light-dark(#e3f2e8, #214331);
  color: light-dark(#1d5934, #b8f0ca);
  font-size: 0.65em;
  font-weight: 600;
  line-height: 1;
  text-align: center;
}
.completion-running .board-scroll {
  pointer-events: none;
}
.completion-running .clue-connector {
  visibility: hidden;
}
.completion-explode :is(.clue-group, .image-clue, .letter-cell, .board-decoration) {
  animation: completed-explode var(--explosion-duration) ease-in var(--explosion-delay) both;
}

.completion-rebuild :is(.clue-group, .image-clue, .letter-cell, .board-decoration) {
  animation: completed-form var(--completion-duration, 460ms) ease-out
    var(--completion-build-delay, 0ms) both;
}
.completion-rebuild .letter-cell.completion-light {
  animation:
    completed-form var(--completion-duration) ease-out var(--completion-build-delay) both,
    completed-cell var(--completion-duration) ease-out var(--completion-delay) both;
}
.completion-flash .crossword-board {
  animation: completed-flash 0.65s ease-out both;
}
.doomsday-board :is(.completion-rebuild, .completion-flash) .letter-cell {
  overflow: visible;
}
.doomsday-board .completion-flash .crossword-board {
  animation-duration: 1.2s;
}
.doomsday-board :is(.completion-rebuild, .completion-flash) .letter-cell::before {
  content: '';
  position: absolute;
  inset: -3px;
  padding: 3px;
  pointer-events: none;
  z-index: 1;
  background: conic-gradient(
    from 30deg,
    #baff8c,
    #22ee55,
    #087b33,
    #71ff43,
    #d5ff9b,
    #16cf4e,
    #087b33,
    #baff8c
  );
  /* The hollow centre keeps the letter and its existing green fill visible. */
  mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  mask-composite: exclude;
  clip-path: polygon(
    0% 17%,
    9% 22%,
    12% 2%,
    23% 17%,
    34% 0%,
    42% 15%,
    54% 3%,
    64% 18%,
    78% 0%,
    81% 18%,
    100% 11%,
    88% 30%,
    100% 42%,
    88% 53%,
    100% 69%,
    86% 74%,
    96% 95%,
    75% 86%,
    66% 100%,
    53% 87%,
    40% 100%,
    32% 85%,
    15% 99%,
    18% 80%,
    0% 85%,
    12% 64%,
    0% 54%,
    12% 42%,
    0% 30%
  );
  animation:
    completed-doom-ignite 160ms ease-out var(--completion-build-delay) both,
    completed-doom-fire 620ms ease-in-out var(--completion-build-delay) infinite;
}
@keyframes completed-doom-ignite {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@keyframes completed-doom-fire {
  0%,
  100% {
    transform: scale(1) rotate(-4deg);
  }
  35% {
    transform: scale(1.15, 1.25) rotate(4deg);
  }
  70% {
    transform: scale(1.05, 0.95) rotate(-2deg);
  }
}
@keyframes completed-explode {
  0% {
    opacity: 1;
    transform: scale(1);
  }
  25% {
    opacity: 1;
    transform: scale(1.3);
  }
  100% {
    opacity: 0;
    transform: translate(var(--explosion-x), var(--explosion-y)) rotate(var(--explosion-rotation))
      scale(0.05);
  }
}

@keyframes completed-form {
  0% {
    opacity: 0;
    transform: translate(var(--explosion-x), var(--explosion-y)) rotate(var(--explosion-rotation))
      scale(0.05);
  }
  75% {
    opacity: 1;
    transform: scale(1.3);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes completed-flash {
  0%,
  100% {
    filter: brightness(1) drop-shadow(0 0 0 transparent);
  }
  35% {
    filter: brightness(1.7) drop-shadow(0 0 12px #63d68e88);
  }
}
@media (prefers-reduced-motion: reduce) {
  .doomsday-board :is(.completion-rebuild, .completion-flash) .letter-cell::before {
    animation: none;
    opacity: 0;
  }
  .completion-flash .crossword-board {
    animation-duration: 1ms;
  }
  @keyframes completed-explode {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
    }
  }

  @keyframes completed-form {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
  @keyframes completed-flash {
    from {
      filter: brightness(1);
    }
    to {
      filter: brightness(1);
    }
  }
}
@keyframes completed-cell {
  from {
    background: var(--puzzle-field);
    color: var(--text);
    border-color: var(--puzzle-edge);
  }
  to {
    background: light-dark(#d7efdf, #244e38);
    color: light-dark(#1d5934, #b8f0ca);
    border-color: light-dark(#529b69, #609c75);
  }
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
.active-clue .active-clue-text {
  flex: 1;
  min-width: 0;
  padding: 5px 7px;
  text-align: left;
}
.clue-navigation {
  display: flex;
  gap: 3px;
}
.clue-navigation button {
  display: grid;
  place-items: center;
  padding: 0;
  line-height: 1;
}
.clue-navigation svg {
  display: block;
  width: 20px;
  height: 20px;
}
.active-clue small {
  display: block;
  color: var(--muted);
  font-size: 10px;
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
  width: 30px;
  height: 40px;
  font-size: 28px;
}
.active-clue .lifelines-trigger,
.clear-red-letters {
  width: auto;
  min-height: 40px;
  height: auto;
  padding: 8px 10px;
  background: var(--accent-soft);
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
}
.active-clue strong {
  overflow-wrap: anywhere;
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
.clear-red-letters {
  flex: none;
  align-self: flex-end;
  border: 0;
  border-radius: 10px;
}
.keyboard-row button.rejected-key,
.fifty-options button.rejected-key {
  color: light-dark(#940f23, #ffc2ca);
  background: light-dark(#fbdce1, #622630);
  border-color: light-dark(#bd5364, #b45b69);
  opacity: 1;
  cursor: not-allowed;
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
