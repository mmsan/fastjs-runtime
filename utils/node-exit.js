/** Awaitable cleanup for intentional Node service stops and restarts. */
import {bindScriptCallback} from './script-identity.js'
import {registerScriptCleanup, currentScriptTimerOwner} from './script-timers.js'
import {flushRuntimeScriptStorage} from './script-storage.js'
import {flushLastRunnedJs} from './f-accessors.js'

const listeners = new Map()
let preparing

/** Subscribe with registration identity; return a disposer for reload/disable cleanup. */
export function subscribeOnExit(callback) {
  if(typeof callback !== 'function') throw new TypeError('subscribeOnExit: callback must be a function')
  if(preparing) throw new Error('The JavaScript service is already exiting.')
  const owner = currentScriptTimerOwner()
  for(const listener of listeners.values()) {
    if(listener.original === callback && listener.owner === owner) return listener.unsubscribe
  }
  let active = true
  let unregister = () => {}
  const unsubscribe = () => {
    if(!active) return false
    active = false
    unregister()
    return listeners.delete(bound)
  }
  const bound = bindScriptCallback(reason => { if(active) return callback(reason) })
  bound.original = callback
  bound.owner = owner
  bound.unsubscribe = unsubscribe
  listeners.set(bound, bound)
  unregister = registerScriptCleanup(unsubscribe)
  return unsubscribe
}

/** Run subscribers once per exit attempt, then drain runtime persistence even if a subscriber fails. */
export function prepareNodeExit(reason) {
  if(preparing) return preparing
  preparing = Promise.resolve().then(async () => {
    const callbacks = await Promise.allSettled([...listeners.values()].map(callback =>
      Promise.resolve().then(() => callback(reason))))
    const saves = await Promise.allSettled([
      flushRuntimeScriptStorage(),
      flushLastRunnedJs(globalThis.f).catch(() => flushLastRunnedJs(globalThis.f)),
    ])
    const errors = [...callbacks, ...saves].filter(result => result.status === 'rejected').map(result => result.reason)
    if(errors.length) throw new AggregateError(errors, 'JavaScript exit cleanup failed.')
  }).catch(error => {
    preparing = undefined
    throw error
  })
  return preparing
}
