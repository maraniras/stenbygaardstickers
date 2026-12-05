import { CROSSWORD_2_ENTRIES } from '../../data/crossword-2'
import { crosswordFiftyOptions, crosswordWordCheck } from '../../domains/crosswords/lifeline-rules'

export default defineEventHandler(async (event) => {
  if (!import.meta.dev) throw createError({ statusCode: 404 })
  setHeader(event, 'Cache-Control', 'private, no-store')
  const input = await readBody<{
    kind?: unknown
    cell?: unknown
    entry?: unknown
    answer?: unknown
  }>(event)
  if (input?.kind === 'word') {
    const word =
      typeof input.entry === 'number' &&
      Number.isInteger(input.entry) &&
      CROSSWORD_2_ENTRIES[input.entry]
    if (!word) throw createError({ statusCode: 400, statusMessage: 'Vælg et gyldigt ord.' })
    return { correct: crosswordWordCheck(word.answer, input.answer) }
  }
  if ((input?.kind === 'fifty' || input?.kind === 'letter') && typeof input.cell === 'string') {
    const solution = crosswordSolution('2')
    if (Object.hasOwn(solution, input.cell)) {
      const correct = solution[input.cell]!
      return input.kind === 'fifty'
        ? { options: crosswordFiftyOptions(correct) }
        : { value: correct }
    }
  }
  throw createError({ statusCode: 400, statusMessage: 'Vælg et gyldigt felt eller ord.' })
})
