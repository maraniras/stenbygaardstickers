/** Display-only comparison: original participant letters are never replaced with the answer key. */
export function crosswordComparisonCells(
  letters: Record<string, string>,
  solution: Record<string, string>,
) {
  return Object.fromEntries(
    Object.entries(solution).map(([cell, answer]) => {
      const entered = letters[cell] || ''
      return [cell, { entered, answer, wrong: !!entered && entered !== answer }]
    }),
  )
}
