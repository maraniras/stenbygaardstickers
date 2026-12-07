import type { CrosswordMenuItem } from '../../shared/types/crossword'

/** Load all statuses together, without downloading five boards and their lifelines. */
export function useCrosswordMenu() {
  const items = ref<CrosswordMenuItem[] | null>(null)
  const error = ref('')
  const pending = ref(true)
  const now = ref(Date.now())
  const { name } = useUser()
  let alive = true
  let revision = 0
  let request: Promise<void> | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  function reload() {
    if (request) return request
    const currentRevision = revision
    pending.value = true
    const running = (async () => {
      try {
        const data = await $fetch<CrosswordMenuItem[]>('/api/games/crosswords', {
          headers: { 'x-user-token': userToken() },
        })
        if (alive && currentRevision === revision) {
          items.value = data
          error.value = ''
        }
      } catch (err: any) {
        if (alive && currentRevision === revision)
          error.value = err?.data?.statusMessage || 'Kunne ikke hente spillene.'
      } finally {
        if (alive && currentRevision === revision) {
          pending.value = false
          request = undefined
        }
      }
    })()
    request = running
    return running
  }
  watch(name, () => {
    revision++
    items.value = null
    error.value = ''
    request = undefined
    void reload()
  })
  function visible() {
    if (!document.hidden) void reload()
  }
  onMounted(() => {
    now.value = Date.now()
    void reload()
    let ticks = 0
    timer = setInterval(() => {
      const previous = now.value
      now.value = Date.now()
      const opening = items.value?.some(
        (item) =>
          !item.open &&
          item.opensAt &&
          Date.parse(item.opensAt) > previous &&
          Date.parse(item.opensAt) <= now.value,
      )
      if (!document.hidden && (++ticks % 15 === 0 || opening)) void reload()
    }, 1000)
    document.addEventListener('visibilitychange', visible)
  })
  onBeforeUnmount(() => {
    alive = false
    clearInterval(timer)
    document.removeEventListener('visibilitychange', visible)
  })
  return { items, now, pending, error, reload }
}
