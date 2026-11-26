// Proposal only. Nothing in the running app imports this file.
export const TIER_PROPOSALS = {
  stickers: { points: [1, 3, 7, 15, 30], bananas: [20, 40, 80, 150, 300] },
  cities: { points: [2, 5, 10, 18, 30], bananas: [30, 60, 100, 175, 250] },
  countries: { points: [3, 8, 16, 28], bananas: [50, 100, 175, 300] },
  partner: { points: [1, 3, 6, 12, 20], bananas: [20, 40, 75, 125, 200] },
  network: { points: [1, 3, 6, 12], bananas: [20, 40, 75, 125] },
  capitals: { points: [2, 6, 12, 22], bananas: [40, 75, 150, 250] },
  continents: { points: [4, 10, 18, 28, 40], bananas: [75, 150, 250, 350, 500] },
  'continent-europa': { points: [2, 5, 10, 18, 28], bananas: [40, 75, 125, 200, 300] },
  'continent-other': { points: [3, 7, 13, 22, 35], bananas: [50, 100, 175, 250, 350] },
  likes: { points: [1, 3, 6, 10, 15], bananas: [20, 30, 50, 75, 100] },
  'banana-baron': { points: [0, 0, 0, 0, 0], bananas: [25, 50, 100, 150, 250] },
  'crossword-help': { points: [1, 2, 3, 4, 5], bananas: [0, 0, 0, 0, 0] },
  'advent-doors': { points: [1, 2, 3, 4, 5], bananas: [10, 20, 30, 40, 50] },
  'city-guide': { points: [1, 3, 6, 10, 15], bananas: [15, 30, 60, 100, 200] },
  'city-gps': { points: [2, 5, 9, 14, 20], bananas: [20, 40, 75, 125, 250] },
  'city-streak': { points: [2, 5, 9, 14, 20], bananas: [15, 30, 60, 125, 250] },
  'wheel-spins': { points: [1, 3, 6, 10, 15], bananas: [15, 30, 60, 100, 200] },
  'wheel-streak': { points: [1, 3, 6, 10, 15] },
  'wordle-wins': { points: [1, 3, 6, 10, 15] },
  'wordle-streak': { points: [2, 5, 9, 14, 20] },
  'roulette-rounds': { points: [1, 2, 4, 7, 10] },
  'roulette-wins': { points: [1, 3, 6, 10, 15] },
  'jack-rounds': { points: [1, 2, 4, 7, 10] },
  'jack-wins': { points: [1, 3, 6, 10, 15] },
  'jack-naturals': { points: [1, 3, 6, 10, 15] },
  'jack-doubles': { points: [1, 3, 6, 10, 15] },
  'slot-spins': { points: [1, 2, 4, 7, 10] },
  'slot-wins': { points: [1, 3, 6, 10, 15] },
  'slot-big-wins': { points: [1, 3, 6, 10, 15] },
}
export const SINGLE_PROPOSALS = {
  nordic: { points: 10, bananas: 200 },
  arctic: { points: 6, bananas: 125 },
  equator: { points: 6, bananas: 125 },
  longhaul: { points: 6, bananas: 125 },
  world: { points: 6, bananas: 125 },
  'roulette-straight': { points: 2 },
  'roulette-colour-five': { points: 3, bananas: 50 },
  'roulette-colour-ten': { points: 6, bananas: 150 },
  'wheel-jackpot': { points: 3 },
  'crossword-1-winner': { points: 4, bananas: 0 },
  'crossword-marvel-winner': { points: 4, bananas: 0 },
}
export function proposalFor(badge, currentBananas) {
  if (badge.kind === 'tier') {
    const currentPoints = badge.steps.map((_, i) =>
      badge.steps.slice(0, i + 1).reduce((n, step) => n + step.points, 0),
    )
    const proposal =
      TIER_PROPOSALS[badge.id] ??
      (badge.id.startsWith('continent-') ? TIER_PROPOSALS['continent-other'] : undefined)
    return {
      points: proposal?.points ?? currentPoints,
      bananas: proposal?.bananas ?? currentBananas,
    }
  }
  const proposal = SINGLE_PROPOSALS[badge.id]
  return {
    points: [proposal?.points ?? badge.worth],
    bananas: [proposal?.bananas ?? currentBananas[0]],
  }
}
const planned = (id, category, names, requirements, points, bananas) => ({
  id,
  category,
  names,
  requirements,
  points,
  bananas,
})
export const PLANNED_BADGES = [
  planned('admin-gift', 'community', ['Sugardaddy'], ['Modtag bananer fra admin'], [1], [25]),
  planned(
    'crossword-completions',
    'crosswords',
    [
      'Ordkløver',
      'Krydsforhør',
      'Ordekvilibrist',
      'Vandret og vanvittigt',
      'Den menneskelige ordbog',
    ],
    [3, 5, 10, 15, 25].map((n) => `Gennemfør ${n} forskellige krydsord`),
    [2, 3, 5, 7, 10],
    [100, 150, 250, 400, 750],
  ),
  planned('market-buy', 'market', ['Aktionær'], ['Første aktiekøb'], [1], [25]),
  planned('market-sell', 'market', ['Solgt!'], ['Første aktiesalg'], [1], [25]),
  planned(
    'market-profit',
    'market',
    ['Grønne tal'],
    ['Sælg med mindst 5 % nettofortjeneste'],
    [2],
    [50],
  ),
  planned('market-loss', 'market', ['Lærepenge'], ['Sælg med mindst 5 % nettotab'], [1], [25]),
  planned(
    'market-profit-tiers',
    'market',
    ['God forretning', 'Dobbelt op', 'Børsbaron', 'Bananmillionær', 'Til månen'],
    [50, 100, 250, 500, 1000].map((n) => `Sælg med mindst ${n} % nettofortjeneste`),
    [3, 4, 6, 8, 10],
    [100, 150, 250, 400, 750],
  ),
  planned(
    'market-big-loss',
    'market',
    ['Den halve banan'],
    ['Sælg med mindst 50 % nettotab'],
    [2],
    [50],
  ),
  planned(
    'market-paper-hands',
    'market',
    ['Papirhænder'],
    ['Sælg aktier købt for mindre end én time siden'],
    [1],
    [25],
  ),
  planned(
    'market-concentration',
    'market',
    ['Alle æg i én kurv'],
    ['Ej mindst 3 firmaer, mindst 90 % af værdien i ét firma og mindst 1.000 bananer investeret'],
    [3],
    [100],
  ),
  planned(
    'market-companies',
    'market',
    ['Flere kurve', 'Bred portefølje', 'Halve børsen', 'Storinvestor', 'Hele butikken'],
    [3, 5, 10, 15, 20].map((n) => `Køb aktier i ${n} forskellige firmaer gennem tiden`),
    [2, 3, 4, 6, 8],
    [50, 75, 150, 250, 400],
  ),
  planned(
    'market-holding',
    'market',
    ['Is i maven', 'Tålmodig', 'Langsigtet', 'Diamanthænder', 'Familien arver den'],
    ['2 uger', '1 måned', '3 måneder', '6 måneder', '1 år'].map(
      (n) => `Behold en købt aktie i ${n}`,
    ),
    [2, 3, 5, 8, 12],
    [50, 100, 200, 400, 750],
  ),
  planned(
    'market-magnate',
    'market',
    Array(5).fill('Bananmagnat'),
    [500, 1000, 5000, 10000, 25000].map(
      (n) => `${n} bananer i samlet realiseret nettofortjeneste, tab modregnet`,
    ),
    [2, 3, 5, 8, 12],
    [50, 100, 200, 400, 750],
  ),
]
