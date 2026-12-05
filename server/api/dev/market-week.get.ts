import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export default defineEventHandler(async (event) => {
  if (!import.meta.dev || redisEnabled) throw createError({ statusCode: 404 })
  setHeader(event, 'Cache-Control', 'no-store')
  const file =
    getQuery(event).period === 'quarter'
      ? 'market-quarter-preview.json'
      : getQuery(event).period === 'month'
        ? 'market-month-preview.json'
        : 'market-week-preview.json'
  return JSON.parse(await readFile(resolve('.data', file), 'utf8'))
})
