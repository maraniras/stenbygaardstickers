import { featureState, type FeatureConfig, type FeatureId } from '../../shared/utils/features'
import { registerRefresh } from '../utils/refresh'
let started = false
let timer: ReturnType<typeof setTimeout> | undefined
export function useFeatures() {
  const config = useState<FeatureConfig | undefined>('features', () => undefined)
  const error = useState('features-error', () => false)
  const clock = useState('features-clock', () => Date.now())
  async function reload() {
    try {
      config.value = await $fetch<FeatureConfig>('/api/features')
      error.value = false
    } catch {
      error.value = true
    }
    clock.value = Date.now()
  }
  if (import.meta.client && !started) {
    started = true
    void reload()
    watch(config, () => {
      clearTimeout(timer)
      const next = Math.min(
        ...Object.values(config.value?.rules ?? {})
          .filter((r) => r.mode === 'scheduled' && r.opensAt && Date.parse(r.opensAt) > Date.now())
          .map((r) => Date.parse(r.opensAt!)),
      )
      if (Number.isFinite(next))
        timer = setTimeout(
          () => {
            clock.value = Date.now()
            void reload()
          },
          Math.min(next - Date.now() + 50, 2147483647),
        )
    })
    registerRefresh('features', reload)
  }
  return {
    config,
    error,
    reload,
    state: (id: FeatureId) => featureState(config.value, id, clock.value),
  }
}
