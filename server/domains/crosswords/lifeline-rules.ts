import { randomInt } from 'node:crypto'

/** Shared by real purchases and the isolated local demo. Never sent to the client. */
export function crosswordFiftyOptions(correct: string) {
  const others = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅ'].filter((letter) => letter !== correct)
  const pair = [correct, others[randomInt(others.length)]!]
  if (randomInt(2)) pair.reverse()
  return pair
}
export function crosswordWordCheck(correct: string, guess: unknown) {
  if (typeof guess !== 'string' || guess.length !== correct.length || !/^[A-ZÆØÅ]+$/i.test(guess))
    throw createError({ statusCode: 400, statusMessage: 'Udfyld hele ordet, før du tjekker det.' })
  return correct === guess.toLocaleUpperCase('da-DK')
}
