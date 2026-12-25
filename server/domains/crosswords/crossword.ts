import { CROSSWORD_STEAL_LIMIT } from '../../../shared/utils/crossword-steals'
import {
  CROSSWORD_IDS,
  crosswordDefinition,
  crosswordPuzzleReady,
  type CrosswordId,
} from '../../../shared/utils/crosswords'
import {
  CROSSWORD_HELP_THRESHOLDS,
  crosswordHelpPurchaseCount,
} from '../../../shared/utils/crossword-badges'
import {
  CROSSWORD_LETTER_PRICES,
  type CrosswordLetterShop,
} from '../../../shared/utils/crossword-letters'
import type { EconomyRecord } from '../../../shared/types/economy'
import {
  recordCrosswordCompletion,
  recordUnaidedCrossword,
  canEarnUnaidedCrossword,
} from '../economy/new-achievements'
import {
  MARVEL_COLUMNS,
  MARVEL_ROWS,
  MARVEL_ENTRIES,
  MARVEL_DECORATIONS,
} from '../../data/crossword-marvel'
import type {
  CrosswordMenuItem,
  CrosswordHelp,
  CrosswordAdminProgress,
  CrosswordLeaderboard,
  CrosswordState,
  CrosswordView,
} from '../../../shared/types/crossword'
import { createHash } from 'node:crypto'
import { crosswordFiftyOptions, crosswordWordCheck } from './lifeline-rules'
import {
  CROSSWORD_FIFTY_PRICE,
  CROSSWORD_FIFTY_LIMIT,
  CROSSWORD_WORD_CHECK_PRICE,
  type CrosswordLifelineRequest,
  type CrosswordLifelineResult,
} from '../../../shared/utils/crossword-lifelines'
import {
  crosswordOpen,
  crosswordOpeningTime,
  crosswordHelpAt,
  CROSSWORD_PRIZE,
} from '../../../shared/utils/crossword'
import { gameDay, nextGameReset } from '../../../shared/utils/game-day'
import { CROSSWORD_PREVIEW, CROSSWORD_COLUMNS, CROSSWORD_ROWS } from '../../data/crossword'
import { CROSSWORD_2_COLUMNS, CROSSWORD_2_ROWS, CROSSWORD_2_ENTRIES } from '../../data/crossword-2'
import { CROSSWORD_3_COLUMNS, CROSSWORD_3_ROWS, CROSSWORD_3_ENTRIES } from '../../data/crossword-3'
import {
  CHRISTMAS_COLUMNS,
  CHRISTMAS_ROWS,
  CHRISTMAS_ENTRIES,
} from '../../data/crossword-christmas'

import { CROSSWORD_4_COLUMNS, CROSSWORD_4_ROWS, CROSSWORD_4_ENTRIES } from '../../data/crossword-4'

const STORE = 'crossword-games'
const ID = '1'
function puzzleData(id: CrosswordId = '1') {
  if (!crosswordPuzzleReady(id)) return { entries: [], columns: 0, rows: 0, decorations: undefined }
  if (id === '4')
    return {
      entries: CROSSWORD_4_ENTRIES,
      columns: CROSSWORD_4_COLUMNS,
      rows: CROSSWORD_4_ROWS,
      decorations: undefined,
    }
  if (id === '3')
    return {
      entries: CROSSWORD_3_ENTRIES,
      columns: CROSSWORD_3_COLUMNS,
      rows: CROSSWORD_3_ROWS,
      decorations: undefined,
    }
  if (id === 'christmas')
    return {
      entries: CHRISTMAS_ENTRIES,
      columns: CHRISTMAS_COLUMNS,
      rows: CHRISTMAS_ROWS,
      decorations: undefined,
    }
  if (id === '2')
    return {
      entries: CROSSWORD_2_ENTRIES,
      columns: CROSSWORD_2_COLUMNS,
      rows: CROSSWORD_2_ROWS,
      decorations: undefined,
    }
  return id === 'marvel'
    ? {
        entries: MARVEL_ENTRIES,
        columns: MARVEL_COLUMNS,
        rows: MARVEL_ROWS,
        decorations: MARVEL_DECORATIONS,
      }
    : {
        entries: CROSSWORD_PREVIEW,
        columns: CROSSWORD_COLUMNS,
        rows: CROSSWORD_ROWS,
        decorations: undefined,
      }
}
const MARVEL_REVISION = createHash('sha256')
  .update(JSON.stringify(MARVEL_ENTRIES))
  .digest('hex')
  .slice(0, 16)
