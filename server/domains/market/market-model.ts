import { createHash } from 'node:crypto'
import { marketOpeningChange } from './market-opening-jumps'
import { marketHours } from '../../../shared/utils/market-hours'
import type { MarketCompany } from '../../../shared/types/market'
import { marketCompanyOpened } from '../../../shared/utils/market'
import type { MarketPriceTick } from '../../../shared/utils/market-history'

type RandomState = [number, number, number, number]
interface CompanyState {
  virtualMinute?: number
  company: MarketCompany
  logPrice: number
  rng: RandomState
  regime: number
  remaining: number
  slow: number
  slowRemaining: number
  smooth: number
  slowDay: number
}
export interface MarketEngine {
  version: 1
  opensAt: string
  minute: number
  activeMinute?: number
  openingSeed?: string
  lastOpeningAt?: number
  virtualMinute: number
  common: RandomState
  companies: CompanyState[]
}
function seedState(seed: string): RandomState {
  const hash = createHash('sha256').update(seed).digest()
  return [0, 4, 8, 12].map((i) => hash.readUInt32LE(i)) as RandomState
}
const rotate = (n: number, k: number) => ((n << k) | (n >>> (32 - k))) >>> 0
function uniform(s: RandomState) {
  const result = Math.imul(rotate(Math.imul(s[1], 5), 7), 9) >>> 0
  const t = s[1] << 9
  s[2] ^= s[0]
  s[3] ^= s[1]
  s[1] ^= s[2]
  s[0] ^= s[3]
  s[2] ^= t
  s[3] = rotate(s[3], 11)
  for (let i = 0; i < 4; i++) s[i] = s[i]! >>> 0
  return (result + 0.5) / 4294967296
}
const normal = (s: RandomState) =>
  Math.sqrt(-2 * Math.log(uniform(s))) * Math.cos(2 * Math.PI * uniform(s))

