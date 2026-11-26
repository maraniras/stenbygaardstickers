// Offline report only. The existing VM runner loads actual app rules without Nuxt or network.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setup } from '../tests/helpers/economy-harness.mjs'
import { proposalFor, PLANNED_BADGES } from './badge-balance-policy.mjs'

export async function audit(snapshot) {
  const api = setup(false, ['shared/utils/profile-badge-categories.ts']).api
  const now = new Date(snapshot.fetchedAt)
  if (
    !Number.isFinite(now.getTime()) ||
    !Array.isArray(snapshot.users) ||
    !Array.isArray(snapshot.stickers)
  )
    throw Error('Ugyldigt prod-snapshot')
  const stickers = api.withDistance(snapshot.stickers)
  const options = {
    now,
    comments: snapshot['comment-stats'],
    economy: snapshot['economy/public'],
    legacyPoints: true,
  }
  const people = snapshot.users
    .map((user) => {
      const badges = api.badgesFor(user.name, stickers, snapshot.ratings, options)
      const breakdown = badges.map((b) => {
        const earned =
          b.kind === 'tier'
            ? b.level
            : b.id === 'pioneer'
              ? (b.count ?? 0)
              : b.earned && (b.kind !== 'record' || b.final)
                ? 1
                : 0
        const currentBananas =
          b.kind === 'tier'
            ? b.steps.map((_, i) => api.bananaRewardFor(b, i + 1, 'legacy'))
            : [api.bananaRewardFor(b, 1, 'legacy')]
        const proposal = proposalFor(b, currentBananas)
        const newPoints = !earned
          ? 0
          : b.id === 'pioneer'
            ? proposal.points[0] * earned
            : proposal.points[b.kind === 'tier' ? earned - 1 : 0]
        return {
          id: b.id,
          category: api.badgeCategory(b.id),
          currentPoints: b.points,
          proposedPoints: newPoints,
          currentNominalBananas:
            b.id === 'pioneer'
              ? currentBananas[0] * earned
              : currentBananas.slice(0, earned).reduce((a, n) => a + n, 0),
          proposedNominalBananas:
            b.id === 'pioneer'
              ? proposal.bananas[0] * earned
              : proposal.bananas.slice(0, earned).reduce((a, n) => a + n, 0),
        }
      })
      const sum = (key) => breakdown.reduce((n, b) => n + b[key], 0)
      const currentPoints = sum('currentPoints'),
        proposedPoints = sum('proposedPoints')
      const transitionBonus = breakdown.reduce(
        (n, b) => n + Math.max(0, b.currentPoints - b.proposedPoints),
        0,
      )
      return {
        name: user.name,
        inactive: !!user.inactive,
        currentPoints,
        proposedPoints,
        transitionBonus,
        protectedPoints: proposedPoints + transitionBonus,
        currentLevel: api.levelFor(currentPoints).level,
        proposedLevel: api.levelFor(proposedPoints).level,
        protectedLevel: api.levelFor(proposedPoints + transitionBonus).level,
        balance: snapshot['economy/public'][user.name.toLocaleLowerCase('da')]?.balance ?? null,
        immediateBananaChange: 0,
        currentNominalBananas: sum('currentNominalBananas'),
        proposedNominalBananas: sum('proposedNominalBananas'),
        breakdown,
      }
    })
    .sort(
      (a, b) =>
        Number(a.inactive) - Number(b.inactive) ||
        b.currentPoints - a.currentPoints ||
        a.name.localeCompare(b.name, 'da'),
    )
  const catalog = api.badgesFor('', stickers, snapshot.ratings, options).map((b) => {
    const currentBananas =
      b.kind === 'tier'
        ? b.steps.map((_, i) => api.bananaRewardFor(b, i + 1, 'legacy'))
        : [api.bananaRewardFor({ ...b, final: true }, 1, 'legacy')]
    const currentPoints =
      b.kind === 'tier'
        ? b.steps.map((_, i) => b.steps.slice(0, i + 1).reduce((n, s) => n + s.points, 0))
        : [b.worth]
    const proposal = proposalFor(b, currentBananas)
    return {
      id: b.id,
      category: api.badgeCategory(b.id),
      kind: b.kind,
      names: b.kind === 'tier' ? b.steps.map((s) => s.name) : [b.name],
      requirements: b.kind === 'tier' ? b.steps.map((s) => s.label) : [b.desc],
      currentPoints,
      currentBananas,
      proposedPoints: proposal.points,
      proposedBananas: proposal.bananas,
      changed:
        JSON.stringify(currentPoints) !== JSON.stringify(proposal.points) ||
        JSON.stringify(currentBananas) !== JSON.stringify(proposal.bananas),
    }
  })
  const categories = [
    'stickers',
    'community',
    'daily',
    'casino',
    'crosswords',
    'christmas',
    'market',
  ].map((id) => {
    const existing = catalog.filter(
        (b) => b.category === id && b.kind !== 'record' && b.id !== 'pioneer',
      ),
      planned = PLANNED_BADGES.filter((b) => b.category === id)
    return {
      id,
      series: existing.length,
      currentPoints: existing.reduce((n, b) => n + b.currentPoints.at(-1), 0),
      proposedPoints: existing.reduce((n, b) => n + b.proposedPoints.at(-1), 0),
      plannedPoints: planned.reduce((n, b) => n + b.points.at(-1), 0),
      currentBananas: existing.reduce((n, b) => n + b.currentBananas.reduce((a, x) => a + x, 0), 0),
      proposedBananas: existing.reduce(
        (n, b) => n + b.proposedBananas.reduce((a, x) => a + x, 0),
        0,
      ),
      plannedBananas: planned.reduce((n, b) => n + b.bananas.reduce((a, x) => a + x, 0), 0),
    }
  })
  return {
    fetchedAt: snapshot.fetchedAt,
    source: snapshot.source,
    productionBuild: snapshot.version.id,
    codeScope:
      'Badge rules shared by current 3.0 branch and production baseline; proposal is offline only.',
    levels: api.LEVELS,
    people,
    catalog,
    planned: PLANNED_BADGES,
    categories,
    limitations: [
      'Sekventielt hentede offentlige API-snapshots, ikke en atomisk databasebackup.',
      'Bananer i sammenligningen er teoretiske badgebelønninger ved de nuværende præstationer, ikke faktisk tidligere udbetaling.',
      'Sugardaddy kan ikke opgøres historisk uden private tildelingskvitteringer; nye badges er ikke lagt til brugernes aktuelle point.',
      'Samlet gennemførelse af krydsord og fremtidige aktiehandler kan ikke udledes sikkert af dette offentlige snapshot.',
      'Katalogsummer er summen af alle faste badges; sjældne/konkurrerende udfald gør dem ikke til en garanteret opnåelig maksimumscore. Pioner og årsrekorder er udeladt af disse summer.',
    ],
  }
}
const labels = {
  stickers: 'Stickers',
  community: 'Fællesskab',
  daily: 'Daglige spil',
  casino: 'Casino',
  crosswords: 'På Tværs',
  christmas: 'Julespil',
  market: 'Aktiemarked',
}
const cell = (s) => String(s).replaceAll('|', '\\|').replaceAll('\n', ' ')
const table = (headers, rows) =>
  [headers, headers.map(() => '---'), ...rows]
    .map((row) => '| ' + row.map(cell).join(' | ') + ' |')
    .join('\n')
