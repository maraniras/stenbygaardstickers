export const CROSSWORDS = {
  '1': {
    title: 'På Tværs #1',
    winnerPrize: 1000,
    completionPrize: 0,
    badge: 'crossword-1-winner',
    physicalPrize: true,
    profileFrame: 'original-winner',
    profileBanner: 'original-winner',
  },
  marvel: {
    title: 'På Tværs: Doomsday Special',
    winnerPrize: 500,
    completionPrize: 50,
    badge: 'crossword-marvel-winner',
    physicalPrize: false,
    profileFrame: 'doomsday-winner',
    profileBanner: 'doomsday-winner',
  },
  '2': {
    title: 'På Tværs #2',
    winnerPrize: 1000,
    completionPrize: 50,
    badge: '',
    physicalPrize: false,
    profileFrame: 'crossword-2-winner',
    profileBanner: 'crossword-2-winner',
  },
  christmas: {
    title: 'På Tværs: Jule Special',
    winnerPrize: 500,
    completionPrize: 50,
    badge: '',
    physicalPrize: false,
    profileFrame: 'crossword-christmas-winner',
    profileBanner: 'crossword-christmas-winner',
  },
  '3': {
    title: 'På Tværs #3',
    winnerPrize: 1000,
    completionPrize: 50,
    badge: '',
    physicalPrize: true,
    profileFrame: 'crossword-3-winner',
    profileBanner: 'crossword-3-winner',
  },
  '4': {
    title: 'På Tværs #4',
    winnerPrize: 1000,
    completionPrize: 50,
    badge: '',
    physicalPrize: false,
    profileFrame: 'crossword-4-winner',
    profileBanner: 'crossword-4-winner',
  },
} as const
export type CrosswordId = keyof typeof CROSSWORDS
// Integer object keys enumerate before named keys; keep the intended menu order explicit.
export const CROSSWORD_IDS: CrosswordId[] = ['1', 'marvel', '2', 'christmas', '3', '4']
/** Registered puzzles have a complete server-side layout. Opening time still gates play. */
export function crosswordPuzzleReady(id: CrosswordId = '1') {
  return isCrosswordId(id)
}
export function isCrosswordId(id: unknown): id is CrosswordId {
  return typeof id === 'string' && Object.hasOwn(CROSSWORDS, id)
}
export function crosswordDefinition(id: CrosswordId = '1') {
  return CROSSWORDS[id]
}
