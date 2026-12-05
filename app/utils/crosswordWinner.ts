export function crosswordWinnerBannerVisible(
  winner: { at: string } | null | undefined,
  now: number,
) {
  if (!winner) return false
  const age = now - Date.parse(winner.at)
  return age >= 0 && age < 7 * 24 * 60 * 60 * 1000
}