/** Integrate the reference E[exp(clamp(sigma*Z))]; cached per fixed start price/risk. */
const corrections = new Map<number, number>()
export function marketNoiseCorrection(sigma: number) {
  const cached = corrections.get(sigma)
  if (cached !== undefined) return cached
  // Integrate exp(clipped noise)-1, retaining precision around expectation one.
  const n = 4096,
    step = 20 / n
  let sum = 0
  for (let i = 0; i <= n; i++) {
    const z = -10 + i * step
    const value =
      (Math.expm1(Math.max(-0.01, Math.min(0.01, sigma * z))) * Math.exp((-z * z) / 2)) /
      Math.sqrt(2 * Math.PI)
    sum += (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * value
  }
  const result = Math.log1p((sum * step) / 3)
  corrections.set(sigma, result)
  return result
}
export function createMarketEngine(
  companies: MarketCompany[],
  opensAt: string,
  seed: string,
): MarketEngine {
  if (!companies.length || !Number.isFinite(Date.parse(opensAt)))
    throw Error('Bananbørsen er ikke klargjort')
  return {
    version: 1,
    opensAt,
    minute: 0,
    activeMinute: 0,
    openingSeed: seed,
    virtualMinute: 0,
    common: seedState(`${seed}:common`),
    companies: [...companies]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((company) => ({
        company: structuredClone(company),
        logPrice: Math.log(company.initialPrice),
        rng: seedState(`${seed}:${company.id}`),
        regime: 0,
        remaining: 0,
        slow: 9,
        slowRemaining: 0,
        smooth: 0,
        slowDay: -1,
        ...(company.opensAt ? { virtualMinute: 0 } : {}),
      })),
  }
}
/** Enrol new listings without resetting any existing prices or RNG streams. */
export function syncMarketCompanies(state: MarketEngine, companies: MarketCompany[]) {
  const missing = companies.filter((c) => !state.companies.some((s) => s.company.id === c.id))
  if (!missing.length) return false
  if (!state.openingSeed) throw Error('Bananbørsens seed mangler')
  const enrolled = createMarketEngine(missing, state.opensAt, state.openingSeed)
  state.companies.push(...enrolled.companies)
  state.companies.sort((a, b) => a.company.id.localeCompare(b.company.id))
  return true
}
/** Shared smooth brakes below −25% and above +200%; latent RNG/trends remain unchanged. */
export function marketPublishedPrice(initialPrice: number, rawPrice: number) {
  const price = Math.min(2500, Math.max(Number.MIN_VALUE, rawPrice))
  const lowerThreshold = initialPrice * 0.75
  if (price < lowerThreshold)
    return lowerThreshold / (1 + Math.log(lowerThreshold) - Math.log(price))
  const ratio = price / initialPrice
  if (ratio <= 3) return price
  return initialPrice * 3 * Math.sqrt(1 + 2 * Math.log(ratio / 3))
}
export function marketEnginePrices(state: MarketEngine) {
  return Object.fromEntries(
    state.companies
      .filter((c) =>
        marketCompanyOpened(c.company, Date.parse(state.opensAt) + state.minute * 60000),
      )
      .map((c) => [
        c.company.id,
        c.virtualMinute === 0
          ? c.company.initialPrice
          : marketPublishedPrice(c.company.initialPrice, Math.exp(c.logPrice)),
      ]),
  )
}
/** Apply once before publishing the first quote of each Danish trading session. */
function applyOpening(state: MarketEngine, at: number) {
  if (at !== marketHours(at).opensAt || (state.lastOpeningAt ?? 0) >= at) return
  state.lastOpeningAt = at
  // The initial launch/first actual session keeps the configured start prices.
  if (at <= Date.parse(state.opensAt) || !state.activeMinute) return
  for (const company of state.companies) {
    if (
      !marketCompanyOpened(company.company, at) ||
      company.virtualMinute === 0 ||
      (company.company.opensAt && Date.parse(company.company.opensAt) === at)
    )
      continue
    const change = marketOpeningChange(state.openingSeed!, company.company, at)
    if (change) company.logPrice = Math.min(Math.log(2500), company.logPrice + Math.log1p(change))
  }
}
/** Same minute formula as aktiealgoritme-v1; persistent independent RNG streams, no browser seed. */
export function advanceMarketEngine(
  state: MarketEngine,
  toMinute: number,
  pauses: { from: string; to: string }[] = [],
): MarketPriceTick[] {
  if (!Number.isSafeInteger(toMinute) || toMinute < state.minute || toMinute - state.minute > 1440)
    throw Error('Ugyldigt beregningsinterval')
  const parameters = state.companies.map((c) => {
    const risk = { low: 0, medium: 1, high: 2 }[c.company.risk]
    const weight = 1 - Math.min(Math.log(c.company.initialPrice) / Math.log(25), 1)
    const sigma = ([0.012, 0.022, 0.035][risk]! / Math.sqrt(1440)) * (1 - 0.35 * weight)
    const quiet = marketNoiseCorrection(sigma),
      wild = marketNoiseCorrection(1.5 * sigma)
    return {
      risk,
      sigma,
      quiet,
      wild,
      growth:
        0.9 * quiet +
        0.1 * wild +
        Math.log(1.05) / (365 * 1440) -
        (weight * Math.log(1.05)) / (30 * 17520),
    }
  })
  const ticks: MarketPriceTick[] = []
  const base = Math.floor(Date.parse(state.opensAt) / 60000) * 60000
  const pauseMinutes = pauses.map((p) => ({
    from: Math.floor((Date.parse(p.from) - base) / 60000),
    to: Math.floor((Date.parse(p.to) - base) / 60000),
  }))
  const paused = (minute: number) => pauseMinutes.find((p) => minute >= p.from && minute < p.to)
  state.activeMinute ??= Math.ceil((state.virtualMinute * 30) / 365)
  if (!state.openingSeed) {
    state.openingSeed = createHash('sha256')
      .update(
        JSON.stringify({
          common: state.common,
          companies: state.companies.map((c) => [c.company.id, c.rng]),
        }),
      )
      .digest('hex')
    // Old engines may already have published today's opening quote. Never change it retroactively.
    const hours = marketHours(base + state.minute * 60000)
    state.lastOpeningAt ??= hours.open ? hours.opensAt : hours.lastQuoteAt - 12 * 3600000
  }
  while (state.minute < toMinute) {
    const pause = paused(state.minute)
    if (pause) {
      state.minute = Math.min(toMinute, pause.to)
      // Publish the unchanged reopening quote so snapshot timestamps and history agree.
      if (state.minute === pause.to && marketHours(base + state.minute * 60000).open)
        ticks.push({ at: base + state.minute * 60000, prices: marketEnginePrices(state) })
      continue
    }
    const hours = marketHours(base + state.minute * 60000)
    if (!hours.open) {
      state.minute = Math.min(toMinute, Math.ceil((hours.nextOpensAt - base) / 60000))
      if (marketHours(base + state.minute * 60000).open && !paused(state.minute)) {
        applyOpening(state, base + state.minute * 60000)
        ticks.push({ at: base + state.minute * 60000, prices: marketEnginePrices(state) })
      }
      continue
    }
    applyOpening(state, base + state.minute * 60000)
    const end = Math.floor(((state.activeMinute + 1) * 365) / 30)
    while (state.virtualMinute < end) {
      const common = normal(state.common)
      state.companies.forEach((c, i) => {
        if (!marketCompanyOpened(c.company, base + state.minute * 60000)) return
        const companyMinute = c.virtualMinute ?? state.virtualMinute
        const day = Math.floor(companyMinute / 17520)
        const p = parameters[i]!
        if (c.slowDay !== day) {
          if (c.slowRemaining <= 0) {
            const options = [-1, 0, 1].filter((v) => v !== c.slow)
            c.slow = options[Math.floor(uniform(c.rng) * options.length)]!
            c.slowRemaining = 7 + Math.floor(uniform(c.rng) * 22)
          }
          c.smooth += (c.slow - c.smooth) * (1 - Math.exp(-0.5))
          c.slowRemaining--
          c.slowDay = day
        }
        if (c.remaining <= 0) {
          const u = uniform(c.rng)
          c.regime = u < 0.5 ? 0 : u < 0.7 ? 1 : u < 0.9 ? 2 : 3
          c.remaining = 30 + Math.floor(uniform(c.rng) * 151)
        }
        const turbulent = c.regime === 3
        const z = Math.sqrt(0.7) * normal(c.rng) + Math.sqrt(0.3) * common
        const noise = Math.max(-0.01, Math.min(0.01, p.sigma * (turbulent ? 1.5 : 1) * z))
        const trend =
          ([0.02, 0.04, 0.07][p.risk]! / 1440) * (c.regime === 1 ? 1 : c.regime === 2 ? -1 : 0)
        const slow = (c.smooth * Math.log(1.25)) / (30 * 17520)
        const pressure = (0.02 * Math.max(c.logPrice - Math.log(250), 0) ** 2) / 1440
        c.logPrice = Math.min(
          Math.log(2500),
          c.logPrice + trend + slow - pressure + noise - (turbulent ? p.wild : p.quiet) + p.growth,
        )
        c.remaining--
        if (c.virtualMinute !== undefined) c.virtualMinute++
      })
      state.virtualMinute++
    }
    state.activeMinute++
    state.minute++
    ticks.push({
      at: Math.floor(Date.parse(state.opensAt) / 60000) * 60000 + state.minute * 60000,
      prices: marketEnginePrices(state),
    })
  }
  return ticks
}
