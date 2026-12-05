export interface GameMenuState {
  open?: boolean
  winner?: unknown
  completed?: boolean
  opensAt?: string | null
}

/** Live, scheduled, recent winner, completed, older winner, then undated. */
export function gameMenuPriority(state: GameMenuState | null | undefined, now: number) {
  if (state?.completed) return 3
  if (state?.open && !state.winner) return 0
  if (
    !state?.open &&
    !state?.winner &&
    state?.opensAt &&
    Number.isFinite(Date.parse(state.opensAt))
  )
    return 1
  if (state?.winner) {
    const at = Date.parse((state.winner as { at?: string }).at ?? '')
    const age = now - at
    return state.open && age >= 0 && age < 7 * 86400000 ? 2 : 4
  }
  return 5
}

export function partitionGameMenu<T extends { state?: GameMenuState | null }>(
  games: readonly T[],
  now: number,
) {
  const featured: T[] = [],
    completed: T[] = [],
    available: T[] = [],
    undated: T[] = []
  for (const game of games) {
    const priority = gameMenuPriority(game.state, now)
    if (priority < 3) featured.push(game)
    else if (priority === 3) completed.push(game)
    else if (priority === 4) available.push(game)
    else undated.push(game)
  }
  return { featured, completed, available, undated }
}

export function sortGameMenu<T extends { state?: GameMenuState | null }>(
  games: readonly T[],
  now: number,
): T[] {
  return games
    .map((game, index) => ({ game, index }))
    .sort((a, b) => {
      const first = gameMenuPriority(a.game.state, now)
      const second = gameMenuPriority(b.game.state, now)
      return (
        first - second ||
        (first === 1
          ? Date.parse(a.game.state!.opensAt!) - Date.parse(b.game.state!.opensAt!)
          : first === 2 || first === 4
            ? winnerTime(b.game.state) - winnerTime(a.game.state)
            : 0) ||
        a.index - b.index
      )
    })
    .map(({ game }) => game)
}
function winnerTime(state?: GameMenuState | null) {
  const at = Date.parse((state?.winner as { at?: string } | undefined)?.at ?? '')
  return Number.isFinite(at) ? at : 0
}
