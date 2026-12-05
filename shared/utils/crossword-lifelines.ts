export const CROSSWORD_FIFTY_PRICE = 25
export const CROSSWORD_FIFTY_LIMIT = 3
export const CROSSWORD_WORD_CHECK_PRICE = 15
export interface CrosswordLifelineView {
  fifty: Record<string, string[]>
  wordChecks: { entry: number; answer: string; correct: boolean }[]
}
export type CrosswordLifelineRequest =
  | { kind: 'fifty'; cell: string; price: number }
  | { kind: 'word'; entry: number; answer: string; price: number }
export interface CrosswordLifelineResult {
  kind: 'fifty' | 'word'
  options?: string[]
  correct?: boolean
  charged: number
  help: CrosswordLifelineView
}