const CHRISTMAS_REVISION = createHash('sha256')
  .update(JSON.stringify(CHRISTMAS_ENTRIES))
  .digest('hex')
  .slice(0, 16)
const TWO_REVISION = createHash('sha256')
  .update(JSON.stringify(CROSSWORD_2_ENTRIES))
  .digest('hex')
  .slice(0, 16)
const FOUR_REVISION = createHash('sha256')
  .update(JSON.stringify(CROSSWORD_4_ENTRIES))
  .digest('hex')
  .slice(0, 16)
const THREE_REVISION = createHash('sha256')
  .update(JSON.stringify(CROSSWORD_3_ENTRIES))
  .digest('hex')
  .slice(0, 16)
const REVISION = createHash('sha256')
  .update(JSON.stringify(CROSSWORD_PREVIEW))
  .digest('hex')
  .slice(0, 16)
const CAS = `if (redis.call('HGET', KEYS[1], ARGV[1]) or '') ~= ARGV[2] then return 0 end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[3]); return 1`
let localTail = Promise.resolve()
export function freshCrossword(id: CrosswordId = ID): CrosswordState {
  return { ...(id === '1' ? {} : { id }), opensAt: null, winner: null, finished: {}, attempts: {} }
}
async function rawCrossword(id: CrosswordId = ID) {
  if (redisEnabled) return ((await redis([['HGET', STORE, id]]))[0] as string | null) || ''
  const value = await useStorage('data').getItem<string | CrosswordState>(`${STORE}:${id}`)
  return value ? (typeof value === 'string' ? value : JSON.stringify(value)) : ''
}
export async function readCrossword(id: CrosswordId = ID): Promise<CrosswordState> {
  const raw = await rawCrossword(id)
  return raw ? JSON.parse(raw) : freshCrossword(id)
}
/** One Redis round trip for the menu; opening a menu never needs a wallet or answer key. */
export async function readCrosswordMenu(
  name?: string,
  now = new Date(),
): Promise<CrosswordMenuItem[]> {
  const states: CrosswordState[] = redisEnabled
    ? (await redis(CROSSWORD_IDS.map((id) => ['HGET', STORE, id]))).map((raw, index) =>
        raw ? JSON.parse(raw as string) : freshCrossword(CROSSWORD_IDS[index]!),
      )
    : await Promise.all(CROSSWORD_IDS.map((id) => readCrossword(id)))
  return states.map((state, index) => ({
    id: CROSSWORD_IDS[index]!,
    open: crosswordOpen({ ...state, id: CROSSWORD_IDS[index]! }, now),
    opensAt: state.opensAt,
    winner: state.winner,
    completed: !!(name && state.finished['u:' + nameKey(name)]),
  }))
}
export async function mutateCrossword<T>(
  change: (state: CrosswordState) => T,
  id: CrosswordId = ID,
) {
  let release = () => {}
  const previous = localTail
  if (!redisEnabled) {
    localTail = new Promise<void>((resolve) => {
      release = resolve
    })
    await previous
  }
  try {
    for (let attempt = 0; attempt < 24; attempt++) {
      const raw = await rawCrossword(id)
      const state: CrosswordState = raw ? JSON.parse(raw) : freshCrossword(id)
      const result = change(state)
      const next = JSON.stringify(state)
      if (next === raw) return { state, result }
      if (redisEnabled) {
        if ((await redisEval(CAS, [STORE], [id, raw, next])) !== 1) continue
      } else await useStorage('data').setItem(`${STORE}:${id}`, next)
      return { state, result }
    }
    throw createError({ statusCode: 409, statusMessage: 'Krydsordet blev opdateret. Prøv igen.' })
  } finally {
    release()
  }
}
export function crosswordView(
  state: CrosswordState,
  name?: string,
  preview = false,
  now = new Date(),
): CrosswordView {
  const id = state.id || ID
  const definition = crosswordDefinition(id)
  const puzzle = puzzleData(id)
  const open = crosswordOpen(state, now)
  const helpAt = crosswordHelpAt(state)
  return {
    id,
    title: definition.title,
    winnerPrize: definition.winnerPrize,
    completionPrize: definition.completionPrize,
    opensAt: state.opensAt,
    open,
    preview,
    winner: state.winner,
    completed: !!(name && state.finished[`u:${nameKey(name)}`]),
    ...(!preview && name && state.finished[`u:${nameKey(name)}`]
      ? { completedLetters: crosswordSolution(id) }
      : {}),
    helpAt,
    helpAvailable: !!(open && helpAt && Date.parse(helpAt) <= now.getTime()),
    ...((open || preview) && crosswordPuzzleReady(id)
      ? {
          puzzle: {
            revision:
              id === ID
                ? REVISION
                : id === '2'
                  ? TWO_REVISION
                  : id === '4'
                    ? FOUR_REVISION
                    : id === '3'
                      ? THREE_REVISION
                      : id === 'christmas'
                        ? CHRISTMAS_REVISION
                        : MARVEL_REVISION,
            columns: puzzle.columns,
            rows: puzzle.rows,
            decorations: puzzle.decorations,
            entries: puzzle.entries.map(({ answer, ...entry }) => ({
              ...entry,
              length: answer.length,
            })),
          },
        }
      : {}),
  }
}
export function crosswordLetterShop(
  record: EconomyRecord | undefined,
  id: CrosswordId,
): CrosswordLetterShop {
  const cells = record?.crosswordLetterPurchases?.[id] ?? []
  const solution = crosswordSolution(id)
  return {
    bought: cells.length,
    limit: CROSSWORD_LETTER_PRICES.length,
    nextPrice: CROSSWORD_LETTER_PRICES[cells.length] ?? null,
    letters: Object.fromEntries(cells.map((cell) => [cell, solution[cell]!])),
  }
}

