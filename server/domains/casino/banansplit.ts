import { syncSplitAchievements } from './bananasplit-achievements'
import { randomInt } from 'node:crypto'
import type { EconomyRecord } from '../../../shared/types/economy'
import type {
  SplitGame,
  SplitPublic,
  SplitRequest,
  SplitResponse,
} from '../../../shared/types/banansplit'
import { SPLIT_BETS, SPLIT_MAX_LEVEL, splitValue } from '../../../shared/utils/banansplit'
import {
  checkCasinoWager,
  prepareCasinoDay,
  recordCasinoResult,
  casinoDailyLimit,
} from './casino-limit'

const fail = (message: string, statusCode = 400): never => {
  throw createError({ statusCode, statusMessage: message })
}
function transaction(record: EconomyRecord, id: string, amount: number, label: string, now: Date) {
  record.balance += amount
  record.peakBalance = Math.max(record.peakBalance, record.balance)
  record.history.unshift({ id, amount, label, at: now.toISOString() })
  record.history = record.history.slice(0, 250)
}
export function splitPublic(record: EconomyRecord): SplitPublic | null {
  const game = record.banansplit
  if (!game) return null
  return {
    id: game.id,
    sequence: game.sequence,
    revision: game.revision,
    bet: game.bet,
    unit: game.unit,
    status: game.status,
    payout: game.payout,
    bowls: game.bowls.map((bowl) => ({ ...bowl })),
    ...(game.lastAction ? { lastAction: { ...game.lastAction } } : {}),
  }
}
export function splitResponse(record: EconomyRecord, now = new Date()): SplitResponse {
  return {
    game: splitPublic(record),
    balance: record.balance,
    dailyLimit: casinoDailyLimit(record, now),
  }
}
function settleBowl(
  record: EconomyRecord,
  game: SplitGame,
  index: number,
  payout: number,
  now: Date,
) {
  const bowl = game.bowls[index]!
  bowl.status = payout ? 'cashed' : 'lost'
  bowl.payout = payout
  bowl.value = payout
  game.payout += payout
  if (payout)
    transaction(
      record,
      `banansplit:${game.id}:bowl:${index}`,
      payout,
      `Bananasplit · skål ${index + 1}, udbetaling inkl. indsats`,
      now,
    )
  recordCasinoResult(record, game.unit - payout, now)
  if (game.bowls.every((b) => b.status !== 'active')) game.status = 'finished'
  syncSplitAchievements(record)
}
export function playSplit(
  record: EconomyRecord,
  request: SplitRequest,
  now = new Date(),
  draw = () => randomInt(2),
) {
  if (typeof request?.id !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(request.id))
    fail('Ugyldig runde. Hent spillet igen.')
  const old = record.banansplit
  if (request.action === 'start') {
    if (
      !(SPLIT_BETS as readonly number[]).includes(request.bet) ||
      !(request.previous === null || typeof request.previous === 'string')
    )
      fail('Vælg en gyldig indsats.')
    if (old?.id === request.id) {
      if (old.bet !== request.bet) fail('Runden har allerede en anden indsats.', 409)
      return
    }
    if ((old?.id ?? null) !== request.previous || old?.status === 'playing')
      fail('Hent din igangværende runde igen.', 409)
    if (record.balance < request.bet) fail('Du har ikke bananer nok til den indsats.')
    checkCasinoWager(record, request.bet, now)
    const toppings = Array.from({ length: 3 }, () => Array.from({ length: SPLIT_MAX_LEVEL }, draw))
    if (toppings.some((row) => row.some((value) => value !== 0 && value !== 1)))
      throw Error('Ugyldigt toppingtræk')
    prepareCasinoDay(record, now)
    syncSplitAchievements(record)
    const unit = request.bet / 3
    record.banansplit = {
      id: request.id,
      sequence: (old?.sequence ?? 0) + 1,
      revision: 0,
      bet: request.bet,
      unit,
      payout: 0,
      status: 'playing',
      toppings,
      bowls: Array.from({ length: 3 }, () => ({
        level: 0,
        value: unit,
        payout: 0,
        status: 'active',
      })),
    }
    transaction(
      record,
      `banansplit:${request.id}:bet`,
      -request.bet,
      'Bananasplit · indsats i tre skåle',
      now,
    )
    return
  }
  if (
    request.action !== 'choose' &&
    request.action !== 'cashout' &&
    request.action !== 'cashout-all'
  )
    fail('Ugyldigt valg.')
  if (
    !Number.isSafeInteger(request.revision) ||
    request.revision < 0 ||
    (request.action !== 'cashout-all' &&
      (!Number.isInteger(request.bowl) || request.bowl < 0 || request.bowl > 2)) ||
    (request.action === 'choose' && request.choice !== 0 && request.choice !== 1)
  )
    fail('Ugyldigt valg.')
  if (!old || old.id !== request.id) fail('Runden er ændret. Hent spillet igen.', 409)
  const game = old!
  if (request.revision < game.revision) return // Duplicate decision cannot reveal or pay twice.
  if (request.revision !== game.revision) fail('Hent den seneste runde igen.', 409)
  if (request.action === 'cashout-all') {
    const bowls = game.bowls.flatMap((bowl, index) =>
      bowl.status === 'active' && bowl.level > 0 ? [index] : [],
    )
    if (game.status !== 'playing' || !bowls.length)
      fail('Der er ingen skåle klar til at blive spist.', 409)
    prepareCasinoDay(record, now)
    game.revision++
    let value = 0
    for (const index of bowls) {
      const payout = game.bowls[index]!.value
      value += payout
      settleBowl(record, game, index, payout, now)
    }
    game.lastAction = { revision: game.revision, bowl: bowls[0]!, bowls, kind: 'cashout', value }
    return
  }
  const bowl = game.bowls[request.bowl]!
  if (game.status !== 'playing' || bowl.status !== 'active')
    fail('Den skål er allerede afsluttet.', 409)
  if (request.action === 'cashout' && bowl.level === 0)
    fail('Vælg den første topping, før du indløser skålen.')
  const goodChoice = game.toppings[request.bowl]![bowl.level]!
  prepareCasinoDay(record, now)
  game.revision++
  if (request.action === 'cashout') {
    const value = bowl.value
    settleBowl(record, game, request.bowl, value, now)
    game.lastAction = { revision: game.revision, bowl: request.bowl, kind: 'cashout', value }
  } else {
    const won = request.choice === goodChoice
    if (won) {
      bowl.level++
      bowl.value = splitValue(game.unit, bowl.level)
    }
    const maximum = won && bowl.level === SPLIT_MAX_LEVEL
    const value = won ? bowl.value : 0
    if (!won || maximum) settleBowl(record, game, request.bowl, value, now)
    game.lastAction = {
      revision: game.revision,
      bowl: request.bowl,
      kind: maximum ? 'maximum' : won ? 'good' : 'rotten',
      value,
      goodChoice,
    }
  }
}
