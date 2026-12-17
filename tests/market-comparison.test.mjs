import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './helpers/economy-harness.mjs'
const { api: a } = setup(false, ['shared/utils/market-comparison.ts'])
const company = (id, initialPrice, risk = 'low', opensAt = null) => ({
  id,
  name: id,
  ticker: id,
  initialPrice,
  risk,
  opensAt,
  logo: null,
})
const series = (id, points) => ({
  id,
  name: id,
  points: points.map(([at, value]) => ({ at, value })),
})
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' != ' + expected)

test('index uses equal initial investments rather than raw banana prices and splits risk groups', () => {
  const indices = a.marketIndexSeries(
    [company('cheap', 1), company('dear', 100, 'high')],
    [
      series('cheap', [
        [0, 1],
        [10, 1.2],
      ]),
      series('dear', [
        [0, 100],
        [10, 90],
      ]),
    ],
  )
  near(indices.find((i) => i.id === 'index:all').points.at(-1).value, 105)
  near(indices.find((i) => i.id === 'index:low').points.at(-1).value, 120)
  near(indices.find((i) => i.id === 'index:high').points.at(-1).value, 90)
  assert.equal(indices.find((i) => i.id === 'index:medium').points.length, 0)
})

test('new listing preserves the index level and contributes only after admission', () => {
  const indices = a.marketIndexSeries(
    [company('a', 100), company('b', 10, 'low', new Date(10).toISOString())],
    [
      series('a', [
        [0, 100],
        [10, 120],
        [20, 120],
      ]),
      series('b', [
        [0, 999],
        [10, 10],
        [20, 12],
      ]),
    ],
  )
  const points = indices[0].points
  near(points[0].value, 100)
  near(points[1].value, 120)
  near(points[2].value, (120 * 2.4) / 2.2)
})

test('index ignores invalid prices and quotes belonging to unknown companies', () => {
  const indices = a.marketIndexSeries(
    [company('a', 100)],
    [
      series('a', [
        [0, 100],
        [1, NaN],
        [2, 0],
        [3, -5],
        [4, 110],
      ]),
      series('other', [
        [0, 1],
        [4, 1000],
      ]),
    ],
  )
  assert.equal(indices[0].points.length, 2)
  near(indices[0].points.at(-1).value, 110)
})

test('comparison aligns timestamps and common dates without inventing earlier data', () => {
  const own = [
    series('portfolio', [
      [0, 100],
      [10, 110],
      [20, 121],
      [30, 130],
    ]),
  ]
  const other = series('investor:Anna', [
    [5, 100],
    [15, 120],
    [25, 125],
  ])
  const result = a.marketComparisonSeries(own, other)
  assert.deepEqual(
    Array.from(result[0].points, (p) => p.at),
    [5, 10, 15, 20, 25],
  )
  assert.deepEqual(
    Array.from(result[1].points, (p) => p.at),
    [5, 10, 15, 20, 25],
  )
  near(result[0].points[0].value, 100)
  near(result[1].points[0].value, 100)
  assert.equal(own[0].points.length, 4)
  assert.equal(other.points.length, 3)
})

test('missing or non-overlapping comparison leaves the own portfolio intact', () => {
  const own = [
    series('portfolio', [
      [0, 100],
      [10, 110],
    ]),
  ]
  assert.equal(a.marketComparisonSeries(own), own)
  assert.equal(a.marketComparisonSeries(own, series('empty', [])), own)
  assert.equal(
    a.marketComparisonSeries(
      own,
      series('late', [
        [20, 100],
        [30, 120],
      ]),
    ),
    own,
  )
})
