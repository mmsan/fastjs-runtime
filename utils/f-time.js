import _ from 'lodash'
import {_stringify, toYamlSafeValue, yml, pyCallbacks, processShowEvents as __state_processShowEvents, phone, reactiveMap, isPlainObject, createReactive, types, createDeepProxy, exe} from './f-state.js'
import db from './db.js'
import {bindScriptCallback, currentScriptIdentity} from './script-identity.js'
import {registerScriptCleanup} from './script-timers.js'
import {setTimeout as setRuntimeTimeout, clearTimeout as clearRuntimeTimeout} from 'node:timers'

const cbSymbol = Symbol.for('fast.time.callbacks')
process[cbSymbol] ??= new Map()
const shownCallbacks = globalThis[Symbol.for('fast.time.shown-callbacks')] ??= new WeakMap()
const runtimeRestart = globalThis[Symbol.for('fast.runtime.restart')] ??= {pending:false,acknowledged:false,refreshIndex:false}

/** One process-wide debounce, independent of script attribution and utility reloads. */
export function requestRuntimeRestart(reason, refreshIndex = false) {
  if(runtimeRestart.pending || runtimeRestart.acknowledged && Date.now() - runtimeRestart.acceptedAt < 10000) return
  runtimeRestart.refreshIndex ||= refreshIndex
  clearRuntimeTimeout(runtimeRestart.timer)
  runtimeRestart.timer = setRuntimeTimeout(async () => {
    runtimeRestart.timer = undefined
    if(runtimeRestart.pending) return
    runtimeRestart.pending = true
    try {
      const acknowledged = (method, request) => new Promise((resolve, reject) => {
        exe[method](request, {deadline: Date.now() + 10000}, (error, reply) =>
          error || reply?.ok !== true ? reject(new Error('Host update request was not acknowledged')) : resolve())
      })
      if(runtimeRestart.refreshIndex) await acknowledged('onJsCmdChanged', {data: 'runtime|*'})
      f.info('[restart fastJs] ' + reason)
      await acknowledged('restartFastJs', {})
      runtimeRestart.acknowledged = true
      runtimeRestart.acceptedAt = Date.now()
      // Host waits for this process to exit before starting its replacement. An RPC acknowledgement is not readiness.
    } catch {
      runtimeRestart.acknowledged = false
      f.show(['The Host restart request failed. This Node process was kept running; a new update can retry it.'], true)
    } finally {
      runtimeRestart.pending = false
      runtimeRestart.refreshIndex = false
    }
  }, 150)
  runtimeRestart.timer.unref?.()
}

/** Callback caches belong to the caller, without assigning a source identity. */
function callbackContext() {
  const identity = currentScriptIdentity()
  const scope = identity ? JSON.stringify([identity.kind, identity.scriptId ?? identity.entryFile, identity.libraryId || '']) : 'unknown'
  let context = process[cbSymbol].get(scope)
  if(!context) {
    context = {}
    process[cbSymbol].set(scope, context)
    registerScriptCleanup(() => {
      for(const value of Object.values(context)) if(typeof value?.cancel === 'function') value.cancel()
      if(process[cbSymbol].get(scope) === context) process[cbSymbol].delete(scope)
    })
  }
  return context
}

/**
 * Generate an ID based on the current time
 * @returns {string|number} Time-based ID
 */
export const getTimeId = function() {
  return f.util.getTimeId();
};

/**
 * Wait for the specified number of milliseconds
 * @param {number} delay - Delay in milliseconds
 * @returns {Promise<void>} Resolves after the delay
 * @throws {Error} Rejects obsolete script waits on reload so asynchronous loops can unwind.
 */
