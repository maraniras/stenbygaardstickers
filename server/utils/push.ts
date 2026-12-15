// Notifikationer (Web Push) til to lister: "admin" (nye indsendte stickers – slås til
// på /admin) og "all" (offentlige beskeder om nye stickers og appopdateringer).
// VAPID-nøgleparret laves automatisk første gang og gemmes i databasen, så der ikke
// skal sættes noget op på Vercel.
// Redis: "push:vapid" (JSON med nøglerne), hashen "push:subs" (admins) og "push:all"
// (alle), begge med endpoint → abonnement.
import webpush, { type PushSubscription } from 'web-push'
import { recordOperation } from './operations'

export type PushList = 'admin' | 'all'
const REDIS_KEY: Record<PushList, string> = { admin: 'push:subs', all: 'push:all' }
const LOCAL_KEY: Record<PushList, string> = { admin: 'push-subs', all: 'push-all' }

interface Vapid {
  publicKey: string
  privateKey: string
}

let vapid: Promise<Vapid> | undefined

function getVapid() {
  vapid ??= (async () => {
    if (redisEnabled) {
      const [json] = (await redis([['GET', 'push:vapid']])) as [string | null]
      if (json) return JSON.parse(json) as Vapid
      const keys = webpush.generateVAPIDKeys()
      // NX: hvis to servere laver nøgler samtidig, vinder den første
      await redis([['SET', 'push:vapid', JSON.stringify(keys), 'NX']])
      const [saved] = (await redis([['GET', 'push:vapid']])) as [string]
      return JSON.parse(saved) as Vapid
    }
    const storage = useStorage('data')
    let keys = await storage.getItem<Vapid>('push-vapid')
    if (!keys) {
      keys = webpush.generateVAPIDKeys()
      await storage.setItem('push-vapid', keys)
    }
    return keys
  })().catch((err) => {
    vapid = undefined
    throw err
  })
  return vapid
}

export async function vapidPublicKey() {
  return (await getVapid()).publicKey
}

type LocalSubs = Record<string, PushSubscription>

export async function allSubs(list: PushList): Promise<PushSubscription[]> {
  if (!redisEnabled)
    return Object.values((await useStorage('data').getItem<LocalSubs>(LOCAL_KEY[list])) ?? {})
  const [flat] = (await redis([['HVALS', REDIS_KEY[list]]])) as [string[]]
  return flat.map((s) => JSON.parse(s))
}

/** Anonymous devices have preferences too; registered users use their account preferences. */
export async function publicPushPrefs(): Promise<Record<string, NotifyPrefs>> {
  if (!redisEnabled)
    return (await useStorage('data').getItem<Record<string, NotifyPrefs>>('push-preferences')) ?? {}
  const [flat] = (await redis([['HGETALL', 'push:preferences']])) as [string[]]
  const prefs: Record<string, NotifyPrefs> = {}
  for (let i = 0; i < flat.length; i += 2) prefs[flat[i]!] = JSON.parse(flat[i + 1]!)
  return prefs
}

export async function setPublicPushPrefs(endpoint: string, changes: NotifyPrefs) {
  if (redisEnabled) {
    const [raw] = (await redis([['HGET', 'push:preferences', endpoint]])) as [string | null]
    const prefs = { ...(raw ? JSON.parse(raw) : {}), ...changes }
    await redis([['HSET', 'push:preferences', endpoint, JSON.stringify(prefs)]])
    return prefs as NotifyPrefs
  }
  const storage = useStorage('data')
  const prefs = await publicPushPrefs()
  prefs[endpoint] = { ...prefs[endpoint], ...changes }
  await storage.setItem('push-preferences', prefs)
  return prefs[endpoint]!
}

export async function addSub(list: PushList, sub: PushSubscription) {
  if (!redisEnabled) {
    const storage = useStorage('data')
    const subs = (await storage.getItem<LocalSubs>(LOCAL_KEY[list])) ?? {}
    subs[sub.endpoint] = sub
    await storage.setItem(LOCAL_KEY[list], subs)
    return
  }
  await redis([['HSET', REDIS_KEY[list], sub.endpoint, JSON.stringify(sub)]])
}

export async function removeSub(list: PushList, endpoint: string) {
  if (!redisEnabled) {
    const storage = useStorage('data')
    const subs = (await storage.getItem<LocalSubs>(LOCAL_KEY[list])) ?? {}
    delete subs[endpoint]
    await storage.setItem(LOCAL_KEY[list], subs)
    return
  }
  await redis([['HDEL', REDIS_KEY[list], endpoint]])
}

export async function hasSub(list: PushList, endpoint: string) {
  return (await allSubs(list)).some((s) => s.endpoint === endpoint)
}

export function cleanSub(body: unknown): PushSubscription {
  const b = (body ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
  if (
    typeof b.endpoint !== 'string' ||
    !b.endpoint.startsWith('https://') ||
    b.endpoint.length > 1000 ||
    typeof b.keys?.p256dh !== 'string' ||
    typeof b.keys?.auth !== 'string'
  ) {
    throw createError({ statusCode: 400, statusMessage: 'Ugyldigt abonnement' })
  }
  return { endpoint: b.endpoint, keys: { p256dh: b.keys.p256dh, auth: b.keys.auth } }
}

export interface PushMessage {
  title: string
  body: string
  url: string
  /** Samme tag erstatter en tidligere notifikation i stedet for at lægge sig ved siden af */
  tag?: string
}

/** Sender til en række abonnementer. Giver endpoints tilbage, som telefonen har opgivet. */
export async function sendPush(
  subs: PushSubscription[],
  message: PushMessage,
  options: { strict?: boolean } = {},
) {
  const gone: string[] = []
  let failed = 0
  // Fail closed: copied production subscriptions must never send from local or preview builds.
  if (import.meta.dev || process.env.VERCEL_ENV !== 'production' || !subs.length) return gone
  const keys = await getVapid()
  const payload = JSON.stringify(message)
  await Promise.allSettled(
    subs.map((sub) =>
      webpush
        .sendNotification(sub, payload, {
          vapidDetails: { subject: 'https://stenbygaardstickers.vercel.app', ...keys },
          TTL: 60 * 60 * 24,
          timeout: 5000,
        })
        .catch((err: { statusCode?: number }) => {
          if (err.statusCode === 404 || err.statusCode === 410) gone.push(sub.endpoint)
          else {
            failed++
            console.error('Notifikation fejlede', err)
          }
        }),
    ),
  )
  if (failed)
    await recordOperation(
      'Push',
      'error',
      `${failed} pushleveringer fejlede; andre enheder blev forsøgt.`,
    )
  if (failed && options.strict) throw Error('En eller flere pushleveringer skal forsøges igen')
  return gone
}

/** Sender til en liste. Abonnementer, som telefonen har opgivet, fjernes.
 *  skip: endpoints der ikke skal have den (fx brugere der har slået typen fra). */
export async function notify(list: PushList, message: PushMessage, skip?: Set<string>) {
  try {
    const gone = await sendPush(
      (await allSubs(list)).filter((s) => !skip?.has(s.endpoint)),
      message,
    )
    for (const endpoint of gone) await removeSub(list, endpoint)
  } catch (err) {
    console.error('Kunne ikke sende notifikationer', err)
  }
}

/** "Nicole og Mathias", "A, B og C" */
export function formatList(names: string[]) {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} og ${names[names.length - 1]}`
}
