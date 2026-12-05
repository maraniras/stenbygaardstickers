import { randomUUID } from 'node:crypto'
import type { MarketSnapshot } from '../../../shared/types/market'
import { wants } from '../../../shared/utils/notify'
import { readMarketNotifications, mutateMarketNotifications } from './market-notification-state'
import { readMarketPriceHistory } from './market-history'
export const MARKET_ALERT_LIMIT = 20
export async function createMarketAlert(
  name: string,
  body: unknown,
  snapshot: MarketSnapshot,
  now = Date.now(),
) {
  const input = body as { companyId?: unknown; target?: unknown } | null
  const company = snapshot.companies.find((c) => c.id === input?.companyId)
  const target = input?.target
  if (
    !company ||
    typeof target !== 'number' ||
    !Number.isFinite(target) ||
    target <= 0 ||
    target > 1000000 ||
    Math.abs(target * 100 - Math.round(target * 100)) > 1e-7
  )
    throw createError({
      statusCode: 400,
      statusMessage: 'Vælg en gyldig kurs med højst to decimaler',
    })
  const current = snapshot.prices[company.id]
  if (!snapshot.quoteAt || !current)
    throw createError({
      statusCode: 409,
      statusMessage: 'Kursalarmer kan oprettes, når Bananbørsen er åbnet',
    })
  if (target === current)
    throw createError({
      statusCode: 400,
      statusMessage: 'Vælg en kurs over eller under den aktuelle kurs',
    })
  const alert = {
    id: randomUUID(),
    name,
    companyId: company.id,
    target,
    direction: target > current ? ('above' as const) : ('below' as const),
    createdAt: new Date(now).toISOString(),
    checkedAt: Date.parse(snapshot.quoteAt),
  }
  return mutateMarketNotifications((state) => {
    const own = Object.values(state.alarms).filter((a) => nameKey(a.name) === nameKey(name))
    if (own.length >= MARKET_ALERT_LIMIT)
      throw createError({
        statusCode: 400,
        statusMessage: 'Du kan højst have 20 kursalarmer ad gangen',
      })
    if (own.some((a) => a.companyId === alert.companyId && a.target === target && !a.triggeredAt))
      throw createError({
        statusCode: 409,
        statusMessage: 'Du har allerede en alarm ved denne kurs',
      })
    state.alarms[alert.id] = alert
    return alert
  })
}
/** Replay every retained minute, so a crossing between background polls is not missed. */
export async function captureMarketAlerts(snapshot: MarketSnapshot) {
  if (!snapshot.quoteAt) return
  const state = await readMarketNotifications()
  const watching = Object.values(state.alarms).filter((a) => !a.triggeredAt)
  if (!watching.length) return
  const from = Math.min(...watching.map((a) => a.checkedAt))
  const to = Math.min(Date.parse(snapshot.quoteAt), from + 86400000)
  if (to <= from) return
  const history = await readMarketPriceHistory(from, to, 20000)
  const points = new Map(history.map((s) => [s.id, [...s.points]]))
  if (to === Date.parse(snapshot.quoteAt))
    for (const [id, value] of Object.entries(snapshot.prices)) {
      const list = points.get(id) ?? []
      list.push({ at: to, value })
      points.set(id, list)
    }
  await mutateMarketNotifications((latest) => {
    for (const alarm of Object.values(latest.alarms)) {
      if (alarm.triggeredAt || alarm.checkedAt >= to) continue
      const hit = points
        .get(alarm.companyId)
        ?.find(
          (p) =>
            p.at > alarm.checkedAt &&
            p.at <= to &&
            (alarm.direction === 'above' ? p.value >= alarm.target : p.value <= alarm.target),
        )
      if (hit) {
        alarm.triggeredAt = new Date(hit.at).toISOString()
        alarm.triggeredPrice = hit.value
      }
      alarm.checkedAt = to
    }
  })
}
export async function deliverMarketAlerts(now = Date.now()) {
  if (process.env.VERCEL_ENV !== 'production' || !redisEnabled) return
  const pending = Object.values((await readMarketNotifications()).alarms).filter(
    (a) => a.triggeredAt,
  )
  if (!pending.length) return
  const config = await readMarketConfig()
  await Promise.all(
    pending.slice(0, 20).map(async (candidate) => {
      const token = randomUUID()
      const alarm = await mutateMarketNotifications((state) => {
        const a = state.alarms[candidate.id]
        if (!a?.triggeredAt || (a.lease && a.lease.until > now)) return null
        a.lease = { token, until: now + 60000 }
        return structuredClone(a)
      })
      if (!alarm) return
      try {
        const found = await findUser(alarm.name)
        if (!found || found.user.deactivatedAt) {
          await mutateMarketNotifications((s) => {
            delete s.alarms[alarm.id]
          })
          return
        }
        if (!wants(found.user.notify, 'market-alerts')) return
        const subs = [
          ...new Map(
            Object.values(found.user.devices)
              .flatMap((d) => (d.push ? [d.push] : []))
              .map((s) => [s.endpoint, s]),
          ).values(),
        ]
        if (!subs.length) return
        const company = config.companies.find((c) => c.id === alarm.companyId)
        const gone = await sendPush(
          subs,
          {
            title: `🔔 Kursalarm · ${company?.ticker ?? alarm.companyId}`,
            body: `${company?.name ?? alarm.companyId} nåede ${alarm.triggeredPrice!.toLocaleString('da-DK')} bananer — ${alarm.direction === 'above' ? 'over' : 'under'} din grænse på ${alarm.target.toLocaleString('da-DK')}.`,
            url: `/marked/firma/${alarm.companyId}`,
            tag: `market-alert-${alarm.id}`,
          },
          { strict: true },
        )
        if (gone.length)
          await updateUser(found.key, (u) => {
            for (const d of Object.values(u.devices))
              if (d.push && gone.includes(d.push.endpoint)) delete d.push
          })
        if (gone.length < subs.length)
          await mutateMarketNotifications((s) => {
            if (s.alarms[alarm.id]?.lease?.token === token) delete s.alarms[alarm.id]
          })
      } catch {
        await recordOperation('Kursalarmer', 'error', 'En kursalarm afventer genforsøg').catch(
          () => {},
        )
      } finally {
        await mutateMarketNotifications((s) => {
          if (s.alarms[alarm.id]?.lease?.token === token) delete s.alarms[alarm.id]!.lease
        })
      }
    }),
  )
}
let checking: Promise<void> | undefined
let nextCheck = 0
export function processMarketAlerts(snapshot: MarketSnapshot) {
  if (process.env.VERCEL_ENV !== 'production' || !redisEnabled) return Promise.resolve()
  if (checking) return checking
  if (Date.now() < nextCheck) return Promise.resolve()
  nextCheck = Date.now() + 60000
  checking = (async () => {
    await captureMarketAlerts(snapshot)
    await deliverMarketAlerts()
  })().finally(() => {
    checking = undefined
  })
  return checking
}