/** Only the authenticated owner sees their purchased cells, and only after opening. */
export async function crosswordViewForUser(state: CrosswordState, name?: string, preview = false) {
  const view = crosswordView(state, name, preview)
  if (view.open && name && !preview) {
    const wallet = await readEconomy(name)
    view.lifelines = wallet?.crosswordLifelines?.[view.id] ?? { fifty: {}, wordChecks: [] }
    if (view.id !== '1') view.letterShop = crosswordLetterShop(wallet, view.id)
    const steals = state.steals?.[`u:${nameKey(name)}`] ?? []
    view.stealHelp = {
      used: steals.length,
      limit: CROSSWORD_STEAL_LIMIT,
      cells: steals.map((s) => s.cell),
    }
  }
  return view
}

/** Price, validation, receipt and debit are server-owned and committed atomically. */
export async function buyCrosswordLifeline(
  state: CrosswordState,
  name: string,
  input: unknown,
  now = new Date(),
): Promise<CrosswordLifelineResult> {
  const id = state.id || ID
  if (!crosswordOpen(state, now))
    throw createError({ statusCode: 403, statusMessage: 'Krydsordet er ikke åbnet.' })
  if (state.finished[`u:${nameKey(name)}`])
    throw createError({ statusCode: 409, statusMessage: 'Du har allerede løst krydsordet.' })
  if (!input || typeof input !== 'object')
    throw createError({ statusCode: 400, statusMessage: 'Vælg en livlinje.' })
  const body = input as CrosswordLifelineRequest
  const solution = crosswordSolution(id)
  let answer = '',
    expected = CROSSWORD_FIFTY_PRICE
  if (body.kind === 'fifty') {
    if (typeof body.cell !== 'string' || !Object.hasOwn(solution, body.cell))
      throw createError({ statusCode: 400, statusMessage: 'Vælg et bogstavfelt.' })
    if (state.progress?.[`u:${nameKey(name)}`]?.correctLetters?.[body.cell])
      throw createError({ statusCode: 409, statusMessage: 'Feltet er allerede bekræftet korrekt.' })
  } else if (body.kind === 'word') {
    const word = Number.isInteger(body.entry) && puzzleData(id).entries[body.entry]
    if (
      !word ||
      typeof body.answer !== 'string' ||
      body.answer.length !== word.answer.length ||
      !/^[A-ZÆØÅ]+$/i.test(body.answer)
    )
      throw createError({
        statusCode: 400,
        statusMessage: 'Udfyld hele ordet, før du tjekker det.',
      })
    answer = body.answer.toLocaleUpperCase('da-DK')
    expected = word.answer.length * CROSSWORD_WORD_CHECK_PRICE
  } else throw createError({ statusCode: 400, statusMessage: 'Vælg en gyldig livlinje.' })
  if (body.price !== expected)
    throw createError({ statusCode: 409, statusMessage: 'Bekræft den aktuelle pris på livlinjen.' })
  const { result } = await mutateEconomy(name, (wallet) => {
    if (wallet.crosswordCompletions?.[id])
      throw createError({ statusCode: 409, statusMessage: 'Du har allerede løst krydsordet.' })
    const saved = wallet.crosswordLifelines?.[id] ?? { fifty: {}, wordChecks: [] }
    const options = body.kind === 'fifty' ? saved.fifty[body.cell] : undefined
    const checked =
      body.kind === 'word'
        ? saved.wordChecks.find((c) => c.entry === body.entry && c.answer === answer)
        : undefined
    if (options || checked)
      return {
        kind: body.kind,
        ...(options ? { options } : { correct: checked!.correct }),
        charged: 0,
        help: saved,
      }
    if (body.kind === 'fifty' && Object.keys(saved.fifty).length >= CROSSWORD_FIFTY_LIMIT)
      throw createError({
        statusCode: 409,
        statusMessage: 'Du har brugt alle tre 50/50-livlinier i dette krydsord.',
      })
    if (body.kind === 'fifty' && wallet.crosswordLetterPurchases?.[id]?.includes(body.cell))
      throw createError({
        statusCode: 409,
        statusMessage: 'Du har allerede købt det rigtige bogstav.',
      })
    if (wallet.balance < expected)
      throw createError({ statusCode: 400, statusMessage: 'Du har ikke nok bananer.' })
    let response: { options?: string[]; correct?: boolean }
    let receipt: string
    if (body.kind === 'fifty') {
      const correct = solution[body.cell]!
      const pair = crosswordFiftyOptions(correct)
      saved.fifty[body.cell] = pair
      response = { options: pair }
      receipt = `fifty:${body.cell}`
    } else {
      const correct = crosswordWordCheck(puzzleData(id).entries[body.entry]!.answer, answer)
      saved.wordChecks.push({ entry: body.entry, answer, correct })
      response = { correct }
      receipt = `word:${body.entry}:${createHash('sha256').update(answer).digest('hex').slice(0, 20)}`
    }
    wallet.balance -= expected
    ;(wallet.crosswordLifelines ??= {})[id] = saved
    wallet.history.unshift({
      id: `crossword:${id}:${receipt}`,
      amount: -expected,
      label: `${crosswordDefinition(id).title} · ${body.kind === 'fifty' ? '50/50' : 'Ordtjek'}`,
      at: now.toISOString(),
    })
    wallet.history = wallet.history.slice(0, 250)
    return { kind: body.kind, ...response, charged: expected, help: saved }
  })
  return result
}

