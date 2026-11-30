import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import ts from 'typescript'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../../..')
const source = await fs.readFile(path.join(root, 'server/domains/market/market-model.ts'), 'utf8')
const hoursSource = await fs.readFile(path.join(root, 'shared/utils/market-hours.ts'), 'utf8')
const dataModule = (code) =>
  'data:text/javascript;base64,' +
  Buffer.from(
    ts.transpileModule(code, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText,
  ).toString('base64')
const hoursUrl = dataModule(hoursSource)
const baselineCode = source.replace(
  "'../../../shared/utils/market-hours'",
  JSON.stringify(hoursUrl),
)
const baseline = await import(dataModule(baselineCode))
const catalogue = await import(
  dataModule(await fs.readFile(path.join(root, 'server/data/market-companies.ts'), 'utf8'))
)
const companies = catalogue.INITIAL_MARKET_COMPANIES
const rules = {
  low: { chance: 0.05, min: 0.01, max: 0.03 },
  medium: { chance: 0.1, min: 0.03, max: 0.07 },
  high: { chance: 0.15, min: 0.05, max: 0.12 },
}

// An independent, deterministic daily draw leaves all ordinary model RNG streams unchanged.
function openingChange(seed, company, at) {
  const b = createHash('sha256').update(`opening-jump-v1:${seed}:${company.id}:${at}`).digest()
  const r = rules[company.risk]
  if ((b.readUInt32LE(0) + 0.5) / 4294967296 >= r.chance) return 0
  const amount = r.min + ((b.readUInt32LE(8) + 0.5) / 4294967296) * (r.max - r.min)
  return b[4] & 1 ? amount : -amount
}
const hook = `
function applyOpening(state, at) {
  if (at <= Date.parse(state.opensAt) || marketHours(at).opensAt !== at || state.lastOpeningAt === at) return
  state.lastOpeningAt = at
  for (const c of state.companies) {
    const delta = globalThis.__openingChange(state.openingSeed, c.company, at)
    if (!delta) continue
    const before = Math.exp(c.logPrice)
    c.logPrice = Math.min(Math.log(2500), c.logPrice + Math.log1p(delta))
    state.openingEvents.push({ at, id: c.company.id, risk: c.company.risk, requestedPercent: delta * 100, actualPercent: (Math.exp(c.logPrice) / before - 1) * 100 })
  }
}
`
globalThis.__openingChange = openingChange
let candidateCode = baselineCode + hook
const marker = '    const end = Math.floor(((state.activeMinute + 1) * 365) / 30)'
if (!candidateCode.includes(marker)) throw Error('Model changed: review experimental injection')
candidateCode = candidateCode.replace(
  marker,
  '    applyOpening(state, base + state.minute * 60000)\n' + marker,
)
const boundary = `      if (marketHours(base + state.minute * 60000).open)
        ticks.push({ at: base + state.minute * 60000, prices: marketEnginePrices(state) })`
if (!candidateCode.includes(boundary)) throw Error('Opening boundary changed: review injection')
candidateCode = candidateCode.replace(
  boundary,
  `      if (marketHours(base + state.minute * 60000).open) {
        applyOpening(state, base + state.minute * 60000)
        ticks.push({ at: base + state.minute * 60000, prices: marketEnginePrices(state) })
      }`,
)
const candidate = await import(dataModule(candidateCode))
const opensAt = '2026-12-01T07:00:00.000Z'
const start = Date.parse(opensAt)
function initialStats() {
  return Object.fromEntries(
    companies.map((c) => [
      c.id,
      {
        min: c.initialPrice,
        max: c.initialPrice,
        peak: c.initialPrice,
        maxDrawdown: 0,
        daily: [c.initialPrice],
      },
    ]),
  )
}
function record(stats, ticks, prices) {
  for (const tick of ticks)
    for (const [id, p] of Object.entries(tick.prices)) {
      const s = stats[id]
      s.min = Math.min(s.min, p)
      s.max = Math.max(s.max, p)
      s.peak = Math.max(s.peak, p)
      s.maxDrawdown = Math.min(s.maxDrawdown, (p / s.peak - 1) * 100)
    }
  for (const [id, p] of Object.entries(prices)) stats[id].daily.push(p)
}
function summary(stats, prices) {
  return companies.map((c) => ({
    id: c.id,
    name: c.name,
    ticker: c.ticker,
    risk: c.risk,
    start: c.initialPrice,
    end: prices[c.id],
    returnPercent: (prices[c.id] / c.initialPrice - 1) * 100,
    min: stats[c.id].min,
    max: stats[c.id].max,
    maxDrawdown: stats[c.id].maxDrawdown,
    daily: stats[c.id].daily.map((p) => Number(p.toPrecision(8))),
  }))
}
async function simulate(seed, days) {
  const a = baseline.createMarketEngine(companies, opensAt, seed)
  const b = candidate.createMarketEngine(companies, opensAt, seed)
  b.openingSeed = seed
  b.openingEvents = []
  const sa = initialStats(),
    sb = initialStats()
  const began = Date.now()
  for (let day = 1; day <= days; day++) {
    const ta = baseline.advanceMarketEngine(a, day * 1440)
    const tb = candidate.advanceMarketEngine(b, day * 1440)
    record(sa, ta, baseline.marketEnginePrices(a))
    record(sb, tb, candidate.marketEnginePrices(b))
    // Normal RNG and trend paths must remain identical in this paired experiment.
    if (day % 30 === 0 || day === days) {
      for (let i = 0; i < a.companies.length; i++)
        if (JSON.stringify(a.companies[i].rng) !== JSON.stringify(b.companies[i].rng))
          throw Error('Ordinary RNG diverged')
      console.log(
        JSON.stringify({
          seed,
          day,
          days,
          seconds: Math.round((Date.now() - began) / 1000),
          events: b.openingEvents.length,
        }),
      )
    }
  }
  const base = summary(sa, baseline.marketEnginePrices(a)),
    jumps = summary(sb, candidate.marketEnginePrices(b))
  return { seed, days, baseline: base, jumps, events: b.openingEvents }
}

const primary = await simulate('opening-comparison-20261130', 365)
await fs.mkdir(here, { recursive: true })
await fs.writeFile(path.join(here, 'result-primary.json'), JSON.stringify(primary))
const sensitivity = []
for (let i = 1; i <= 3; i++) sensitivity.push(await simulate(`opening-sensitivity-${i}`, 90))

// Many cheap independent opening-only trials reveal long-run effects of the event itself.
const originalHigh = rules.high
rules.high = { chance: 0.15, min: 0.04, max: 0.08 }
const softHigh = await simulate('opening-comparison-20261130', 365)
rules.high = originalHigh
const eventOnly = []
for (const risk of ['low', 'medium', 'high', 'high-soft']) {
  const actualRisk = risk === 'high-soft' ? 'high' : risk
  if (risk === 'high-soft') rules.high = { chance: 0.15, min: 0.04, max: 0.08 }
  const outcomes = []
  let events = 0,
    ups = 0,
    downs = 0
  for (let trial = 0; trial < 1000; trial++) {
    let wealth = 1
    for (let day = 1; day <= 365; day++) {
      const p = openingChange(
        `opening-only-${trial}`,
        { id: 'sample', risk: actualRisk },
        start + day * 86400000,
      )
      wealth *= 1 + p
      if (p) {
        events++
        if (p > 0) ups++
        else downs++
      }
    }
    outcomes.push((wealth - 1) * 100)
  }
  outcomes.sort((a, b) => a - b)
  eventOnly.push({
    risk,
    eventsPerYear: events / 1000,
    up: ups,
    down: downs,
    mean: outcomes.reduce((a, b) => a + b) / 1000,
    p10: outcomes[100],
    median: outcomes[500],
    p90: outcomes[900],
  })
}
rules.high = originalHigh
const result = {
  softHigh,
  created: '2026-11-30',
  modelSha256: createHash('sha256').update(source).digest('hex'),
  rules,
  opensAt,
  primary,
  sensitivity,
  eventOnly,
}
await fs.writeFile(path.join(here, 'results.json'), JSON.stringify(result))
const rows = primary.baseline.map((b, i) => {
  const j = primary.jumps[i]
  return {
    ticker: b.ticker,
    risk: b.risk,
    start: b.start,
    baselineReturn: b.returnPercent,
    jumpReturn: j.returnPercent,
    differencePP: j.returnPercent - b.returnPercent,
    baselineMin: b.min,
    jumpMin: j.min,
    baselineMax: b.max,
    jumpMax: j.max,
    baselineDrawdown: b.maxDrawdown,
    jumpDrawdown: j.maxDrawdown,
    events: primary.events.filter((e) => e.id === b.id).length,
  }
})
await fs.writeFile(
  path.join(here, 'comparison.csv'),
  '\uFEFF' +
    Object.keys(rows[0]).join(';') +
    '\n' +
    rows
      .map((r) =>
        Object.values(r)
          .map((v) => (typeof v === 'number' ? v.toFixed(4) : v))
          .join(';'),
      )
      .join('\n'),
)
const equalWeight = (stocks) =>
  (stocks.reduce((s, c) => s + c.end / c.start, 0) / stocks.length) * 100 - 100
const headline = {
  softHigh: {
    baseline: equalWeight(softHigh.baseline),
    jumps: equalWeight(softHigh.jumps),
    events: softHigh.events.length,
  },
  primary: {
    baseline: equalWeight(primary.baseline),
    jumps: equalWeight(primary.jumps),
    events: primary.events.length,
    ups: primary.events.filter((e) => e.requestedPercent > 0).length,
    downs: primary.events.filter((e) => e.requestedPercent < 0).length,
  },
  sensitivity: sensitivity.map((r) => ({
    seed: r.seed,
    days: r.days,
    baseline: equalWeight(r.baseline),
    jumps: equalWeight(r.jumps),
    events: r.events.length,
  })),
  eventOnly,
  rows,
}
await fs.writeFile(path.join(here, 'summary.json'), JSON.stringify(headline, null, 2))
console.log(JSON.stringify({ complete: true, ...headline }))
