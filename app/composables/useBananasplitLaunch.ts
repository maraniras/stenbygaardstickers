import type { BananasplitLaunch } from '../../shared/types/bananasplit-launch'
import { registerRefresh } from '../utils/refresh'
export function useBananasplitLaunch() {
  const enabled = useRuntimeConfig().public.banansplitEnabled
  const config = useState<BananasplitLaunch | null>('bananasplit-launch', () => null)
  const clock = useState('bananasplit-clock', () => Date.now())
  const offset = useState('bananasplit-clock-offset', () => 0)
  const error = useState('bananasplit-launch-error', () => '')
  const open = computed(
    () => !!enabled && !!config.value?.opensAt && clock.value >= Date.parse(config.value.opensAt),
  )
  const ready = computed(() => !!config.value)
  async function reload() {
    try {
      const result = await $fetch<BananasplitLaunch & { serverTime: string }>(
        '/api/games/bananasplit-launch',
        { retry: 0, timeout: 15000 },
      )
      if (config.value && result.revision < config.value.revision) return
      offset.value = Date.parse(result.serverTime) - Date.now()
      clock.value = Date.now() + offset.value
      config.value = { revision: result.revision, opensAt: result.opensAt }
      error.value = ''
    } catch {
      error.value = 'Åbningstiden kunne ikke hentes. Prøv igen.'
    }
  }
  let timer: ReturnType<typeof setInterval> | undefined
  let stop: (() => void) | undefined
  onMounted(() => {
    void reload()
    timer = setInterval(() => {
      clock.value = Date.now() + offset.value
    }, 1000)
    stop = registerRefresh('bananasplit-launch', reload, 60000)
  })
  onBeforeUnmount(() => {
    clearInterval(timer)
    stop?.()
  })
  return { config, clock, open, ready, error, reload }
}