export async function buyCrosswordLetter(
  state: CrosswordState,
  name: string,
  cell: unknown,
  price: unknown,
  now = new Date(),
) {
  const id = state.id || ID
  if (id === '1')
    throw createError({
      statusCode: 403,
      statusMessage: 'Bogstavkøb er ikke tilgængeligt i På Tværs #1.',
    })
  if (!crosswordOpen(state, now))
    throw createError({ statusCode: 403, statusMessage: 'Krydsordet er ikke åbnet endnu.' })
  if (state.finished[`u:${nameKey(name)}`])
    throw createError({ statusCode: 409, statusMessage: 'Du har allerede løst krydsordet.' })
  const solution = crosswordSolution(id)
  if (typeof cell !== 'string' || !Object.hasOwn(solution, cell))
    throw createError({ statusCode: 400, statusMessage: 'Vælg et bogstavfelt.' })
  const { record } = await mutateEconomy(name, (wallet) => {
    if (wallet.crosswordCompletions?.[id])
      throw createError({ statusCode: 409, statusMessage: 'Du har allerede løst krydsordet.' })
    const cells = wallet.crosswordLetterPurchases?.[id] ?? []
    // Retrying a lost response restores the same letter without another debit.
    if (cells.includes(cell)) return
    const expected = CROSSWORD_LETTER_PRICES[cells.length]
    if (expected === undefined)
      throw createError({
        statusCode: 409,
        statusMessage: `Du har købt alle ${CROSSWORD_LETTER_PRICES.length} bogstaver i dette krydsord.`,
      })
    if (price !== expected)
      throw createError({
        statusCode: 409,
        statusMessage: 'Prisen er ændret. Hent krydsordet igen og bekræft den nye pris.',
      })
    if (wallet.balance < expected)
      throw createError({ statusCode: 400, statusMessage: 'Du har ikke nok bananer.' })
    wallet.balance -= expected
    ;(wallet.crosswordLetterPurchases ??= {})[id] = [...cells, cell]
    const bought = crosswordHelpPurchaseCount(wallet)
    CROSSWORD_HELP_THRESHOLDS.forEach((at, index) => {
      if (bought >= at) wallet.milestones[`crossword-help:${index + 1}`] ??= now.toISOString()
    })
    wallet.history.unshift({
      id: `crossword:${id}:letter:${cell}`,
      amount: -expected,
      label: `${crosswordDefinition(id).title} · bogstav ${cells.length + 1}/${CROSSWORD_LETTER_PRICES.length}`,
      at: now.toISOString(),
    })
    wallet.history = wallet.history.slice(0, 250)
  })
  return crosswordLetterShop(record, id)
}

