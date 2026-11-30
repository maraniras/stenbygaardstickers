import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import ts from 'typescript'
const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../../..')
const dataModule = (source) =>
  'data:text/javascript;base64,' +
  Buffer.from(
    ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText,
  ).toString('base64')
const result = JSON.parse(await fs.readFile(path.join(here, 'results.json'), 'utf8'))
const frozen = await fs.readFile(path.join(here, 'reference-market-model.ts.txt'), 'utf8')
assert.equal(createHash('sha256').update(frozen).digest('hex'), result.modelSha256)
const hoursUrl = dataModule(
  await fs.readFile(path.join(root, 'shared/utils/market-hours.ts'), 'utf8'),
)
const openingUrl = dataModule(
  await fs.readFile(path.join(root, 'server/domains/market/market-opening-jumps.ts'), 'utf8'),
)
const code = (await fs.readFile(path.join(root, 'server/domains/market/market-model.ts'), 'utf8'))
  .replace("'../../../shared/utils/market-hours'", JSON.stringify(hoursUrl))
  .replace("'./market-opening-jumps'", JSON.stringify(openingUrl))
const model = await import(dataModule(code))
const catalogue = await import(
  dataModule(await fs.readFile(path.join(here, 'reference-market-companies.ts.txt'), 'utf8'))
)
const state = model.createMarketEngine(
  catalogue.INITIAL_MARKET_COMPANIES,
  result.opensAt,
  result.softHigh.seed,
)
for (let day = 1; day <= 365; day++) {
  model.advanceMarketEngine(state, day * 1440)
  const prices = model.marketEnginePrices(state)
  for (const expected of result.softHigh.jumps)
    assert.ok(
      Math.abs(prices[expected.id] - expected.daily[day]) <=
        Math.max(1, prices[expected.id]) * 1e-7,
    )
}
const prices = model.marketEnginePrices(state)
for (const expected of result.softHigh.jumps) assert.equal(prices[expected.id], expected.end)
console.log(
  'Verified: production model matches all 7,300 daily company observations and all 20 exact final prices in the approved 365-day simulation.',
)
