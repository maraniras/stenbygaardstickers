import type { SplitResult } from '../../shared/types/banansplit'
/** Short, quiet local sounds. No downloads or continuously running audio nodes. */
export function createBananasplitAudio(context: AudioContext) {
  const master = context.createGain()
  master.gain.value = 0.14
  master.connect(context.destination)
  const voices = new Map<OscillatorNode, () => void>()
  let disposed = false
  function tone(
    frequency: number,
    end: number,
    duration: number,
    offset = 0,
    type: OscillatorType = 'sine',
  ) {
    if (disposed || context.state !== 'running') return
    const source = context.createOscillator(),
      gain = context.createGain()
    const at = context.currentTime + offset
    source.type = type
    source.frequency.setValueAtTime(frequency, at)
    source.frequency.exponentialRampToValueAtTime(end, at + duration)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.3, at + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
    source.connect(gain)
    gain.connect(master)
    const clean = () => {
      voices.delete(source)
      source.onended = null
      source.disconnect()
      gain.disconnect()
    }
    voices.set(source, clean)
    source.onended = clean
    source.start(at)
    source.stop(at + duration)
  }
  function stop() {
    for (const [source, clean] of voices) {
      try {
        source.stop()
      } catch {}
      clean()
    }
  }
  return {
    choose() {
      stop()
      tone(320, 180, 0.07)
      tone(480, 240, 0.065, 0.045)
    },
    result(kind: SplitResult['kind']) {
      stop()
      if (kind === 'rotten') {
        tone(210, 75, 0.32, 0, 'triangle')
        return
      }
      const notes =
        kind === 'good'
          ? [520, 780]
          : kind === 'maximum'
            ? [523.25, 659.25, 783.99, 1046.5]
            : [659.25, 830.61, 987.77]
      notes.forEach((note, i) => tone(note, note * 1.005, 0.19 + i * 0.025, i * 0.07, 'triangle'))
    },
    stop,
    dispose() {
      if (disposed) return
      disposed = true
      stop()
      master.disconnect()
      try {
        void context.close().catch(() => {})
      } catch {}
    },
  }
}
