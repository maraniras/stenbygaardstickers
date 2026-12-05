export const CROSSWORD_LETTER_PRICES = [25, 50, 75, 100, 125, 150, 175, 200, 225, 250] as const
export interface CrosswordLetterShop {
  bought: number
  limit: number
  nextPrice: number | null
  letters: Record<string, string>
}
