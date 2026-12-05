import { CROSSWORD_IDS } from '../../../shared/utils/crosswords'
import { sortAdminCrosswords } from '../../../shared/utils/admin-crossword-order'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  setHeader(event, 'Cache-Control', 'no-store')
  const found = await userForToken(readToken(event))
  const name = found?.user.name
  const summaries = await Promise.all(
    CROSSWORD_IDS.map(async (id) => {
      const state = await readCrossword(id)
      return {
        id,
        opensAt: state.opensAt,
        hasWinner: !!state.winner,
        completed: !!(
          name &&
          (state.finished[`u:${nameKey(name)}`] ||
            (state.winner && nameKey(state.winner.name) === nameKey(name)))
        ),
      }
    }),
  )
  return sortAdminCrosswords(summaries)
})
