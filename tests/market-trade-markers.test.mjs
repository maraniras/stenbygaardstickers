import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'
const h = setup(false, ['shared/utils/market-trade-markers.ts']),
  a = h.api
const at = Date.parse('2026-12-14T08:00:00Z')
const series = [
  {
    id: 'a',
    name: 'A',
    points: [
      { at, value: 100 },
      { at: at + 60000, value: 110 },
    ],
  },
]
const trade = (id, side, offset, price = 100, companyId = 'a') => ({
  id,
  side,
  at: new Date(at + offset).toISOString(),
  price,
  companyId,
  quantity: 10,
})
test('markers use exact private execution prices and times in price and percentage modes', () => {
  const trades = [trade('buy', 'buy', 30000, 105), trade('sell', 'sell', 90000, 110)]
  const price = a.marketTradeMarkers(series, trades, '1h', 'price', at + 100000)
  assert.equal(price.length, 2)
  assert.equal(price[0].at, at + 30000)
  assert.equal(price[0].value, 105)
  assert.equal(price[1].side, 'sell')
  const percent = a.marketTradeMarkers(series, trades, '1h', 'percent', at + 100000)
  assert.ok(Math.abs(percent[0].value - 5) < 1e-10)
  assert.ok(Math.abs(percent[1].value - 10) < 1e-10)
  assert.equal(a.marketTradeMarkers(series, trades, '1h', 'indexed', at + 100000)[0].value, 105)
})
test('markers never mix firms, future dates, old ranges, invalid prices or multi-company charts', () => {
  const trades = [
    trade('before', 'buy', -1),
    trade('after', 'buy', 200000),
    trade('other', 'buy', 30000, 105, 'b'),
    trade('zero', 'buy', 30000, 0),
    trade('ok', 'buy', 30000, 105),
  ]
  assert.equal(a.marketTradeMarkers(series, trades, '1h', 'price', at + 100000).length, 1)
  assert.equal(a.marketTradeMarkers([], trades, '1h', 'price').length, 0)
  assert.equal(a.marketTradeMarkers([...series, ...series], trades, '1h', 'price').length, 0)
})
test('app branding provides the full display name and conventional icon fallbacks', async () => {
  const { readFileSync } = await import('node:fs')
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
  assert.equal(manifest.name, 'Stenbygaard Stickers')
  assert.equal(manifest.short_name, manifest.name)
  assert.ok(
    readFileSync('public/apple-touch-icon.png').equals(
      readFileSync('public/icons/apple-touch-icon.png'),
    ),
  )
  const ico = readFileSync('public/favicon.ico')
  assert.equal(ico.readUInt16LE(2), 1)
  assert.ok(ico.subarray(22).equals(readFileSync('public/favicon.png')))
})