export function markdownReport(report) {
  const rows = report.people.map((p) => [
    p.name + (p.inactive ? ' (deaktiveret)' : ''),
    p.currentPoints,
    `L${p.currentLevel}`,
    p.proposedPoints,
    `L${p.proposedLevel}`,
    `+${p.transitionBonus}`,
    p.protectedPoints,
    `L${p.protectedLevel}`,
    0,
  ])
  const out = [
    '# Badge-balance: forslag og prod-sammenligning',
    '',
    `Datakilde: ${report.source}. Hentet ${new Date(report.fetchedAt).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen' })} dansk tid. ${report.people.length} profiler, heraf ${report.people.filter((p) => !p.inactive).length} aktive.`,
    '',
    '## Forslag til overgang',
    '',
    'Ingen ændring af prod, appens regler eller saldi. Behold de nuværende levelgrænser. Nye point angives som samlet værdi på det nåede niveau; bananer er stadig en separat engangspræmie ved hvert niveau. Opdel point og bananbelønninger i eksplicitte tabeller frem for automatisk point × 20.',
    '',
    'Ren genberegning viser balancens konsekvens. Den anbefalede overgang giver en fast personlig overgangsbonus svarende til summen af pointnedgange på allerede opnåede badges ved skiftet. Den bonus lægges til den nye score fremover; nye resultater giver de nye pointdifferencer. Ingen mister optjente point eller levels ved selve skiftet. Gem og verificér bonussen før ændrede regler aktiveres.',
    '',
    'Bananer ændres kun for fremtidige, endnu ikke kvitterede badgeniveauer. Allerede udbetalte beløb bevares; hverken efterbetaling eller tilbagebetaling for gamle badges. Nye badgepræmier behandles særskilt og er ikke inkluderet i den umiddelbare saldoændring.',
    '',
    '## Brugere',
    '',
    table(
      [
        'Bruger',
        'Point nu',
        'Level nu',
        'Ren ny score',
        'Rent nyt level',
        'Overgangsbonus',
        'Point med beskyttelse',
        'Level med beskyttelse',
        'Saldoændring',
      ],
      rows,
    ),
    '',
    '## Katalogbudget pr. kategori',
    '',
    'Point er summen af de højeste niveauers samlede værdi. Bananer er summen af alle engangspræmier. Ekskl. Pioner og årsrekorder; nye badges står separat.',
    '',
    table(
      [
        'Kategori',
        'Point nu',
        'Nye point eksisterende',
        'Point nye badges',
        'Bananer nu',
        'Nye bananer eksisterende',
        'Bananer nye badges',
      ],
      report.categories.map((c) => [
        labels[c.id],
        c.currentPoints,
        c.proposedPoints,
        c.plannedPoints,
        c.currentBananas,
        c.proposedBananas,
        c.plannedBananas,
      ]),
    ),
    '',
    '## Nuværende og foreslåede belønninger for alle badges',
    '',
    'Point nu er omregnet til samlet værdi på niveauet, så kolonnerne kan sammenlignes direkte. Alle rækker står her, også uændrede. Pioner gælder pr. land, årsrekord først efter året er slut. Konkurrencernes vinderpræmier ændres ikke og tælles ikke som badgebonus.',
    '',
  ]
  for (const category of Object.keys(labels)) {
    const badges = report.catalog.filter((b) => b.category === category)
    if (!badges.length) continue
    out.push(
      `### ${labels[category]}`,
      '',
      table(
        ['Badge / niveau', 'Krav', 'Point nu → forslag', 'Bananer nu → forslag'],
        badges.flatMap((b) =>
          b.names.map((name, i) => [
            `${name} (${b.id}${b.names.length > 1 ? ':' + (i + 1) : ''})`,
            b.requirements[i],
            `${b.currentPoints[i]} → ${b.proposedPoints[i]}`,
            `${b.currentBananas[i]} → ${b.proposedBananas[i]}`,
          ]),
        ),
      ),
      '',
    )
  }
  out.push(
    '## Aftalte nye badges (ikke implementeret endnu)',
    '',
    table(
      ['Badge', 'Krav', 'Point samlet', 'Bananer pr. niveau'],
      report.planned.flatMap((b) =>
        b.names.map((name, i) => [name, b.requirements[i], b.points[i], b.bananas[i]]),
      ),
    ),
    '',
    '## Teoretiske badgebananer ved dagens præstationer',
    '',
    'Dette er en isoleret prissammenligning med de samme opnåede badges. Det er IKKE saldi, en historisk betalingsopgørelse eller en ny simulering af spil/velstandsbadges efter ændrede belønninger. Korte historier og aktuelle rekorder kan ikke vise alt, der nogensinde er udbetalt.',
    '',
    table(
      ['Bruger', 'Nuværende priser', 'Foreslåede priser', 'Forskel (ingen saldoændring)'],
      report.people.map((p) => [
        p.name,
        p.currentNominalBananas,
        p.proposedNominalBananas,
        p.proposedNominalBananas - p.currentNominalBananas,
      ]),
    ),
    '',
    '## Forbehold',
    '',
    ...report.limitations.map((s) => '- ' + s),
    '',
    '## Implementeringsnoter',
    '',
    '- Bevar eksisterende badge-id’er, numre, billeder, milepæle og udbetalingskvitteringer. Dette forslag ændrer ikke kravene til eksisterende badges.',
    '- Nye tier-point er totaler. UI og server skal bruge differencer; de må ikke summere totalerne. Vis engangsbananer tydeligt separat.',
    '- HJÆÆÆÆLP foreslås uden bananbonus; køb af hjælp belønnes kosmetisk og med beskedne point, ikke med automatisk tilbagebetaling.',
    '- Vindere af krydsord får en mere passende pointværdi, men ingen skjult ekstra bananbonus oven i konkurrencepræmien. Ren clairvoyance og Pakkelegs Champ beholder 4 point.',
    '- Arkivér en verificeret kopi af prod-grundlaget og overgangsbonusser før release. Fremtidige aktiebadges kræver holdbare køb/salg-kvitteringer, FIFO og nettoprofit efter gebyr. Tidskrav bruger kalenderdatoer for måneder/år.',
    '- Store afkastprocenter på meget små positioner kan udløse mange præmier. Overvej et minimum for kostprisen i den enkelte salgsgevinst før implementering; det er et særskilt valg og indgår ikke som ny regel her.',
    '',
  )
  return out.join('\n')
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const [input, output = '.data/badge-audit'] = process.argv.slice(2)
  if (!input) throw Error('Brug: node scripts/audit-badge-balance.mjs snapshot.json [outputmappe]')
  const report = await audit(JSON.parse(await readFile(input, 'utf8')))
  await mkdir(output, { recursive: true })
  await writeFile(resolve(output, 'comparison.json'), JSON.stringify(report, null, 2))
  await writeFile(resolve(output, 'comparison.md'), markdownReport(report))
  console.log(
    JSON.stringify(
      {
        users: report.people.length,
        existingSeries: report.catalog.length,
        plannedSeries: report.planned.length,
        categories: report.categories,
        people: report.people.map(({ breakdown: _breakdown, ...p }) => p),
      },
      null,
      2,
    ),
  )
}
