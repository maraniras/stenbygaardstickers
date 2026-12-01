export const marketNumber = (v: number, digits = 2) =>
  v.toLocaleString('da-DK', { maximumFractionDigits: digits })

export const marketPercent = (v: number) => {
  const displayed = Math.abs(v) < 0.005 ? 0 : v
  return (displayed > 0 ? '+' : '') + marketNumber(displayed) + ' %'
}
