// Compatibility entry for Nuxt auto-imports and existing API routes.
export {
  ADVENT_CUTOFF,
  buildAdventPlan,
  createAdventDraw,
  readAdventDraw,
  ensureAdventDraw,
  adventConfigsFor,
} from '../domains/christmas/advent-draw'
export type { AdventDraw } from '../domains/christmas/advent-draw'
