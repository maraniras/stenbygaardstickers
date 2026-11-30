import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { openingChartConfig } from './chart-config.mjs'
const here = path.dirname(fileURLToPath(import.meta.url))
const result = JSON.parse(await fs.readFile(path.join(here, 'results.json'), 'utf8'))
const { primary, softHigh } = result
for (const run of [primary, softHigh, ...result.sensitivity]) {
  assert.equal(run.baseline.length, 20)
  for (const stocks of [run.baseline, run.jumps])
    for (const s of stocks) {
      assert.equal(s.daily.length, run.days + 1)
      assert.ok(s.daily.every((p) => Number.isFinite(p) && p > 0 && p <= 2500))
      assert.ok(Math.abs(s.returnPercent - (s.end / s.start - 1) * 100) < 1e-8)
      assert.ok(s.min <= s.end && s.max >= s.end)
    }
  const seen = new Set()
  for (const e of run.events) {
    const key = e.id + ':' + e.at
    assert.ok(!seen.has(key))
    seen.add(key)
    const r =
      run === softHigh && e.risk === 'high' ? { min: 0.04, max: 0.08 } : result.rules[e.risk]
    assert.ok(
      Math.abs(e.requestedPercent) >= r.min * 100 && Math.abs(e.requestedPercent) <= r.max * 100,
    )
    assert.equal(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Copenhagen',
        hour: '2-digit',
        hourCycle: 'h23',
      }).format(e.at),
      '08',
    )
  }
}
assert.equal(JSON.stringify(primary.baseline), JSON.stringify(softHigh.baseline))
for (let i = 0; i < 20; i++)
  if (primary.baseline[i].risk !== 'high')
    assert.equal(JSON.stringify(primary.jumps[i]), JSON.stringify(softHigh.jumps[i]))
const visual =
  'C:/Users/MARA/.codex/visualizations/2026/10/28/01a181c6-2fab-71d2-8c4e-29693ebc8fea/market-opening-jumps.html'
let html = await fs.readFile(path.join(here, 'preview.html'), 'utf8')
const defaultConfig = openingChartConfig(primary, softHigh)
const chartData = {
  primary: { days: primary.days, baseline: primary.baseline, jumps: primary.jumps },
  softHigh: { jumps: softHigh.jumps },
}
html = html.replace(
  /(<script type="application\/json" data-viz-chart>)[\s\S]*?(<\/script>)/,
  (_, a, b) => a + JSON.stringify(defaultConfig) + b,
)
html = html.replace(
  /(<script type="application\/json" id="opening-data">)[\s\S]*?(<\/script>)/,
  (_, a, b) => a + JSON.stringify(chartData) + b,
)
html = html.replace(/function openingChartConfig\([\s\S]*?\n}\n(?=  for \(const company)/, openingChartConfig.toString() + '\n')
await fs.writeFile(visual, html)
await fs.writeFile(path.join(here, 'preview.html'), html)
assert.ok(Buffer.byteLength(html) < 1000000)
for (const key of ['all', ...primary.baseline.map((s) => s.id)]) {
  const config = openingChartConfig(primary, softHigh, key)
  assert.equal(config.rows.length, 1098)
  assert.ok(
    config.rows.every(
      (row) => row.length === 5 && Number.isFinite(row[2]) && row[3] > 0 && row[4] > 0,
    ),
  )
}
await fs.writeFile(path.join(here, 'chart-default.json'), JSON.stringify(defaultConfig))
for (const key of ['knae', 'heineken'])
  await fs.writeFile(
    path.join(here, `chart-${key}.json`),
    JSON.stringify(openingChartConfig(primary, softHigh, key)),
  )
console.log(
  JSON.stringify({
    validatedRuns: 5,
    validatedSelections: 21,
    chartBytes: Buffer.byteLength(html),
    events: primary.events.length,
    visual,
  }),
)
