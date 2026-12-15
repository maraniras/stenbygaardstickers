/** Cloud credentials are only usable by deployed Vercel functions, never local builds. */
export const cloudServicesEnabled =
  !import.meta.dev &&
  process.env.VERCEL === '1' &&
  (process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview')
