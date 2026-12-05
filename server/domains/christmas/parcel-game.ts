import { randomInt } from 'node:crypto'
import { parcelRewardPool } from '../../../shared/utils/parcel-rewards'
import type { ParcelGame } from '../../../shared/types/parcel-game'
import {
  advanceParcels,
  parcelCount,
  parcelView,
  rollParcel,
  takeParcel,
  parcelSchedule,
  PARCEL_ENTRY_FEE,
  PARCEL_MIN_PARTICIPANTS,
  reserveParcelOpening,
} from '../../../shared/utils/parcel-game'
import type { EconomyRecord } from '../../../shared/types/economy'
import { parcelAwards } from '../../../shared/utils/parcel-badges'
import { ensureParcelProgress } from '../../../shared/utils/parcel-progress'
import { notifyParcelTableEmpty } from './seasonal-push'

const PARCEL_CAS = `if (redis.call('HGET', KEYS[1], ARGV[1]) or '') ~= ARGV[2] then return 0 end
redis.call('HSET', KEYS[1], ARGV[1], ARGV[3]); return 1`
let localTail = Promise.resolve()
// The paid-entry campaign is isolated from the earlier unlaunched free prototype.
const PARCEL_STORE = 'parcel-games-v2'
export const parcelEntryClaim = (year: number) => `parcel-entry:${year}`
export function payParcelEntry(wallet: EconomyRecord, year: number, now = new Date()) {
  const claim = parcelEntryClaim(year)
  if (wallet.claims[claim]) return false
  if (!parcelSchedule(year, now).registrationOpen)
    throw createError({
      statusCode: 403,
      statusMessage: 'Tilmeldingen er åben fra 20. til og med 26. november.',
    })
  if (wallet.balance < PARCEL_ENTRY_FEE)
    throw createError({
      statusCode: 402,
      statusMessage: 'Du skal have 100 bananer for at tilmelde dig.',
    })
  wallet.balance -= PARCEL_ENTRY_FEE
  wallet.claims[claim] = true
  wallet.history.unshift({
    id: claim,
    amount: -PARCEL_ENTRY_FEE,
    label: `Pakkeleg ${year} · tilmelding`,
    at: now.toISOString(),
  })
  wallet.history = wallet.history.slice(0, 250)
  return true
}
export async function parcelBackup() {
  if (!redisEnabled)
    return (await useStorage('data').getItem<Record<string, ParcelGame>>(PARCEL_STORE)) ?? {}
  const [flat] = (await redis([['HGETALL', PARCEL_STORE]])) as [string[]]
  const out: Record<string, ParcelGame> = {}
  for (let i = 0; i < flat.length; i += 2) out[flat[i]!] = JSON.parse(flat[i + 1]!)
  return out
}
function randomParcelEnd(year: number) {
  // Choose the day and then a time from 12:00 to 22:00 Copenhagen winter time.
  return new Date(
    Date.parse(`${year}-12-${25 + randomInt(3)}T11:00:00Z`) + randomInt(10 * 3600) * 1000,
  ).toISOString()
}
function validParcelEnd(year: number, endsAt: string) {
  const end = Date.parse(endsAt)
  return [25, 26, 27].some((day) => {
    const noon = Date.parse(`${year}-12-${day}T11:00:00Z`)
    return end >= noon && end < noon + 10 * 3600000
  })
}
function freshParcels(year: number, names: string[]): ParcelGame {
  const { startsAt } = parcelSchedule(year)
  const endsAt = randomParcelEnd(year)
  const players = [...new Set(names)]
  return {
    year,
    startsAt,
    endsAt,
    ended: false,
    players,
    parcels: Array.from({ length: parcelCount(players.length) }, (_, i) => ({
      id: `p${i + 1}`,
      style: i % 8,
      owner: null,
      amount: [25, 50, 75, 100, 150, 250][randomInt(6)]!,
    })),
    turns: {},
    pending: {},
    events: [],
  }
}
/** Remove deactivated entrants without rerolling prizes or erasing completed winnings. */
export function excludeDeactivatedParcelPlayers(
  game: ParcelGame,
  names: string[],
  now = new Date(),
) {
  const hidden = new Set(names.map(nameKey))
  if (!game.players.some((name) => hidden.has(nameKey(name)))) return
  game.players = game.players.filter((name) => !hidden.has(nameKey(name)))
  for (const key of Object.keys(game.pending))
    if (key.startsWith('u:') && hidden.has(nameKey(key.slice(2)))) delete game.pending[key]
  if (game.ended) return
  for (const parcel of game.parcels)
    if (parcel.owner && hidden.has(nameKey(parcel.owner)) && !parcel.openedAt && !parcel.openingAt)
      parcel.owner = null
  // Before the first prize allocation, only the active entrants determine the pool size.
  if (!game.prizesAssigned && now.getTime() < Date.parse(game.startsAt))
    game.parcels = game.parcels.slice(0, parcelCount(game.players.length))
}
/** One global CAS protects ownership, all devices' daily rolls and pending choices together. */
export async function mutateParcels<T>(
  year: number,
  names: string[],
  change: (game: ParcelGame) => T,
) {
  let release = () => {}
  const previous = localTail
  if (!redisEnabled) {
    localTail = new Promise<void>((resolve) => {
      release = resolve
    })
    await previous
  }
  try {
    for (let attempt = 0; attempt < 24; attempt++) {
      const local = !redisEnabled ? await parcelBackup() : undefined
      const raw = redisEnabled
        ? ((await redis([['HGET', PARCEL_STORE, String(year)]]))[0] as string | null)
        : local?.[year]
          ? JSON.stringify(local[year])
          : ''
      const game: ParcelGame = raw ? JSON.parse(raw) : freshParcels(year, names)
      // Move ongoing campaigns into the new window once; preserve all game progress.
      if (!game.ended && !game.cancelled && !validParcelEnd(year, game.endsAt))
        game.endsAt = randomParcelEnd(year)
      // Update already-created, unstarted calendars without changing their secret end or parcels.
      if (!game.ended && !game.prizesAssigned && game.startsAt === `${year}-12-01T03:00:00.000Z`)
        game.startsAt = parcelSchedule(year).startsAt
      // A paid wallet receipt is the durable membership record, also after a lost response.
      if (!game.ended && Date.now() < Date.parse(game.endsAt)) {
        for (const name of names)
          if (!game.players.includes(name)) {
            game.players.push(name)
          }
        while (!game.prizesAssigned && game.parcels.length < parcelCount(game.players.length)) {
          game.parcels.push({
            id: `p${game.parcels.length + 1}`,
            style: game.parcels.length % 8,
            owner: null,
            amount: [25, 50, 75, 100, 150, 250][randomInt(6)]!,
          })
        }
      }
      const result = change(game)
      const next = JSON.stringify(game)
      if (next === raw) return { game, result }
      if (redisEnabled) {
        if ((await redisEval(PARCEL_CAS, [PARCEL_STORE], [String(year), raw ?? '', next])) !== 1)
          continue
      } else await useStorage('data').setItem(PARCEL_STORE, { ...local, [year]: game })
      return { game, result }
    }
    throw createError({ statusCode: 409, statusMessage: 'Bordet er optaget. Prøv igen.' })
  } finally {
    release()
  }
}
export function prepareParcelRewards(game: ParcelGame, now = new Date()) {
  if (game.prizesAssigned || now.getTime() < Date.parse(game.startsAt)) return
  if (game.players.length < PARCEL_MIN_PARTICIPANTS) {
    game.cancelled = true
    game.ended = true
    game.endsAt = game.startsAt
    game.prizesAssigned = true
    return
  }
  const pool = parcelRewardPool(game.parcels.length)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
  }
  game.parcels.forEach((p, i) => {
    p.reward = pool[i]!
    p.amount = p.reward.amount
  })
  game.prizesAssigned = true
}
/** Only an explicitly requested opening is paid. A durable reservation repairs partial failures. */
export async function settleParcelPrizes(game: ParcelGame) {
  if (!game.ended) return game
  if (game.cancelled) {
    for (const name of game.players)
      await mutateEconomy(name, (w) => {
        if (w.claims[parcelEntryClaim(game.year)])
          creditBananas(
            w,
            `parcel-refund:${game.year}`,
            100,
            'Pakkeleg aflyst · tilmelding tilbage',
            new Date(),
          )
      })
    return game
  }
  let latest = game
  for (const parcel of game.parcels) {
    if (!parcel.owner || !parcel.openingAt || parcel.openedAt) continue
    const owner = parcel.owner,
      reward = parcel.reward ?? {
        kind: 'bananas' as const,
        amount: parcel.amount,
        title: 'Banangave',
      }
    const id = `parcel-open:${game.year}:${parcel.id}`
    await mutateEconomy(owner, (w) => {
      if (w.parcelRewards?.[id]) return
      if (reward.amount > 0)
        creditBananas(
          w,
          id,
          reward.amount,
          `Pakkeleg · ${reward.title}`,
          new Date(parcel.openingAt!),
        )
      ;(w.parcelRewards ??= {})[id] = {
        year: game.year,
        parcelId: parcel.id,
        reward,
        openedAt: parcel.openingAt!,
      }
    })
    if (reward.kind === 'frame')
      await updateUser(nameKey(owner), (u) => {
        const id = `parcel-${game.year}`
        const owned = new Set([...(u.ownedFrames ?? []), ...(u.frame ? [u.frame] : [])])
        if (!owned.has(id)) {
          owned.add(id)
          if (!u.frame) u.frame = id
        }
        u.ownedFrames = [...owned]
      })
    const committed = await mutateParcels(game.year, [], (board) => {
      const p = board.parcels.find((p) => p.id === parcel.id)
      if (p?.owner === owner && p.openingAt) p.openedAt ??= p.openingAt
    })
    latest = committed.game
  }
  return latest
}
/** Preserve awards across seasons; wallet CAS also makes their banana rewards idempotent. */
export async function settleParcelAchievements(
  game: ParcelGame,
  wallets: Record<string, EconomyRecord>,
) {
  const changed: string[] = []
  let context: Awaited<ReturnType<typeof economyContext>> | undefined
  for (const name of game.players) {
    const awards = parcelAwards(game, name)
    const known = wallets[nameKey(name)]?.parcelAchievements ?? {}
    if (Object.keys(awards).every((id) => known[id as keyof typeof awards])) continue
    context ??= await economyContext()
    const { result } = await mutateEconomy(name, (wallet) => {
      const earned = (wallet.parcelAchievements ??= {})
      let added = false
      for (const [id, at] of Object.entries(awards)) {
        const key = id as keyof typeof awards
        if (!earned[key]) {
          earned[key] = at
          added = true
        }
      }
      if (added) settleEconomy(wallet, name, context!, new Date())
      return added
    })
    if (result) changed.push(name)
  }
  return changed
}

