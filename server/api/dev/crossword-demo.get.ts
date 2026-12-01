export default defineEventHandler((event) => {
  if (!import.meta.dev) throw createError({ statusCode: 404 })
  setHeader(event, 'Cache-Control', 'no-store')
  // Only public puzzle structure, no saved players, answers or wallet data.
  return crosswordView(freshCrossword('2'), undefined, true).puzzle
})
