// Compatibility entry for Nuxt auto-imports and existing API routes.
export {
  ECONOMY_CAS,
  freshEconomy,
  readEconomy,
  readEconomySlice,
  economyJournal,
  allEconomyJournals,
  mutateEconomy,
  publicEconomy,
  publicEconomyFromEntry,
  readPublicEconomyEntries,
  allEconomyRecords,
} from '../domains/economy/economy-store'
