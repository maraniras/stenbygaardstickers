import type { SplitResult } from '../../shared/types/banansplit'
import { createBananasplitAudio } from '../utils/bananasplitAudio'
const KEY = 'stenbygaard-bananasplit-sound'
export function useBananasplitSound() {
  const enabled = ref(true)
  try {
    enabled.value = localStorage.getItem(KEY) !== 'off'
  } catch {}
  let context: AudioContext | undefined
  let audio: ReturnType<typeof createBananasplitAudio> | undefined
  let disposed = false
  const visible = () => typeof document !== 'undefined' && !document.hidden
  const available = () => !disposed && enabled.value && visible() && context?.state === 'running'
  function unlock() {
    if (disposed || !enabled.value || !visible() || typeof window === 'undefined') return
    try {
      const Constructor =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Constructor) return
      if (!context) {
        context = new Constructor()
        audio = createBananasplitAudio(context)
      }
      if (context.state !== 'running') void context.resume().catch(() => {})
    } catch {
      if (context && !audio) {
        try {
          void context.close().catch(() => {})
        } catch {}
        context = undefined
      }
    }
  }
  const stop = () => {
    try {
      audio?.stop()
    } catch {}
  }
  const hidden = () => {
    if (!visible()) stop()
  }
  onMounted(() => document.addEventListener('visibilitychange', hidden))
  onBeforeUnmount(() => {
    disposed = true
    document.removeEventListener('visibilitychange', hidden)
    audio?.dispose()
  })
  return {
    enabled,
    unlock,
    stop,
    toggle() {
      enabled.value = !enabled.value
      try {
        localStorage.setItem(KEY, enabled.value ? 'on' : 'off')
      } catch {}
      if (enabled.value) unlock()
      else stop()
    },
    choose() {
      try {
        if (available()) audio?.choose()
      } catch {
        stop()
      }
    },
    result(kind: SplitResult['kind']) {
      try {
        if (available()) audio?.result(kind)
      } catch {
        stop()
      }
    },
  }
}
