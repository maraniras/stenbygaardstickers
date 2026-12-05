import { createCrosswordRewardGate } from '../utils/crosswordCompletion'
let controller: ReturnType<typeof createCrosswordRewardGate> | undefined

export function useCrosswordCelebration() {
  const active = useState('crossword-animation', () => false)
  controller ??= createCrosswordRewardGate((value) => {
    active.value = value
  })
  return { active, ...controller }
}
