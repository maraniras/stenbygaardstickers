/** Retry while async content grows; stop immediately when the user takes control. */
export function restoreContentScroll(element: HTMLElement, target: number) {
  const stop = () => {
    observer?.disconnect()
    clearTimeout(timer)
    element.removeEventListener('pointerdown', stop)
    element.removeEventListener('wheel', stop)
    element.removeEventListener('keydown', stop)
  }
  const restore = () => {
    element.scrollTop = Math.max(0, target)
    if (element.scrollHeight - element.clientHeight >= target - 1) stop()
  }
  const observer = new MutationObserver(restore)
  observer.observe(element, { childList: true, subtree: true })
  element.addEventListener('pointerdown', stop, { once: true })
  element.addEventListener('wheel', stop, { once: true })
  element.addEventListener('keydown', stop, { once: true })
  const timer = setTimeout(stop, 4000)
  restore()
  return stop
}