export const sleep = function(delay) {
  return new Promise((resolve, reject) => {
    let timer
    let pending = true
    const unregister = registerScriptCleanup(() => {
      pending = false
      clearRuntimeTimeout(timer)
      reject(Object.assign(new Error('Script invocation is no longer current'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED', isShow: false}))
    })
    if(!pending) return
    timer = setRuntimeTimeout(() => {
      unregister()
      resolve()
    }, delay)
  })
};

const logIdDateKey = 'logIdDateKey'

const logIdKey = 'logIdKey'

/**
 * Get an incrementing log ID that resets each day
 * @returns {Promise<number>} Incrementing ID for the current day
 */
export async function getLogId() {
  let day = f.moment().format('YYYY-MM-DD')
  let day_ = await db.get(logIdDateKey)
  if(day !== day_) {
    await db.set(logIdDateKey, day)
    await db.del(logIdKey)
  }
  
  return await db.incr(logIdKey);
}

/**
 * Register a callback for when a window of the specified process appears
 * @param {string} processName - Process name without .exe
 * @param {Function} cb - Callback invoked when a window appears
 */
export function whenShow(processName, cb) {
  __state_processShowEvents[processName] = __state_processShowEvents[processName] || []
  let bindings = shownCallbacks.get(cb)
  if(!bindings) { bindings = new Map(); shownCallbacks.set(cb, bindings) }
  const context = callbackContext()
  let processes = bindings.get(context)
  if(!processes) { processes = new Map(); bindings.set(context, processes) }
  if(!processes.has(processName)) {
    let active = true
    let unregister = () => {}
    const bound = bindScriptCallback(function(...args) {
      if(!active) return
      active = false
      unregister()
      processes.delete(processName)
      if(processes.size === 0) bindings.delete(context)
      return cb.apply(this, args)
    })
    processes.set(processName, bound)
    unregister = registerScriptCleanup(() => {
      active = false
      processes.delete(processName)
      if(processes.size === 0) bindings.delete(context)
      const callbacks = __state_processShowEvents[processName]
      const index = callbacks.indexOf(bound)
      if(index >= 0) callbacks.splice(index, 1)
    })
    if(!active) return
  }
  const bound = processes.get(processName)
  if(!__state_processShowEvents[processName].includes(bound)) __state_processShowEvents[processName].push(bound)
}

/**
 * Cache and invoke a one-time callback for the specified key
 * @param {string} key - Callback cache key
 * @param {Function} callback - Callback to execute once
 * @param {object} [options] - Invocation options
 * @param {Array} [options.args] - Arguments passed to the callback
 */
export function once(key, callback, options = {}) {
  options.args = options.args || []
  let cb = _.get(callbackContext(), `${key}`)
  if(!cb) {
    cb = _.once(bindScriptCallback(callback))
    _.set(callbackContext(), `${key}`, cb)
  }
  cb(...options.args)
}

/**
 * Debounce callback execution by key, using the latest callback
 * @param {string} key - Debounce cache key
 * @param {Function} cb - Callback to execute
 * @param {object|number} [options] - Debounce options or delay in milliseconds
 * @param {number} [options.delay=150] - Debounce delay in milliseconds
 * @param {Array} [options.args] - Arguments passed to the callback
 */
export function debounce(key, cb, options = {}) {
  let ctx = callbackContext()
  if(_.isNumber(options)) {
    options = {
      delay: options
    }
  }
  
  options.delay = options.delay || 150
  options.args = options.args || []
  
  ctx['__cb' + key] = bindScriptCallback(cb)
  
  if(!ctx[key]) {
    ctx[key] = _.debounce((...args) => ctx['__cb' + key](...args), options.delay, options)
  }
  ctx[key](...options.args)
}

/**
 * Throttle callback execution by key, using the latest callback
 * @param {string} key - Throttle cache key
 * @param {Function} cb - Callback to execute
 * @param {object|number} [options] - Throttle options or delay in milliseconds
 * @param {number} [options.delay=150] - Throttle interval in milliseconds
 * @param {Array} [options.args] - Arguments passed to the callback
 */
export function throttle(key, cb, options = {}) {
  let ctx = callbackContext()
  if(_.isNumber(options)) {
    options = {
      delay: options
    }
  }
  
  options.delay = options.delay || 150
  options.args = options.args || []
  ctx['__cb' + key] = bindScriptCallback(cb)
  if(!ctx[key]) {
    ctx[key] = _.throttle((...args) => ctx['__cb' + key](...args), options.delay, options)
  }
  ctx[key](...options.args)
}

/**
 * Check whether the call count for the specified key is a multiple of the interval
 * @param {number} n - Execution interval in calls
 * @param {string} mark - Counter key
 * @returns {boolean} Whether this call should execute
 */
export function isDo(n, mark) {
  if(f.mData[mark]) {
    f.mData[mark]++
  } else {
    f.mData[mark] = 1
  }
  if(f.mData[mark] % n !== 0) {
    return false
  }
  return true
  
}

// Expose the process window-show event collection
export const processShowEvents = __state_processShowEvents;
