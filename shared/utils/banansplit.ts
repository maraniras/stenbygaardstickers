export const SPLIT_BETS = [15, 30, 45] as const
export const SPLIT_MAX_LEVEL = 5
/** Integer arithmetic avoids accidental extra value from floating point or rounding up. */
export function splitValue(unit: number, level: number) {
  return Math.floor((unit * 19 ** level) / 10 ** level)
}
