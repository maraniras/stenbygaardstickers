import { createHmac, timingSafeEqual } from 'node:crypto'
import { CROSSWORD_IDS, CROSSWORDS, isCrosswordId } from '../../../shared/utils/crosswords'
import { crosswordHelpAt } from '../../../shared/utils/crossword'
import { gameDay } from '../../../shared/utils/game-day'
import { wants } from '../../../shared/utils/notify'
import { queueUserNotifications } from '../platform/notification-outbox'

const KEY = 'crossword:morning:schedule:v1'
const active = () => process.env.VERCEL_ENV === 'production' && redisEnabled
const secret = () =>
  createHmac('sha256', process.env.QSTASH_TOKEN || '')
    .update('crossword-morning-v1')
    .digest('hex')
const localHour = (now: Date) =>
  Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Copenhagen',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(now),
  )

export function crosswordMorningAuthorized(header?: string) {
  if (!active() || !process.env.QSTASH_TOKEN || !header) return false
  const actual = Buffer.from(header),
    expected = Buffer.from('Bearer ' + secret())
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/** Fixed daily schedule follows Copenhagen DST, independently of app visits at 06:00. */
export async function scheduleCrosswordMorning() {
  if (!active()) return 'development'
  if (!process.env.QSTASH_TOKEN) return 'not-configured'
  const tokenKey = secret().slice(0, 24)
  if ((await redis([['GET', KEY]]))[0] === tokenKey) return 'scheduled'
  const base = (process.env.QSTASH_URL || 'https://qstash.upstash.io').replace(/\/$/, '')
  if (!/^https:\/\/qstash(?:-[a-z0-9-]+)?\.upstash\.io$/.test(base))
    throw Error('Ugyldig QStash URL')
  await $fetch(
    `${base}/v2/schedules/https://stenbygaardstickers.vercel.app/api/cron/crossword-morning`,
    {
      method: 'POST',
      timeout: 10000,
      retry: 0,
      headers: {
        Authorization: 'Bearer ' + process.env.QSTASH_TOKEN,
        'Content-Type': 'application/json',
        'Upstash-Cron': 'CRON_TZ=Europe/Copenhagen 0 6 * * *',
        'Upstash-Schedule-Id': 'stenbygaard-crossword-morning-v1',
        'Upstash-Forward-Authorization': 'Bearer ' + secret(),
        'Upstash-Retries': '3',
        'Upstash-Timeout': '30s',
      },
      body: { version: 1 },
    },
  )
  await redis([['SET', KEY, tokenKey]])
  return 'scheduled'
}
let checking: Promise<void> | undefined
let retryAt = 0
export function checkCrosswordMorningSchedule(now = Date.now()): Promise<void> {
  if (!active() || !process.env.QSTASH_TOKEN || now < retryAt) return Promise.resolve()
  if (checking) return checking
  retryAt = now + 3600000
  checking = scheduleCrosswordMorning()
    .then(() => {})
    .catch(() => {
      retryAt = now + 60000
      console.error('Kunne ikke planlægge krydsordets morgenbesked.')
    })
    .finally(() => {
      checking = undefined
    })
  return checking
}

/** Also applied when the durable outbox retries, so a new winner cancels pending reminders. */
export async function crosswordMorningPushValid(name: string, tag: string, now = new Date()) {
  const match = /^crossword-morning:([^:]+):(\d{4}-\d{2}-\d{2}):(\d+)$/.exec(tag)
  if (!match || !isCrosswordId(match[1]) || match[2] !== gameDay(now) || localHour(now) !== 6)
    return false
  const state = await readCrossword(match[1])
  const helpAt = crosswordHelpAt(state)
  return (
    !!state.opensAt &&
    Date.parse(state.opensAt) === Number(match[3]) &&
    !state.winner &&
    !state.finished['u:' + nameKey(name)] &&
    !!helpAt &&
    Date.parse(helpAt) <= now.getTime()
  )
}

export async function deliverCrosswordMorning(now = new Date()) {
  if (!active() || !process.env.QSTASH_TOKEN || localHour(now) !== 6) return { skipped: true }
  const users = await listUsers()
  const registered = new Map(
    users.filter((u) => !u.deactivatedAt && !u.deletion).map((u) => [nameKey(u.name), u]),
  )
  const day = gameDay(now)
  let queued = 0
  for (const id of CROSSWORD_IDS) {
    const before = await readCrossword(id)
    const helpAt = crosswordHelpAt(before)
    if (!before.opensAt || before.winner || !helpAt || Date.parse(helpAt) > now.getTime()) continue
    const { state } = await mutateCrossword((current) => {
      if (current.winner || current.opensAt !== before.opensAt) return
      for (const [subject, progress] of Object.entries(current.progress ?? {})) {
        if (
          current.finished[subject] ||
          (!progress.startedAt && !Object.keys(progress.letters).length)
        )
          continue
        if (subject.startsWith('u:') && !registered.has(subject.slice(2))) continue
        // Freeze exactly the same once-per-game-day snapshot used by the board and leaderboard.
        crosswordHelp(current, subject, progress.letters, now)
      }
    }, id)
    if (state.winner || state.opensAt !== before.opensAt) continue
    const leaderboard = crosswordLeaderboard(state, users, now)
    const leader = leaderboard.players.find((player) => !player.completed)
    for (const player of leaderboard.players) {
      if (!player.name || player.completed || !registered.has(nameKey(player.name))) continue
      const current = await readCrossword(id)
      if (current.winner || current.opensAt !== state.opensAt) break
      const key = nameKey(player.name)
      const receipt = 'crossword-morning:' + id
      const tag = `crossword-morning:${id}:${day}:${Date.parse(state.opensAt!)}`
      const front = player.words === leader?.words && player.letters === leader?.letters
      await updateUser(key, (user) => {
        if (
          user.deactivatedAt ||
          user.deletion ||
          !wants(user.notify, 'crossword') ||
          !Object.values(user.devices).some((device) => device.push) ||
          (user.notifiedAt?.[receipt] && gameDay(new Date(user.notifiedAt[receipt]!)) === day)
        )
          return
        queueUserNotifications(
          user,
          [
            {
              type: 'crossword',
              message: {
                title: front ? 'Du er i front! 🧩' : 'Du halter bagefter! 🧩',
                body: `Dine gemte bogstaver i ${CROSSWORDS[id].title} er blevet tjekket. Se, hvad der er rigtigt`,
                url: id === '1' ? '/spil/krydsord' : `/spil/krydsord?id=${id}`,
                tag,
              },
            },
          ],
          now,
        )
        user.notifiedAt ??= {}
        user.notifiedAt[receipt] = now.toISOString()
      })
      // On retry, existing receipts skip requeueing while the pending outbox is still drained.
      await deliverQueuedUserNotifications(key)
      queued++
    }
  }
  return { processed: queued }
}
