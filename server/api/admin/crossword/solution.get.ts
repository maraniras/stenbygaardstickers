import { crosswordPuzzleReady } from '../../../../shared/utils/crosswords'
export default defineEventHandler((event) => {
  requireAdmin(event)
  const id = crosswordRequestId(event)
  if (!crosswordPuzzleReady(id))
    throw createError({
      statusCode: 409,
      statusMessage: 'Krydsordets ord og opsætning er ikke klar endnu.',
    })
  setHeader(event, 'Cache-Control', 'private, no-store')
  return {
    puzzle: crosswordView(freshCrossword(id), undefined, true).puzzle!,
    solution: crosswordSolution(id),
  }
})
