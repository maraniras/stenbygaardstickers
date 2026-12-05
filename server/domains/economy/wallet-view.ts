import type { EconomyRecord } from '../../../shared/types/economy'
import type { WalletResponse } from '../../../shared/types/wallet'
import { boxesSeason } from '../../../shared/utils/boxes'
import { casinoDailyLimit } from '../../utils/casino-limit'
import { dailyWheelSpinLimit, usedWheelSpins } from '../../../shared/utils/wheel-spins'
export function walletResponse(record: EconomyRecord): WalletResponse {
  const day = gameDay(),
    games = record.days[day],
    season = boxesSeason(),
    reset = nextGameReset()
  return {
    wallet: publicEconomy(record),
    history: record.history,
    day,
    nextResetAt: season.active && season.endAt < reset ? season.endAt : reset,
    casinoLimit: casinoDailyLimit(record),
    availability: {
      city: !games?.city?.finished,
      wheel: usedWheelSpins(games) < dailyWheelSpinLimit(day),
      boxes: season.active && !games?.boxes,
      wordle: !games?.wordle?.finished,
    },
  }
}
