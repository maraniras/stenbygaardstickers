export const USER_DELETION_DELAY = 30 * 24 * 60 * 60 * 1000
export function userDeletionAt(deactivatedAt?: string) {
  const at = Date.parse(deactivatedAt || '')
  return Number.isFinite(at) ? at + USER_DELETION_DELAY : null
}
export function canDeleteUser(deactivatedAt?: string, now = Date.now()) {
  const at = userDeletionAt(deactivatedAt)
  return at !== null && now >= at
}
