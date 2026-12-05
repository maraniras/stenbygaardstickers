export function crosswordOpeningKey(id: string, owner: string) {
  return `stenbygaard-crossword-opening:${id}:${owner.normalize('NFC').toLocaleLowerCase('da-DK')}`
}

export function shouldPlayCrosswordOpening(input: {
  enabled: boolean
  preview?: boolean
  readOnly?: boolean
  completed?: boolean
  hasProgress: boolean
  seen: boolean
  reducedMotion: boolean
}) {
  return (
    input.enabled &&
    !input.preview &&
    !input.readOnly &&
    !input.completed &&
    !input.hasProgress &&
    !input.seen &&
    !input.reducedMotion
  )
}
import type { CrosswordView } from '../../shared/types/crossword'

export function crosswordOpeningTiles(puzzle: NonNullable<CrosswordView['puzzle']>) {
  const tiles = new Map<string, { row: number; col: number; clue: boolean }>()
  for (const e of puzzle.entries) {
    for (let i = 0; i < e.length; i++) {
      const row = e.row + (e.down ? i : 0),
        col = e.col + (e.down ? 0 : i)
      tiles.set(`${row}:${col}`, { row, col, clue: false })
    }
    if (!e.image) {
      const row = e.clueRow ?? e.row - (e.down ? 1 : 0)
      const col = e.clueCol ?? e.col - (e.down ? 0 : 1)
      tiles.set(`${row}:${col}`, { row, col, clue: true })
    }
  }
  const centerRow = (puzzle.rows - 1) / 2
  const centerCol = (puzzle.columns - 1) / 2
  const distance = (tile: { row: number; col: number }) =>
    (tile.row - centerRow) ** 2 + (tile.col - centerCol) ** 2
  return [...tiles.values()].sort(
    (a, b) =>
      distance(a) - distance(b) ||
      Math.atan2(a.row - centerRow, a.col - centerCol) -
        Math.atan2(b.row - centerRow, b.col - centerCol),
  )
}
