import {setTimeout, clearTimeout} from 'node:timers'
import {bindScriptDisposer} from './script-identity.js'

const files = new Map()
const cleanups = new WeakMap()
const disposers = new WeakMap()

/** Captures the current generation before a module import begins. */
export function captureScriptModule(file) {
  let state = files.get(file)
  if(!state) {
    state = {current: null, barrier: Promise.resolve(), cleanup: Promise.resolve(), cleanupResults: Promise.resolve()}
    files.set(file, state)
  }
  if(!state.current) state.current = {state, modules: new Set(), pending: new Set()}
  return state.current
}

/** Prevents an obsolete failed import from revoking a replacement generation. */
export function isScriptModuleCurrent(record) {
  return record.state.current === record
}

/** Serializes cleanup and retains any previous failure. */
function cleanupModule(state, module) {
  let cleanup = cleanups.get(module)
  if(!cleanup) {
    cleanup = state.cleanup.catch(() => {}).then(async () => {
      let timeout
      try {
        await Promise.race([
          Promise.resolve().then(disposers.get(module)),
          new Promise((resolve, reject) => {
            timeout = setTimeout(() => reject(Object.assign(new Error('Script cleanup timed out'), {code: 'SCRIPT_RELOAD_TIMEOUT'})), 5000)
          }),
        ])
      } finally {
        clearTimeout(timeout)
      }
    })
    state.cleanup = cleanup
    cleanups.set(module, cleanup)
  }
  state.cleanupResults = Promise.allSettled([state.cleanupResults, cleanup]).then(results => {
    const failure = results.find(result => result.status === 'rejected')
    if(failure) throw failure.reason
  })
  state.cleanupResults.catch(() => {})
  state.barrier = Promise.allSettled([state.barrier, cleanup]).then(results => {
    const failure = results.find(result => result.status === 'rejected')
    if(failure) throw failure.reason
  })
  state.barrier.catch(() => {})
  return cleanup
}

/** Registers an evaluated namespace only while its captured generation is current. */
export async function trackScriptModule(record, module) {
  const state = record.state
  if(!disposers.has(module)) {
    const dispose = typeof module.destroy === 'function' ? module.destroy : module.dispose
    disposers.set(module, bindScriptDisposer(() => {
      if(typeof dispose === 'function') return dispose.call(module)
    }))
  }
  if(state.current === record) record.modules.add(module)
  else {
    await cleanupModule(state, module)
    throw Object.assign(new Error('Script invocation is no longer current'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED'})
  }
  return module
}

/** Tracks an evaluation until it settles and any stale namespace is disposed. */
export async function importScriptModule(record, load) {
  let settle
  const pending = new Promise(resolve => { settle = resolve })
  record.pending.add(pending)
  try {
    return await trackScriptModule(record, await load())
  } finally {
    record.pending.delete(pending)
    settle()
  }
}

/** Waits for prior cleanup before evaluating a current generation. */
export async function waitScriptModule(record) {
  await record.state.barrier
  if(record.state.current !== record) throw Object.assign(new Error('Script invocation is no longer current'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED'})
}

/** Revokes the current generation synchronously and waits for its cleanup. */
export function invalidateScriptModule(file) {
  const state = files.get(file)
  if(!state) return Promise.resolve()
  const record = state.current
  state.current = null
  if(record) {
    for(const module of record.modules) cleanupModule(state, module)
    record.modules.clear()
    if(record.pending.size) {
      const pending = Promise.all([...record.pending])
      const previous = state.barrier
      state.barrier = Promise.all([previous, new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Object.assign(new Error('Script cleanup timed out'), {code: 'SCRIPT_RELOAD_TIMEOUT'})), 5000)
        pending.then(() => { clearTimeout(timeout); resolve() })
      })]).then(() => state.cleanupResults)
    }
  }
  return state.barrier
}
