import type { CrosswordClue } from '../../shared/types/crossword'

const iconNames: Record<string, string> = {
  denmark: 'Danmarks flag',
  norway: 'Norges flag',
  pepper: 'Peberkværn',
  cube: 'Blå terning',
  ace: 'Spillekort: es',
}

/** Stable entry indices distinguish duplicate clues and image clues without exposing answers. */
export function crosswordClueOptions(entries: CrosswordClue[], search = '') {
  const query = search.trim().toLocaleLowerCase('da')
  return entries
    .map((entry, index) => {
      const clue =
        entry.icon ??
        iconNames[entry.iconKind ?? ''] ??
        (entry.image
          ? /^se (billede|ikon)$/i.test(entry.image.alt)
            ? 'Billedledetråd'
            : entry.image.alt || 'Billedledetråd'
          : entry.clue)
      const label =
        clue +
        ' · ' +
        (entry.down ? '↓ Lodret' : '→ Vandret') +
        ' · ' +
        entry.length +
        ' bogstaver · R' +
        (entry.row + 1) +
        ', F' +
        (entry.col + 1)
      return { index, label, clue }
    })
    .filter((option) => option.label.toLocaleLowerCase('da').includes(query))
    .sort((a, b) => a.clue.localeCompare(b.clue, 'da', { numeric: true }) || a.index - b.index)
}