/** Admin-only projection of saved answers; never advances a player's daily help. */
export function crosswordAdminProgress(
  state: CrosswordState,
  users: { name: string }[],
): CrosswordAdminProgress {
  if (!crosswordPuzzleReady(state.id))
    throw createError({
      statusCode: 409,
      statusMessage: 'Krydsordets ord og opsætning er ikke klar endnu.',
    })
  const solution = crosswordSolution(state.id)
  const subjects = new Map(
    [...new Set([...Object.keys(state.progress || {}), ...Object.keys(state.finished)])].map(
      (subject) => [
        createHash('sha256')
          .update('crossword:' + (state.id || ID) + ':' + subject)
          .digest('hex')
          .slice(0, 16),
        subject,
      ],
    ),
  )
  return {
    puzzle: crosswordView(state, undefined, true).puzzle!,
    totalLetters: Object.keys(solution).length,
    players: crosswordLeaderboard(state, users).players.map((player) => {
      const subject = subjects.get(player.id)!
      const letters = Object.fromEntries(
        Object.entries(state.progress?.[subject]?.letters || {})
          .filter(([cell, value]) => Object.hasOwn(solution, cell) && /^[A-ZÆØÅ]$/i.test(value))
          .map(([cell, value]) => [cell, value.toLocaleUpperCase('da-DK')]),
      )
      return {
        id: player.id,
        label: player.label,
        completed: player.completed,
        letters,
        correctLetters: Object.fromEntries(
          Object.entries(letters).filter(([cell, value]) => solution[cell] === value),
        ),
      }
    }),
  }
}

export function scheduleCrossword(state: CrosswordState, value: unknown, now = new Date()) {
  if (!crosswordPuzzleReady(state.id) && value)
    throw createError({
      statusCode: 400,
      statusMessage: 'Ordene og opsætningen skal tilføjes, før krydsordet kan åbnes.',
    })
  if (state.winner || crosswordOpen(state, now))
    throw createError({
      statusCode: 409,
      statusMessage: 'Et åbnet krydsord kan ikke planlægges om.',
    })
  let opensAt: string | null
  try {
    opensAt = crosswordOpeningTime(value)
  } catch (error) {
    throw createError({ statusCode: 400, statusMessage: (error as Error).message })
  }
  if (opensAt && Date.parse(opensAt) <= now.getTime())
    throw createError({ statusCode: 400, statusMessage: 'Vælg et tidspunkt i fremtiden.' })
  state.opensAt = opensAt
}
export function crosswordSolution(id: CrosswordId = ID) {
  return Object.fromEntries(
    puzzleData(id).entries.flatMap((entry) =>
      [...entry.answer].map((letter, i) => [
        `${entry.row + (entry.down ? i : 0)}:${entry.col + (entry.down ? 0 : i)}`,
        letter,
      ]),
    ),
  )
}

