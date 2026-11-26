import { featureForPath, featureState } from '../../shared/utils/features'
import { readFeatureConfig } from '../domains/platform/features'
export default defineEventHandler(async (event) => {
  if (!event.path.startsWith('/api/games/') && !event.path.startsWith('/api/market')) return
  const id = featureForPath(event.path.split('?')[0]!)
  if (!id) return
  const status = featureState(await readFeatureConfig(), id)
  if (!status.open)
    throw createError({
      statusCode: 403,
      statusMessage:
        status.mode === 'paused'
          ? 'Området er midlertidigt lukket.'
          : 'Området er ikke åbent endnu.',
    })
})
