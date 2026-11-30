import { createHash } from 'node:crypto'
import type { MarketCompany } from '../../../shared/types/market'

const RULES = {
  low: { chance: 0.05, min: 0.01, max: 0.03 },
  medium: { chance: 0.1, min: 0.03, max: 0.07 },
  high: { chance: 0.15, min: 0.04, max: 0.08 },
} as const

/** Separate private daily draws never consume the ordinary price model's RNG. */
export function marketOpeningChange(
  seed: string,
  company: Pick<MarketCompany, 'id' | 'risk'>,
  at: number,
) {
  const bytes = createHash('sha256').update(`opening-jump-v1:${seed}:${company.id}:${at}`).digest()
  const rule = RULES[company.risk]
  if ((bytes.readUInt32LE(0) + 0.5) / 4294967296 >= rule.chance) return 0
  const amount = rule.min + ((bytes.readUInt32LE(8) + 0.5) / 4294967296) * (rule.max - rule.min)
  return bytes[4]! & 1 ? amount : -amount
}