/** Save progress, but evaluate correctness only once per Danish 04:00 game day. */
export function crosswordHelp(
  state: CrosswordState,
  subject: string,
  answers: unknown,
  now = new Date(),
): CrosswordHelp {
  if (!crosswordOpen(state, now))
    throw createError({ statusCode: 403, statusMessage: 'Krydsordet er ikke åbnet endnu.' })
  if (!subject || !/^[ud]:/.test(subject))
    throw createError({ statusCode: 400, statusMessage: 'Enheden kunne ikke genkendes.' })
  if (!answers || typeof answers !== 'object' || Array.isArray(answers))
    throw createError({ statusCode: 400, statusMessage: 'Ugyldige felter.' })
  const solution = crosswordSolution(state.id)
  const entered = Object.entries(answers)
  if (
    entered.length > Object.keys(solution).length ||
    entered.some(
      ([cell, value]) =>
        !Object.hasOwn(solution, cell) || typeof value !== 'string' || !/^[A-ZÆØÅ]$/i.test(value),
    )
  )
    throw createError({ statusCode: 400, statusMessage: 'Ugyldige felter.' })
  const letters = Object.fromEntries(
    entered.map(([cell, value]) => [cell, (value as string).toLocaleUpperCase('da-DK')]),
  )
  const availableAt = crosswordHelpAt(state)
  const available = !!availableAt && Date.parse(availableAt) <= now.getTime()
  const progress = ((state.progress ??= {})[subject] ??= { letters })
  if (!progress.startedAt && (entered.length || Object.keys(progress.letters).length))
    progress.startedAt = now.toISOString()
  const completed = !!state.finished[subject]
  const day = gameDay(now)
  const rememberIncorrect = () => {
    for (const [cell, value] of Object.entries(progress.incorrectLetters ?? {})) {
      if (!Object.hasOwn(solution, cell) || value === solution[cell]) continue
      const rejected = ((progress.rejectedLetters ??= {})[cell] ??= [])
      if (!rejected.includes(value)) rejected.push(value)
    }
  }
  if (available) rememberIncorrect()
  if (
    available &&
    !completed &&
    (progress.checkedDay !== day || progress.incorrectLetters === undefined)
  ) {
    // Use the last saved progress, before applying edits received after the reset.
    progress.correctLetters = {
      ...Object.fromEntries(
        Object.entries(progress.correctLetters ?? {}).filter(
          ([cell, value]) => value === solution[cell],
        ),
      ),
      ...Object.fromEntries(
        Object.entries(progress.letters).filter(([cell, value]) => value === solution[cell]),
      ),
    }
    progress.incorrectLetters = Object.fromEntries(
      Object.entries(progress.letters).filter(
        ([cell, value]) => value !== solution[cell] && !progress.correctLetters?.[cell],
      ),
    )
    progress.checkedDay = day
    rememberIncorrect()
  }
  if (available) {
    for (const [cell, value] of Object.entries(letters)) {
      if (
        progress.rejectedLetters?.[cell]?.includes(value) &&
        progress.incorrectLetters?.[cell] !== value
      )
        delete letters[cell]
    }
    for (const [cell, value] of Object.entries(progress.incorrectLetters ?? {}))
      if (letters[cell] !== value) delete progress.incorrectLetters![cell]
  }
  // Confirmed letters remain correct, even when another device has an older local copy.
  progress.letters = { ...letters, ...(available ? progress.correctLetters : {}) }
  return {
    available,
    availableAt,
    nextAt: completed ? null : available ? nextGameReset(now) : availableAt,
    checkedDay: progress.checkedDay || null,
    correctLetters: available ? { ...progress.correctLetters } : {},
    incorrectLetters: available ? { ...progress.incorrectLetters } : {},
    rejectedLetters: available ? { ...progress.rejectedLetters } : {},
  }
}
/** Never returns individual correctness or the answer key. */
export function validateCrosswordAnswers(answers: unknown, id: CrosswordId = ID) {
  const solution = crosswordSolution(id)
  if (!answers || typeof answers !== 'object' || Array.isArray(answers))
    throw createError({ statusCode: 400, statusMessage: 'Udfyld hele krydsordet først.' })
  const values = answers as Record<string, unknown>
  if (
    Object.keys(values).length !== Object.keys(solution).length ||
    Object.keys(values).some((key) => !(key in solution)) ||
    Object.keys(solution).some(
      (key) => typeof values[key] !== 'string' || !/^[A-ZÆØÅ]$/i.test(values[key] as string),
    )
  )
    throw createError({ statusCode: 400, statusMessage: 'Udfyld alle felterne først.' })
  return Object.entries(solution).every(
    ([key, letter]) => (values[key] as string).toLocaleUpperCase('da-DK') === letter,
  )
}
export function submitCrossword(
  state: CrosswordState,
  name: string,
  answers: unknown,
  now = new Date(),
) {
  if (!crosswordOpen(state, now))
    throw createError({ statusCode: 403, statusMessage: 'Krydsordet er ikke åbnet endnu.' })
  const key = `u:${nameKey(name)}`
  if (state.finished[key]) return validateCrosswordAnswers(answers, state.id)
  if (state.attempts[key] && now.getTime() - state.attempts[key]! < 2000)
    throw createError({ statusCode: 429, statusMessage: 'Vent et øjeblik, før du prøver igen.' })
  const correct = validateCrosswordAnswers(answers, state.id)
  crosswordHelp(state, key, answers, now)
  state.attempts[key] = now.getTime()
  if (correct) {
    const finished = { name, at: now.toISOString(), lifelineBadgeEligible: true as const }
    state.finished[key] = finished
    state.winner ??= { name, at: finished.at }
  }
  return correct
}

