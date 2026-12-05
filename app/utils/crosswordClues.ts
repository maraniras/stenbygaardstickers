import type { CrosswordClue } from '../../shared/types/crossword'

/** Shared clue cells read across first and down last, matching their arrows. */
export function crosswordClueCells(entries: CrosswordClue[]) {
  const cells = new Map<string, number[]>()
  entries.forEach((entry, index) => {
    if (entry.image) return
    const row = entry.clueRow ?? entry.row - (entry.down ? 1 : 0)
    const col = entry.clueCol ?? entry.col - (entry.down ? 0 : 1)
    const key = `${row}:${col}`
    cells.set(key, [...(cells.get(key) || []), index])
  })
  for (const indices of cells.values())
    indices.sort((a, b) => Number(entries[a]!.down) - Number(entries[b]!.down))
  return cells
}
