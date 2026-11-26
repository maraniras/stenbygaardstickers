export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const [records, users] = await Promise.all([readPublicEconomyEntries(), listUsers()])
  return users
    .filter((u) => !u.deactivatedAt)
    .flatMap((u) => {
      const holdings =
        records[nameKey(u.name)]?.wallet.marketHoldings?.filter(
          (h) => Number.isSafeInteger(h.quantity) && h.quantity > 0,
        ) ?? []
      return holdings.length ? [{ name: u.name, holdings }] : []
    })
})
