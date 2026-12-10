import { singleFlight } from '../utils/requests'
import { registerRefresh } from '../utils/refresh'
import type { WalletResponse } from '../../shared/types/wallet'
let started = false
let dailyReaders = 0
let privateRequest: Promise<void> | undefined
let resetTimer: ReturnType<typeof setTimeout> | undefined
let delayedWallet: { owner: string; response: DailyResponse | WalletResponse } | undefined

export function useEconomy(options: { daily?: boolean } = {}) {
  const { name, ready } = useUser()
  const state = useState<DailyResponse | null>('economy-me', () => null)
  const walletState = useState<WalletResponse | null>('economy-wallet', () => null)
  const people = useState<Record<string, EconomyPublic>>('economy-public', () => ({}))
  const error = useState('economy-error', () => '')
  const loading = useState('economy-loading', () => false)
  const { availability } = useDailyAvailability()
  const crosswordAnimation = useState('crossword-animation', () => false)
  const splitAnimation = useState('banansplit-animation', () => false)
  const balanceAnimation = computed(() => crosswordAnimation.value || splitAnimation.value)

  function apply(response: DailyResponse | WalletResponse) {
    if (balanceAnimation.value && name.value) {
      delayedWallet = { owner: name.value, response }
      return
    }
    if ('city' in response) state.value = response
    walletState.value = {
      ...response,
      availability:
        'availability' in response
          ? response.availability
          : {
              city: !response.city.finished,
              wheel:
                (response.wheelSpinsUsed ?? (response.wheel ? 1 : 0)) <
                (response.wheelSpinLimit ?? 1),
              boxes: response.boxesActive && !response.boxes,
              wordle: response.wordle ? !response.wordle.finished : false,
            },
    }
    if (name.value)
      people.value = { ...people.value, [name.value.toLocaleLowerCase('da')]: response.wallet }
    availability.value = walletState.value.availability
    clearTimeout(resetTimer)
    const delay = Math.max(500, Date.parse(response.nextResetAt) - Date.now() + 250)
    resetTimer = setTimeout(
      () => {
        state.value = null
        walletState.value = null
        availability.value = null
        reload()
      },
      Math.min(delay, 2147483647),
    )
  }
  async function reload() {
    if (!name.value || !ready.value) return
    if (privateRequest) return privateRequest
    const owner = name.value
    const token = userToken()
    loading.value = true
    privateRequest = (async () => {
      try {
        const r = await $fetch<DailyResponse | WalletResponse>(
          dailyReaders > 0 ? '/api/economy/me' : '/api/economy/wallet',
          {
            headers: { 'x-user-token': token },
            timeout: 20_000,
            retry: 0,
          },
        )
        if (name.value === owner && userToken() === token) {
          apply(r)
          error.value = ''
        }
      } catch (e: any) {
        if (name.value === owner)
          error.value = e?.data?.statusMessage || 'Bananerne kunne ikke hentes. Prøv igen.'
      } finally {
        privateRequest = undefined
        loading.value = false
        if (name.value && ready.value && (name.value !== owner || userToken() !== token))
          queueMicrotask(reload)
      }
    })()
    return privateRequest
  }
  async function reloadPeople() {
    try {
      const response = await singleFlight('economy-public', () =>
        $fetch<Record<string, EconomyPublic>>('/api/economy/public', { timeout: 15000, retry: 0 }),
      )
      if (name.value && (walletState.value || state.value))
        response[name.value.toLocaleLowerCase('da')] = (walletState.value || state.value)!.wallet
      else if (name.value && balanceAnimation.value) {
        const key = name.value.toLocaleLowerCase('da')
        if (people.value[key]) response[key] = people.value[key]!
        else delete response[key]
      }
      people.value = response
    } catch {
      /* Preserve known public balances; never invent zero for unknown accounts. */
    }
  }
  async function act(path: string, body: Record<string, unknown>) {
    const owner = name.value,
      token = userToken()
    if (!owner) throw new Error('Vælg dit navn for at spille')
    const response = await $fetch<DailyResponse>(path, {
      method: 'POST',
      body,
      headers: { 'x-user-token': token },
      timeout: 25_000,
      retry: 0,
    })
    if (owner === name.value && token === userToken()) {
      apply(response)
      error.value = ''
      useUser().refreshMe()
    }
    return response
  }
  if (import.meta.client && options.daily) {
    dailyReaders++
    onScopeDispose(() => {
      dailyReaders--
    })
    onMounted(async () => {
      if (privateRequest) await privateRequest
      await reload()
    })
  }
  if (import.meta.client && !started) {
    started = true
    watch(
      balanceAnimation,
      (active) => {
        if (active || !delayedWallet) return
        const pending = delayedWallet
        delayedWallet = undefined
        if (pending.owner === name.value) apply(pending.response)
      },
      { flush: 'sync' },
    )
    watch(
      [name, ready],
      () => {
        delayedWallet = undefined
        state.value = null
        walletState.value = null
        error.value = ''
        availability.value = null
        clearTimeout(resetTimer)
        if (name.value && ready.value) reload()
      },
      { immediate: true },
    )
    registerRefresh('economy', () => {
      const path = typeof window !== 'undefined' ? (window.location?.pathname ?? '') : ''
      const publicNeeded = path === '/rangliste' || path === '/liste' || path.startsWith('/person/')
      return Promise.all([reload(), publicNeeded ? reloadPeople() : Promise.resolve()])
    })
    reloadPeople()
  }
  return {
    state,
    walletState,
    people,
    error,
    loading,
    reload,
    reloadPeople,
    guess: (choice: string) =>
      act('/api/games/city/guess', { day: state.value?.day ?? '', choice }),
    guessWordle: (guess: string, count: number) =>
      act('/api/games/wordle', { day: state.value?.day ?? '', guess, count }),
    spin: () =>
      act('/api/games/wheel', {
        day: state.value?.day ?? '',
        spin: state.value?.wheelSpinsUsed ?? (state.value?.wheel ? 1 : 0),
      }),
    openBoxes: (choices: number[]) =>
      act('/api/games/boxes', { day: state.value?.day ?? '', choices }),
  }
}
