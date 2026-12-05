import { casinoPauseEligible, type CasinoPauseState } from '../../shared/utils/casino-pause'

export const CASINO_PAUSE_DELAY = 1000
export function useCasinoPause(state: () => CasinoPauseState) {
  const open = ref(false)
  const seen = useState<Record<string, string>>('casino-pause-seen', () => ({}))
  let timer: ReturnType<typeof setTimeout> | undefined
  let owner: string | null | undefined
  const stop = watch(
    state,
    (current) => {
      clearTimeout(timer)
      if (owner !== current.owner || !casinoPauseEligible(current)) open.value = false
      owner = current.owner
      if (!casinoPauseEligible(current)) return
      const person = current.owner!.toLocaleLowerCase('da-DK')
      const day = current.limit!.nextResetAt
      const key = `stenbygaard-casino-pause:${person}`
      if (seen.value[person] === day) return
      try {
        if (localStorage.getItem(key) === day) return
      } catch {
        /* Memory still deduplicates. */
      }
      timer = setTimeout(() => {
        const latest = state()
        if (
          !casinoPauseEligible(latest) ||
          latest.owner !== current.owner ||
          latest.round !== current.round ||
          latest.limit?.nextResetAt !== day ||
          seen.value[person] === day
        )
          return
        seen.value[person] = day
        try {
          localStorage.setItem(key, day)
        } catch {
          /* Private browsing may disable storage. */
        }
        open.value = true
      }, CASINO_PAUSE_DELAY)
    },
    { immediate: true, flush: 'post' },
  )
  onBeforeUnmount(() => {
    clearTimeout(timer)
    stop()
  })
  return {
    open,
    close: () => {
      open.value = false
    },
  }
}
