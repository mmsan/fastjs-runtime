/** Limit one continuous connected session, without consuming time while disconnected. */
export function startSessionDeadline(isConnected, subscribe, timeout, onTimeout) {
  let timer, generation = 0, disposed = false
  const update = () => {
    if(disposed) return
    const current = ++generation
    clearTimeout(timer)
    timer = undefined
    if(isConnected()) timer = setTimeout(() => {
      timer = undefined
      if(!disposed && generation === current && isConnected()) onTimeout()
    }, timeout)
  }
  const unsubscribe = subscribe(update)
  update()
  return () => {
    disposed = true
    generation++
    clearTimeout(timer)
    unsubscribe()
  }
}
