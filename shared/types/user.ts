import type { NotifyPrefs } from '../utils/notify'

/** Det en enhed får at vide om sig selv */
export interface MeResponse {
  name: string | null
  avatar?: string
  /** Får denne enhed besked om nye badges */
  push?: boolean
  /** Badges brugeren har set (earnedKeys) */
  seen?: string[]
  /** Notifikationstyper slået til/fra (mangler = til) */
  notify?: NotifyPrefs
}

/** Svar når man vælger navn eller bruger en kode: enhedens nøgle */
export interface LoginResponse {
  name: string
  token: string
}

export interface PairCode {
  code: string
  /** ISO-tidspunkt */
  expiresAt: string
}

/** Offentligt om en bruger */
export interface PublicUser {
  inactive?: boolean
  banner?: string
  frame?: string
  name: string
  avatar?: string
}

/** Til admin */
export interface UserSummary {
  deleting?: boolean
  deactivatedAt?: string
  name: string
  createdAt: string
  devices: number
  lastSeen: string
}