/** Uses filled counts before help, then only the fixed daily correctness snapshot. */
export function crosswordLeaderboard(
  state: CrosswordState,
  users: { name: string; deactivatedAt?: string }[],
  now = new Date(),
): CrosswordLeaderboard {
  const wordCells = puzzleData(state.id).entries.map((entry) =>
    Array.from(
      { length: entry.answer.length },
      (_, i) => `${entry.row + (entry.down ? i : 0)}:${entry.col + (entry.down ? 0 : i)}`,
    ),
  )
  const allCells = new Set(wordCells.flat())
  const helpAt = crosswordHelpAt(state)
  const mode = helpAt && Date.parse(helpAt) <= now.getTime() ? 'correct' : 'filled'
  const solution = mode === 'correct' ? crosswordSolution(state.id) : {}
  const day = gameDay(now)
  const names = new Map(users.map((user) => [nameKey(user.name), user.name]))
  const hidden = new Set(
    users.filter((user) => user.deactivatedAt).map((user) => nameKey(user.name)),
  )
  const subjects = new Set([...Object.keys(state.progress || {}), ...Object.keys(state.finished)])
  const rows = [...subjects].flatMap((subject) => {
    if (subject.startsWith('u:') && hidden.has(subject.slice(2))) return []
    const progress = state.progress?.[subject]
    const finished = state.finished[subject]
    const entered = Object.fromEntries(
      Object.entries(progress?.letters || {})
        .filter(
          ([cell, value]) =>
            allCells.has(cell) && typeof value === 'string' && /^[A-ZÆØÅ]$/i.test(value),
        )
        .map(([cell, value]) => [cell, value.toLocaleUpperCase('da-DK')]),
    )
    const filled = new Set(Object.keys(entered))
    if (!finished && !progress?.startedAt && !filled.size) return []
    // Offline players get the same projection their next 04:00 check will produce.
    const dailyCorrect =
      progress?.checkedDay === day
        ? progress.correctLetters || {}
        : Object.fromEntries(
            Object.entries(entered).filter(([cell, value]) => solution[cell] === value),
          )
    const counted =
      mode === 'filled'
        ? filled
        : new Set([...filled].filter((cell) => dailyCorrect[cell] === entered[cell]))
    const name = subject.startsWith('u:')
      ? names.get(subject.slice(2)) || finished?.name || subject.slice(2)
      : null
    return [
      {
        id: createHash('sha256')
          .update('crossword:' + (state.id || ID) + ':' + subject)
          .digest('hex')
          .slice(0, 16),
        name,
        label: name || '',
        words: finished
          ? wordCells.length
          : wordCells.filter((cells) => cells.every((cell) => counted.has(cell))).length,
        letters: finished ? allCells.size : counted.size,
        filledWords: finished
          ? wordCells.length
          : wordCells.filter((cells) => cells.every((cell) => filled.has(cell))).length,
        filledLetters: finished ? allCells.size : filled.size,
        completed: !!finished,
        winner: !!name && !!state.winner && nameKey(name) === nameKey(state.winner.name),
        startedAt: progress?.startedAt || finished?.at || '',
        finishedAt: finished?.at || '',
      },
    ]
  })
  rows.sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id))
  let anonymous = 0
  for (const row of rows) if (!row.name) row.label = `Anonym ${++anonymous}`
  rows.sort(
    (a, b) =>
      Number(b.winner) - Number(a.winner) ||
      Number(b.completed) - Number(a.completed) ||
      (a.completed && b.completed ? a.finishedAt.localeCompare(b.finishedAt) : 0) ||
      b.words - a.words ||
      b.letters - a.letters ||
      a.startedAt.localeCompare(b.startedAt) ||
      a.id.localeCompare(b.id),
  )
  return {
    totalWords: wordCells.length,
    totalLetters: allCells.size,
    mode,
    helpAt,
    players: rows.map(({ startedAt: _started, finishedAt: _finished, ...row }) => row),
  }
}
/** Winner is committed first. This durable wallet receipt makes payment recoverable and idempotent. */
export async function settleCrosswordWinner(state: CrosswordState) {
  if (!state.winner) return false
  const winner = state.winner
  const id = state.id || ID
  const definition = crosswordDefinition(id)
  const receipt = `crossword:${id}:winner`
  const existing = await readEconomy(winner.name)
  const frameReceipt = `crossword:${id}:frame`
  const needsFrame = !!definition.profileFrame && !existing?.claims[frameReceipt]
  const bannerReceipt = `crossword:${id}:banner`
  const needsBanner = !!definition.profileBanner && !existing?.claims[bannerReceipt]
  if (existing?.claims[receipt] && existing.crosswordWins?.[id] && !needsFrame && !needsBanner)
    return false
  let frameGranted = false
  let bannerGranted = false
  if (needsFrame || needsBanner) {
    const user = await updateUser(nameKey(winner.name), (user) => {
      if (needsFrame) {
        const frame = definition.profileFrame!
        const owned = new Set([...(user.ownedFrames ?? []), ...(user.frame ? [user.frame] : [])])
        if (!owned.has(frame)) {
          owned.add(frame)
          if (!user.frame && !user.frameHidden) user.frame = frame
        }
        user.ownedFrames = [...owned]
      }
      if (needsBanner) {
        user.ownedBanners = [
          ...new Set([
            ...(user.ownedBanners ?? []),
            ...(user.banner ? [user.banner] : []),
            definition.profileBanner!,
          ]),
        ]
      }
    })
    frameGranted = needsFrame && !!user
    bannerGranted = needsBanner && !!user
  }
  const { result } = await mutateEconomy(winner.name, (wallet) => {
    const paid = creditBananas(
      wallet,
      receipt,
      id === ID ? CROSSWORD_PRIZE : definition.winnerPrize,
      definition.title + ' · første korrekte løsning',
      new Date(winner.at),
    )
    ;(wallet.crosswordWins ??= {})[id] = winner.at
    if (frameGranted) wallet.claims[frameReceipt] = true
    if (bannerGranted) wallet.claims[bannerReceipt] = true
    return paid || frameGranted || bannerGranted
  })
  return result
}

