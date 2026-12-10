export const SPLIT_BETS = [30, 60, 90, 150] as const
export const SPLIT_MAX_LEVEL = 5
/** Integer arithmetic avoids accidental extra value from floating point or rounding up. */
export function splitValue(unit: number, level: number) {
  return Math.floor((unit * 19 ** level) / 10 ** level)
}
