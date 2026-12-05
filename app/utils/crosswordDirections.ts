import type { CrosswordClue } from '../../shared/types/crossword'

export function crosswordDirection(entry: CrosswordClue) {
  const row = entry.clueRow ?? entry.row - (entry.down ? 1 : 0)
  const col = entry.clueCol ?? entry.col - (entry.down ? 0 : 1)
  const displaced = entry.down
    ? col !== entry.col || row !== entry.row - 1
    : row !== entry.row || col !== entry.col - 1
  const path = displaced
    ? entry.down
      ? 'M4 3H12V21M7 16L12 21L17 16'
      : 'M3 4V12H21M16 7L21 12L16 17'
    : entry.down
      ? 'M12 3V21M7 16L12 21L17 16'
      : 'M3 12H21M16 7L21 12L16 17'
  if (!displaced || entry.image) return { path, displaced, connector: null }
  // Follow cell edges, ending just inside the first letter rather than over its centre.
  const x = entry.col + (entry.down ? 0.5 : 0.28)
  const y = entry.row + (entry.down ? 0.28 : 0.5)
  const connector = entry.down
    ? `M${col + 0.75} ${row + 1}V${entry.row + 0.08}H${x}V${y}M${x - 0.12} ${y - 0.12}L${x} ${y}L${x + 0.12} ${y - 0.12}`
    : `M${col + 1} ${row + 0.75}H${entry.col + 0.08}V${y}H${x}M${x - 0.12} ${y - 0.12}L${x} ${y}L${x - 0.12} ${y + 0.12}`
  return { path, displaced, connector }
}
