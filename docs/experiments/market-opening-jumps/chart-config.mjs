export function openingChartConfig(primary, softHigh, key = 'all') {
  const selected = primary.baseline.find((s) => s.id === key)
  const variants = [
    ['Uden åbningshop', primary.baseline],
    ['Foreslåede hop', primary.jumps],
    ['Mildere højrisikohop', softHigh.jumps],
  ]
  const rows = []
  for (let day = 0; day <= primary.days; day++)
    for (const [label, stocks] of variants) {
      const stock = selected && stocks.find((s) => s.id === key)
      const start = stock ? stock.start : 100
      const price = stock
        ? stock.daily[day]
        : (stocks.reduce((sum, s) => sum + s.daily[day] / s.start, 0) / stocks.length) * 100
      rows.push([day, label, price / start - 1, price, start])
    }
  return {
    id: 'opening-comparison',
    title: selected
      ? `${selected.name} · ${selected.ticker}`
      : 'Alle 20 firmaer · ligevægtet kursindeks',
    description:
      'Ét simuleret år · samme almindelige kursudsving · daglige punkter · før handelsgebyrer',
    height: 340,
    spec: {
      type: 'line',
      x: 'dag',
      y: 'afkast',
      series: 'model',
      xLabel: 'Dag',
      yLabel: 'Afkast fra start',
      showLegend: true,
      startAtZero: false,
      valueFormat: { style: 'percent', maximumFractionDigits: 1 },
      tooltipFields: [
        { field: 'kurs', label: selected ? 'Kurs (bananer)' : 'Indeksniveau' },
        { field: 'start', label: selected ? 'Startkurs (bananer)' : 'Indeks ved start' },
      ],
    },
    columns: ['dag', 'model', 'afkast', 'kurs', 'start'],
    rows,
  }
}