/** Retryable completion receipt: the winner never receives the runner-up amount. */
export async function settleCrosswordCompletion(state: CrosswordState, name: string) {
  const id = state.id || ID
  const definition = crosswordDefinition(id)
  const finished = state.finished[`u:${nameKey(name)}`]
  if (!finished) return false
  const receipt = `crossword:${id}:completed`
  const existing = await readEconomy(name)
  const prize =
    state.winner && nameKey(state.winner.name) === nameKey(name) ? 0 : definition.completionPrize
  const mayEarnUnaided = canEarnUnaidedCrossword(
    existing,
    id,
    finished,
    !!state.steals?.[`u:${nameKey(name)}`]?.length,
  )
  if (
    existing?.crosswordCompletions?.[id] &&
    (!prize || existing.claims[receipt]) &&
    !mayEarnUnaided
  )
    return false
  const { result } = await mutateEconomy(name, (wallet) => {
    const added = recordCrosswordCompletion(wallet, id, finished.at)
    const unaided = recordUnaidedCrossword(
      wallet,
      id,
      finished,
      !!state.steals?.[`u:${nameKey(name)}`]?.length,
    )
    const paid =
      !!prize &&
      creditBananas(
        wallet,
        receipt,
        prize,
        definition.title + ' · gennemført',
        new Date(finished.at),
      )
    return added || paid || unaided
  })
  return result
}
