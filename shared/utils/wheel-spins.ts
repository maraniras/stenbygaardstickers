import type { WheelRun } from '../types/economy'

export function dailyWheelSpinLimit(day: string) {
  return ['12-24', '12-31'].includes(day.slice(5)) ? 2 : 1
}

export function usedWheelSpins(daily?: { wheel?: WheelRun | null; wheelRuns?: WheelRun[] }) {
  return daily?.wheelRuns?.length || (daily?.wheel ? 1 : 0)
}
