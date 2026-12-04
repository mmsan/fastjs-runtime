import { onBeforeUnmount, ref, watch } from 'vue'

// This only controls message visibility. Callers use the live connection and session state for writes.
export function useConnectionNotice(isInterrupted: () => boolean, isTerminal: () => boolean) {
  const visible = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let generation = 0
  const stop = watch(() => isInterrupted() && !isTerminal(), interrupted => {
    const current = ++generation
    clearTimeout(timer)
    visible.value = false
    if (!interrupted) return
    timer = setTimeout(() => {
      if (current === generation && isInterrupted() && !isTerminal()) visible.value = true
    }, 2000)
  }, { flush: 'sync', immediate: true })
  onBeforeUnmount(() => { ++generation; stop(); clearTimeout(timer) })
  return visible
}