export async function parcelRequest(
  name: string | null,
  action?: {
    kind: 'roll' | 'pick' | 'enroll' | 'open'
    day?: unknown
    id?: unknown
    parcel?: unknown
  },
  onBadges?: (names: string[]) => Promise<void>,
) {
  const today = new Date()
  const month = Number(
    new Intl.DateTimeFormat('en', { timeZone: 'Europe/Copenhagen', month: 'numeric' }).format(
      today,
    ),
  )
  const year = Number(
    new Intl.DateTimeFormat('en', { timeZone: 'Europe/Copenhagen', year: 'numeric' }).format(
      new Date(),
    ),
  )
  const eventYear = month < 11 ? year - 1 : year
  const users = await listUsers()
  const inactive = users.filter((user) => user.deactivatedAt).map((user) => user.name)
  if (name && inactive.some((user) => sameName(user, name)))
    throw createError({
      statusCode: 403,
      statusMessage: 'Din bruger er deaktiveret og kan ikke deltage i pakkelegen.',
    })
  if (action?.kind === 'enroll' && name) {
    const context = await economyContext()
    await mutateEconomy(name, (wallet) => {
      settleEconomy(wallet, name, context, new Date())
      payParcelEntry(wallet, eventYear, new Date())
    })
  }
  const wallets = await allEconomyRecords()
  const names = users
    .filter(
      (u) => !u.deactivatedAt && wallets[nameKey(u.name)]?.claims[parcelEntryClaim(eventYear)],
    )
    .map((u) => u.name)
  const die = randomInt(1, 7),
    ticket = randomInt(0x1000000)
  const { game, result: events } = await mutateParcels(eventYear, names, (board) => {
    const now = new Date()
    const before = new Set(board.events.map((e) => e.id))
    excludeDeactivatedParcelPlayers(board, inactive, now)
    ensureParcelProgress(board)
    prepareParcelRewards(board, now)
    advanceParcels(board, now)
    try {
      if (action?.kind === 'open' && name)
        reserveParcelOpening(board, name, String(action.parcel), now)
      else if (action?.kind === 'roll' && name)
        rollParcel(board, name, String(action.day), String(action.id), die, ticket, now)
      else if (action?.kind === 'pick' && name) {
        if (board.ended || now.getTime() < Date.parse(board.startsAt))
          throw new Error('Pakkelegen er ikke åben.')
        // Lost-response retries of an already committed selection are harmless.
        const saved = Object.values(board.turns[`u:${name}`] ?? {})
          .flat()
          .find((t) => t.id === action.id)
        if (!saved?.parcel) {
          if (board.pending[`u:${name}`]?.id !== action.id)
            throw new Error('Dit valg er udløbet. Hent bordet igen.')
          takeParcel(board, name, String(action.parcel), now)
        }
      }
    } catch (e) {
      throw createError({ statusCode: 409, statusMessage: (e as Error).message })
    }
    return board.events.filter((e) => !before.has(e.id))
  })
  await Promise.allSettled(
    events
      .filter((e) => e.from)
      .map((e) =>
        notifyUser(
          e.from!,
          {
            title: '🎁 Din pakke er blevet stjålet!',
            body: `${e.to} snuppede pakke #${e.parcel.slice(1)} fra dig.`,
            url: '/spil/pakkeleg',
            tag: `parcel-${eventYear}-${e.id}`,
          },
          'parcels',
        ),
      ),
  )
  await notifyParcelTableEmpty(game).catch((error) =>
    console.error('Kunne ikke sende besked om tomt pakkebord', error),
  )
  const settled = await settleParcelPrizes(game)
  const awarded = await settleParcelAchievements(settled, wallets)
  if (awarded.length && onBadges) await onBadges(awarded)
  if (
    settled.ended &&
    !settled.cancelled &&
    Date.now() < Date.parse(settled.endsAt) + 14 * 86400000
  ) {
    for (const player of settled.players) {
      const notice = `parcel-end:${settled.year}`
      if (wallets[nameKey(player)]?.claims[notice]) continue
      const { result: send } = await mutateEconomy(player, (w) => {
        if (w.claims[notice]) return false
        w.claims[notice] = true
        return true
      })
      if (send) {
        const count = settled.parcels.filter((p) => p.owner === player).length
        await notifyUser(
          player,
          {
            title: '🎁 Pakkelegen er slut!',
            body: count
              ? `Du har ${count} pakker. Åbn dem på pakkelegsiden inden 14 dage.`
              : 'Se, hvem der løb med gaverne ved julebordet.',
            url: '/spil/pakkeleg',
            tag: `parcel-end-${settled.year}`,
          },
          'parcels',
        ).catch(() => {})
      }
    }
  }
  return parcelView(settled, name, new Date())
}
