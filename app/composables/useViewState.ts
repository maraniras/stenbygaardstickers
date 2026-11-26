/** Only presentation choices: never tokens, private answers, balances or game results. */
export function useViewState<T>(key: string | (() => string), initial: () => T) {
  const values = useState<Record<string, unknown>>('view-state', () => ({}))
  const id = computed(() => (typeof key === 'function' ? key() : key))
  function read(): T {
    if (!(id.value in values.value)) {
      const fallback = initial()
      let value = fallback
      try {
        const saved = JSON.parse(sessionStorage.getItem(`stenbygaard-view:${id.value}`) ?? 'null')
        if (
          saved !== null &&
          typeof saved === typeof fallback &&
          Array.isArray(saved) === Array.isArray(fallback)
        )
          value = saved
      } catch {}
      values.value[id.value] = value
    }
    return values.value[id.value] as T
  }
  const value = computed<T>({
    get: read,
    set: (value) => {
      values.value[id.value] = value
    },
  })
  watch(
    () => value.value,
    (current) => {
      try {
        sessionStorage.setItem(`stenbygaard-view:${id.value}`, JSON.stringify(current))
      } catch {}
    },
    { deep: true },
  )
  return value
}
