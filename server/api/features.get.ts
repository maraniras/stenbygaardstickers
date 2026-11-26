import { readFeatureConfig } from '../domains/platform/features'
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  return readFeatureConfig()
})
