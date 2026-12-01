import type { CrosswordState } from '../../shared/types/crossword'
import { CROSSWORD_STEAL_LIMIT } from '../../shared/utils/crossword-steals'
import { crosswordOpen } from '../../shared/utils/crossword'
import { crosswordSolution } from './crossword'

/** Copy only a saved letter, never the answer key or the friend's correctness status. */
export function stealCrosswordLetter(
  state: CrosswordState,
  name: string,
  from: string,
  cell: unknown,
  request: unknown,
  now = new Date(),
) {
  if (!crosswordOpen(state, now))
    throw createError({ statusCode: 403, statusMessage: 'Krydsordet er ikke åbnet.' })
  if (
    typeof request !== 'string' ||
    !/^[a-zA-Z0-9_-]{16,80}$/.test(request) ||
    typeof cell !== 'string' ||
    !Object.hasOwn(crosswordSolution(state.id), cell)
  )
    throw createError({ statusCode: 400, statusMessage: 'Vælg et gyldigt bogstavfelt.' })
  const subject = `u:${nameKey(name)}`
  if (nameKey(name) === nameKey(from))
    throw createError({ statusCode: 400, statusMessage: 'Vælg en anden bruger end dig selv.' })
  const steals = state.steals?.[subject] ?? []
  const help = () => ({
    used: steals.length,
    limit: CROSSWORD_STEAL_LIMIT,
    cells: steals.map((s) => s.cell),
  })
  const prior = steals.find((s) => s.id === request)
  if (prior) {
    if (prior.cell !== cell || nameKey(prior.from) !== nameKey(from))
      throw createError({
        statusCode: 409,
        statusMessage: 'Forsøget er allerede brugt til et andet felt.',
      })
    return { empty: false, cell, value: prior.value, help: help(), newly: false }
  }
  if (state.finished[subject])
    throw createError({ statusCode: 409, statusMessage: 'Du har allerede løst krydsordet.' })
  if (state.progress?.[subject]?.correctLetters?.[cell])
    throw createError({ statusCode: 409, statusMessage: 'Feltet er bekræftet korrekt og låst.' })
  if (steals.length >= CROSSWORD_STEAL_LIMIT)
    throw createError({
      statusCode: 409,
      statusMessage: 'Du har brugt alle tre bogstavtyverier i dette krydsord.',
    })
  if (steals.some((s) => s.cell === cell))
    throw createError({
      statusCode: 409,
      statusMessage: 'Du har allerede stjålet et bogstav til dette felt.',
    })
  const value = state.progress?.[`u:${nameKey(from)}`]?.letters[cell]
  if (typeof value !== 'string' || !/^[A-ZÆØÅ]$/i.test(value))
    return { empty: true, cell, help: help(), newly: false }
  const letter = value.toLocaleUpperCase('da-DK')
  const progress = ((state.progress ??= {})[subject] ??= { letters: {} })
  progress.startedAt ??= now.toISOString()
  progress.letters[cell] = letter
  if (progress.incorrectLetters) delete progress.incorrectLetters[cell]
  steals.push({ id: request, cell, from, value: letter, at: now.toISOString() })
  ;(state.steals ??= {})[subject] = steals
  return { empty: false, cell, value: letter, help: help(), newly: true }
}
