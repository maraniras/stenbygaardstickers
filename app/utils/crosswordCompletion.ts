import type { CrosswordView } from '../../shared/types/crossword'
import { crosswordOpeningTiles } from './crosswordOpening'

export const CROSSWORD_REWARD_DELAY = 5000
/** One independently animated unit per actual field, clue group or image. */
export function crosswordExplosionPlan(keys: string[], reduced = false, random = Math.random) {
  const shuffled = [...new Set(keys)]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!]
  }
  return shuffled.map((key, index) => {
    const angle = random() * Math.PI * 2
    const distance = 14 + random() * 24
    return {
      key,
      delay: (index / Math.max(1, shuffled.length - 1)) * (reduced ? 350 : 2600),
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      rotation: (random() - 0.5) * 90,
      last: index === shuffled.length - 1,
    }
  })
}
const completionRadiusCache = new WeakMap<object, number>()
/** Physical radius keeps the wave speed constant, including across sparse areas. */
export function crosswordCompletionRadius(
  puzzle: NonNullable<CrosswordView['puzzle']>,
  row: number,
  col: number,
) {
  const y = (puzzle.rows - 1) / 2
  const x = (puzzle.columns - 1) / 2
  let radius = completionRadiusCache.get(puzzle)
  if (radius === undefined) {
    radius = Math.max(
      1,
      ...crosswordOpeningTiles(puzzle).map((t) => Math.hypot(t.row - y, t.col - x)),
    )
    completionRadiusCache.set(puzzle, radius)
  }
  return Math.min(1, Math.hypot(row - y, col - x) / radius)
}
export function crosswordCompletionTiming(reduced = false) {
  const fill = reduced ? 800 : 5200
  const tile = reduced ? 1 : 460
  const text = reduced ? 120 : 800
  return { fill, tile, text, total: fill + tile + text }
}
export function crosswordCompletionTiles(
  puzzle: NonNullable<CrosswordView['puzzle']>,
  green: Record<string, true> = {},
) {
  return crosswordOpeningTiles(puzzle).filter(
    (tile) => !tile.clue && !green[`${tile.row}:${tile.col}`],
  )
}

/** Global timer survives leaving the board; a newer submission always owns the gate. */
export function createCrosswordRewardGate(
  setActive: (active: boolean) => void,
  schedule = setTimeout,
  clear = clearTimeout,
) {
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const release = (id: number, done?: () => void) => {
    if (id !== generation) return
    clear(timer)
    timer = undefined
    setActive(false)
    done?.()
  }
  return {
    begin() {
      clear(timer)
      setActive(true)
      return ++generation
    },
    playing(id: number, duration: number, done: () => void, abandoned = () => true) {
      if (id !== generation) return
      // While mounted, only the actual title animation's completion can release rewards.
      // A backgrounded browser may pause CSS animation longer than its nominal duration.
      const fallback = () => {
        if (id !== generation) return
        if (abandoned()) release(id, done)
        else timer = schedule(fallback, 1000)
      }
      timer = schedule(fallback, duration + CROSSWORD_REWARD_DELAY + 1000)
    },
    finished(id: number, done: () => void) {
      if (id !== generation) return
      clear(timer)
      timer = schedule(() => release(id, done), CROSSWORD_REWARD_DELAY)
    },
    cancel(id: number) {
      release(id)
    },
  }
}
