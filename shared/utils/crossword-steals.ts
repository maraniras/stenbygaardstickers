export const CROSSWORD_STEAL_LIMIT = 3
export interface CrosswordStealHelp {
  used: number
  limit: number
  cells: string[]
}
export interface CrosswordStealResult {
  empty: boolean
  cell: string
  value?: string
  help: CrosswordStealHelp
}
