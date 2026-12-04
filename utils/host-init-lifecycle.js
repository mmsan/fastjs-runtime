/** Owns one disposable initialization per admitted feature and authenticated Host session. */
import {bindScriptDisposer} from './script-identity.js'

/** Captures cleanup inside the startup entry and retains its result across repeated stops. */
export function startupResult(module, instance) {
  const close = instance?.dispose?.bind(instance) || module?.destroy || module?.dispose
  let pending
  const dispose = typeof close === 'function' ? bindScriptDisposer(() => {
    pending ??= Promise.resolve().then(() => close())
    return pending
  }) : undefined
  return {module, instance, dispose}
}

export function createHostInitLifecycle({waitReady, currentSession, enabled, run, publish, withdraw, report = () => {}}) {
  const entries = new Map(), tails = new Map()
  const cleanup = async result => {
    const close = result?.dispose
    if(typeof close === 'function') await close()
    else if(result) throw new Error('host-init must return a disposable controller or export destroy/dispose')
  }
  function update(file, snapshot) {
    const session = currentSession(), previous = entries.get(file)
    if(previous && previous.session === session && previous.snapshot === snapshot && !previous.abort.signal.aborted) return
    previous?.abort.abort()
    entries.delete(file)
    withdraw(file)
    if(!session || !snapshot) return
    const entry = {session, snapshot, abort: new AbortController()}
    entries.set(file, entry)
    const assertCurrent = () => {
      entry.abort.signal.throwIfAborted()
      if(entries.get(file) !== entry || currentSession() !== session || !enabled(file, snapshot))
        throw new Error('Host initialization belongs to an obsolete session or feature')
    }
    const task = (tails.get(file) || Promise.resolve()).then(async () => {
      let result
      try {
        assertCurrent()
        await waitReady(entry.abort.signal, session)
        assertCurrent()
        result = await run(file, entry.abort.signal)
        assertCurrent()
        const close = result?.dispose
        if(typeof close !== 'function') throw new Error('host-init requires a cleanup hook')
        entry.result = result
        publish(file, result)
      } catch(error) {
        if(result) await cleanup(result)
        if(!entry.abort.signal.aborted && currentSession() === session) report(error)
      }
    })
    // The tail includes disposal; a late main cannot overlap its replacement.
    entry.task = task
    tails.set(file, task)
    task.catch(report)
  }
  function stop(file) {
    const entry = entries.get(file)
    if(!entry) { withdraw(file); return }
    entry.abort.abort()
    entries.delete(file)
    withdraw(file)
    const task = entry.task.then(async () => { if(entry.result) { await cleanup(entry.result);entry.result=undefined } })
    tails.set(file, task)
    task.catch(report)
  }
  return Object.freeze({
    has: file => entries.has(file),
    update(file, snapshot) {
      const previous=entries.get(file)
      if(previous && (previous.session !== currentSession() || previous.snapshot !== snapshot)) stop(file)
      update(file, snapshot)
    },
    stop,
    async settle() { await Promise.allSettled([...tails.values()]) },
    async dispose() { for(const file of [...entries.keys()]) stop(file);await Promise.allSettled([...tails.values()]) },
  })
}
