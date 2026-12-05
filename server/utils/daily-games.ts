import { randomInt } from 'node:crypto'
import type { EconomyRecord, DailyResponse, CityRun } from '../../shared/types/economy'
import type { EconomyContext } from './economy'
import { casinoDailyLimit } from './casino-limit'
import { boxesSeason } from '../../shared/utils/boxes'
import { wordleView } from './wordle'
import { dailyWordleAnswer } from './wordle-draw'
import { dailyWheelSpinLimit, usedWheelSpins } from '../../shared/utils/wheel-spins'

// Keep previously credited rewards readable under the current badge names.
const renamedBadgeLabels: Record<string, string> = {
  'badge:wheel-nits': 'Miv-ekspert',
  'badge:jack-dealer-bust': 'Dealeren gik over',
  'badge:continent-europa:2': 'Europafarer',
  'badge:continent-asien:3': 'Østens eventyrer',
  'badge:continent-sydamerika:2': 'Sambakonge',
  'badge:continent-oceanien:4': 'Krokodillejæger',
  'badge:birthday': 'Fødselsdagsfest',
  'badge:city-guide:4': 'Verdensrejsende',
  'badge:city-streak:3': 'Sikker kurs',
}

export function emptyCityRun(): CityRun {
  return { guesses: [], finished: false, won: false, reward: 0 }
}
export function trimGameDays(record: EconomyRecord, day: string) {
  const cutoff = Date.parse(`${day}T12:00:00Z`) - 35 * 86400_000
  for (const key of Object.keys(record.days))
    if (Date.parse(`${key}T12:00:00Z`) < cutoff) delete record.days[key]
}
export async function dailyResponse(
  record: EconomyRecord,
  day = gameDay(),
): Promise<DailyResponse> {
  const [challenge, wheelJackpot, wordleAnswer] = await Promise.all([
    dailyChallenge(day),
    dailyWheelJackpot(day),
    dailyWordleAnswer(day),
  ])
  const city = record.days[day]?.city ?? emptyCityRun()
  const wallet = publicEconomy(record)
  // Return current streaks without removing the permanent best streak.
  const previous = previousGameDay(day)
  const season = boxesSeason()
  const resetAt = nextGameReset()
  wallet.stats = {
    ...wallet.stats,
    cityStreak:
      wallet.stats.lastCityWinDay && wallet.stats.lastCityWinDay >= previous
        ? wallet.stats.cityStreak
        : 0,
    wheelStreak:
      wallet.stats.lastWheelDay && wallet.stats.lastWheelDay >= previous
        ? wallet.stats.wheelStreak
        : 0,
  }
  return {
    wordle: wordleView(record, day, wordleAnswer),
    casinoLimit: casinoDailyLimit(record),
    day,
    nextResetAt: season.active && season.endAt < resetAt ? season.endAt : resetAt,
    boxesActive: season.active,
    wallet,
    history: record.history.map((entry) =>
      renamedBadgeLabels[entry.id]
        ? { ...entry, label: `Badge · ${renamedBadgeLabels[entry.id]}` }
        : entry,
    ),
    wheelJackpot,
    city: {
      ...city,
      options: challenge.options.map((c) => ({ id: c.id, name: c.name })),
      ...(city.finished
        ? {
            answer: {
              id: challenge.answer.id,
              name: challenge.answer.name,
              countryCode: challenge.answer.id,
              country:
                new Intl.DisplayNames(['da'], { type: 'region' }).of(challenge.answer.id) ??
                challenge.answer.id,
            },
          }
        : {}),
    },
    wheel: record.days[day]?.wheel ?? null,
    wheelSpinsUsed: usedWheelSpins(record.days[day]),
    wheelSpinLimit: dailyWheelSpinLimit(day),
    boxes: record.days[day]?.boxes ?? null,
  }
}
export function applyCityGuess(
  record: EconomyRecord,
  day: string,
  choice: string,
  correct: string,
  name: string,
  context: EconomyContext,
  now = new Date(),
) {
  if (gameDay(now) !== day)
    throw createError({
      statusCode: 409,
      statusMessage: 'Et nyt spildøgn er startet. Hent dagens spil igen.',
    })
  const daily = (record.days[day] ??= {})
  const run = (daily.city ??= emptyCityRun())
  if (run.finished || run.guesses.includes(choice)) return
  run.guesses.push(choice)
  run.won = choice === correct
  run.finished = run.won || run.guesses.length >= 5
  if (run.finished) {
    if (run.won) {
      run.reward = CITY_REWARDS[run.guesses.length - 1]!
      const stats = record.stats
      stats.cityWins++
      if (run.guesses.length === 1) stats.cityFirstWins++
      if (run.guesses.length === 5) stats.cityLastWins++
      stats.cityStreak = stats.lastCityWinDay === previousGameDay(day) ? stats.cityStreak + 1 : 1
      stats.bestCityStreak = Math.max(stats.bestCityStreak, stats.cityStreak)
      stats.lastCityWinDay = day
      creditBananas(
        record,
        `city:${day}`,
        run.reward,
        `Emil er faret vild · ${run.guesses.length}. gæt`,
        now,
      )
    } else record.stats.cityStreak = 0
    settleEconomy(record, name, context, now)
  }
  trimGameDays(record, day)
}
export function applyWheelSpin(
  record: EconomyRecord,
  day: string,
  name: string,
  context: EconomyContext,
  now = new Date(),
  ticket = () => randomInt(10000),
  jackpot = 500,
  expectedSpin = 0,
) {
  if (gameDay(now) !== day)
    throw createError({
      statusCode: 409,
      statusMessage: 'Et nyt spildøgn er startet. Hent dagens spil igen.',
    })
  const daily = (record.days[day] ??= {})
  const used = usedWheelSpins(daily)
  // The expected index makes retries and simultaneous requests consume the same spin.
  if (expectedSpin < used || used >= dailyWheelSpinLimit(day)) return
  if (!Number.isInteger(expectedSpin) || expectedSpin !== used)
    throw createError({ statusCode: 409, statusMessage: 'Hent dine spins igen.' })
  const prize = wheelPrizeFor(ticket(), jackpot)
  const isJackpot = prize === jackpot
  daily.wheelRuns ??= daily.wheel ? [daily.wheel] : []
  daily.wheel = { prize, jackpot: isJackpot, jackpotAmount: jackpot }
  daily.wheelRuns.push(daily.wheel)
  const stats = record.stats
  stats.wheelSpins++
  if (stats.lastWheelDay !== day)
    stats.wheelStreak = stats.lastWheelDay === previousGameDay(day) ? stats.wheelStreak + 1 : 1
  stats.bestWheelStreak = Math.max(stats.bestWheelStreak, stats.wheelStreak)
  stats.lastWheelDay = day
  if (isJackpot) stats.wheelJackpots++
  stats.nitStreak = prize === 0 ? stats.nitStreak + 1 : 0
  stats.bestNitStreak = Math.max(stats.bestNitStreak, stats.nitStreak)
  if (prize)
    creditBananas(
      record,
      used === 0 ? `wheel:${day}` : `wheel:${day}:${used + 1}`,
      prize,
      isJackpot ? 'Lykkehjulet · jackpot!' : 'Dagens lykkehjul',
      now,
    )
  settleEconomy(record, name, context, now)
  trimGameDays(record, day)
}
