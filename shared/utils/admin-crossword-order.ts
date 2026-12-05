import type { CrosswordId } from './crosswords'

export interface AdminCrosswordSummary {
  id: CrosswordId
  opensAt: string | null
  hasWinner: boolean
  completed: boolean
}

/** Scheduled unwon games, won but unfinished, unplanned games, then personal completions. */
export function sortAdminCrosswords<T extends AdminCrosswordSummary>(games: readonly T[]): T[] {
  const opening = (game: T) => {
    const time = game.opensAt ? Date.parse(game.opensAt) : NaN
    return Number.isFinite(time) ? time : Infinity
  }
  const priority = (game: T) =>
    game.completed ? 3 : game.hasWinner ? 1 : Number.isFinite(opening(game)) ? 0 : 2
  return [...games].sort((a, b) => {
    const finished = priority(a) - priority(b)
    if (finished) return finished
    const first = opening(a),
      second = opening(b)
    return first === second ? 0 : first - second
  })
}
