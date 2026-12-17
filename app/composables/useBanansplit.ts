import type { Ref } from 'vue'
import type { SplitResponse, SplitRequest, SplitResult } from '../../shared/types/banansplit'
import { registerRefresh } from '../utils/refresh'
import { SPLIT_BETS } from '../../shared/utils/banansplit'

export function useBanansplit(access: Ref<boolean> = ref(true), onClosed?: () => Promise<void>) {
  const { name, ready, refreshMe } = useUser()
  const economy = useEconomy()
  const sound = useBananasplitSound()
  const data = ref<SplitResponse | null>(null)
  const busy = ref(false)
  const error = ref('')
  const bet = ref<number>(SPLIT_BETS[0])
  const reveal = ref<SplitResult | null>(null)
  const animation = useState('banansplit-animation', () => false)
  const game = computed(() => data.value?.game ?? null)
  const playing = computed(() => game.value?.status === 'playing')
  const canStart = computed(
    () =>
      !!name.value &&
      !!data.value &&
      !playing.value &&
      !busy.value &&
      data.value.balance >= bet.value &&
      data.value.dailyLimit.remaining >= bet.value,
  )
  let authoritative: SplitResponse | null = null
  let revision = 0
  let alive = true
  let timer: ReturnType<typeof setTimeout> | undefined
  let resetTimer: ReturnType<typeof setTimeout> | undefined
  let cancelWait: (() => void) | undefined
  const sameOwner = (owner: number, token: string) =>
    alive && owner === revision && token === userToken()
  function pause(ms: number) {
    return new Promise<void>((resolve) => {
      cancelWait = resolve
      timer = setTimeout(() => {
        cancelWait = undefined
        resolve()
      }, ms)
    })
  }
  async function accept(response: SplitResponse, owner: number, token: string, animate = false) {
    if (!sameOwner(owner, token)) return false
    const old = authoritative?.game,
      next = response.game
    if (
      old &&
      next &&
      (next.sequence < old.sequence ||
        (next.sequence === old.sequence && next.revision < old.revision))
    )
      return false
    const changed = old?.id !== next?.id || old?.revision !== next?.revision
    authoritative = response
    if (animate && changed) {
      reveal.value = next?.lastAction ?? null
      await nextTick()
      if (!sameOwner(owner, token)) return false
      if (next?.lastAction && next.lastAction.kind !== 'cashout') sound.result(next.lastAction.kind)
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (next?.lastAction?.kind !== 'cashout')
        await pause(reduced ? 100 : next?.lastAction ? 600 : 200)
    }
    if (!sameOwner(owner, token)) return false
    data.value = response
    await nextTick()
    if (animate && changed && next?.lastAction?.kind === 'cashout' && sameOwner(owner, token))
      sound.result('cashout')
    clearTimeout(resetTimer)
    resetTimer = setTimeout(
      () => void refresh(),
      Math.max(250, Date.parse(response.dailyLimit.nextResetAt) - Date.now() + 100),
    )
    return true
  }
  async function handleClosed(e: any) {
    const status = e?.statusCode ?? e?.status ?? e?.data?.statusCode
    if (status !== 403 || e?.data?.statusMessage !== 'Bananasplit kommer snart.') return false
    error.value = 'Bananasplit kommer snart.'
    await onClosed?.()
    return true
  }
  async function refresh() {
    if (!alive || !access.value || !name.value || !ready.value || busy.value) return
    const owner = revision,
      token = userToken()
    busy.value = true
    try {
      const response = await $fetch<SplitResponse>('/api/games/banansplit', {
        headers: { 'x-user-token': token },
        timeout: 20000,
        retry: 0,
      })
      if (await accept(response, owner, token)) error.value = ''
    } catch (e: any) {
      if (sameOwner(owner, token) && !(await handleClosed(e)) && sameOwner(owner, token))
        error.value = e?.data?.statusMessage || 'Runden kunne ikke hentes. Prøv igen.'
    } finally {
      busy.value = false
      if (alive && owner !== revision) queueMicrotask(refresh)
    }
  }
  async function play(action: SplitRequest['action'], bowl?: number, choice?: number) {
    if (!alive || !access.value || busy.value || !name.value || !authoritative) return false
    const old = authoritative.game
    const previousBalance = authoritative.balance
    if (action !== 'start' && !old) return false
    const body: SplitRequest =
      action === 'start'
        ? { action, id: crypto.randomUUID(), previous: old?.id ?? null, bet: bet.value }
        : action === 'choose'
          ? { action, id: old!.id, revision: old!.revision, bowl: bowl!, choice: choice! }
          : action === 'cashout-all'
            ? { action, id: old!.id, revision: old!.revision }
            : { action, id: old!.id, revision: old!.revision, bowl: bowl! }
    const owner = revision,
      token = userToken()
    busy.value = true
    animation.value = true
    error.value = ''
    reveal.value = null
    sound.unlock()
    if (action === 'choose') sound.choose()
    let updated = false
    try {
      const response = await $fetch<SplitResponse>('/api/games/banansplit', {
        method: 'POST',
        body,
        headers: { 'x-user-token': token },
        timeout: 25000,
        retry: 0,
      })
      updated = await accept(response, owner, token, true)
      if (
        updated &&
        response.game?.status === 'finished' &&
        response.game.payout > response.game.bet
      )
        void shootConfetti('small')
    } catch (e: any) {
      if (sameOwner(owner, token)) {
        if (await handleClosed(e)) return false
        if (!sameOwner(owner, token)) return false
        error.value =
          e?.data?.statusMessage ||
          'Forbindelsen blev afbrudt. Hent runden igen — din indsats og dine valg er gemt, hvis de nåede frem.'
        // Reconcile by reading only. Never automatically repeat a wager or topping choice.
        try {
          const response = await $fetch<SplitResponse>('/api/games/banansplit', {
            headers: { 'x-user-token': token },
            timeout: 20000,
            retry: 0,
          })
          updated = await accept(response, owner, token, true)
        } catch {
          /* Leave the known round visible and offer a read-only retry. */
        }
      }
    } finally {
      busy.value = false
      if (owner === revision) {
        animation.value = false
        reveal.value = null
        if (
          updated &&
          (data.value?.balance !== previousBalance || data.value?.game?.status === 'finished')
        ) {
          void economy.reload()
          void refreshMe()
        }
      } else if (alive) queueMicrotask(refresh)
    }
    return updated
  }
  watch(
    [name, ready, access],
    () => {
      revision++
      sound.stop()
      clearTimeout(timer)
      cancelWait?.()
      cancelWait = undefined
      clearTimeout(resetTimer)
      authoritative = null
      data.value = null
      reveal.value = null
      animation.value = false
      error.value = ''
      void refresh()
    },
    { immediate: true, flush: 'sync' },
  )
  let stop: (() => void) | undefined
  onMounted(() => {
    stop = registerRefresh('banansplit', refresh, 30000)
  })
  onBeforeUnmount(() => {
    alive = false
    sound.stop()
    revision++
    clearTimeout(timer)
    cancelWait?.()
    clearTimeout(resetTimer)
    animation.value = false
    stop?.()
  })
  return {
    soundEnabled: sound.enabled,
    toggleSound: sound.toggle,
    name,
    ready,
    data,
    game,
    playing,
    canStart,
    busy,
    error,
    bet,
    reveal,
    animation,
    refresh,
    play,
  }
}
