/** Script-owned timers retain their generation across asynchronous continuations. */
import {AsyncLocalStorage} from 'node:async_hooks'
import timers from 'node:timers'
import {promisify} from 'node:util'

const contexts = new AsyncLocalStorage()
const owners = new Map()
const handles = new WeakMap()
const numericHandles = new Map()
const cancelled = new WeakSet()
const native = {
  setTimeout: timers.setTimeout, setInterval: timers.setInterval,
  clearTimeout: timers.clearTimeout, clearInterval: timers.clearInterval,
}
let installed = false

/** Returns the current resource owner for deduplication within one script generation. */
export function currentScriptTimerOwner() {
  return contexts.getStore()
}

/** Revokes the old generation before any reload or cleanup awaits. */
export function invalidateScriptTimers(file) {
  const owner = owners.get(file)
  if(!owner) return
  owner.active = false
  owners.delete(file)
  for(const handle of owner.timers) {
    clearTimer(handle, native.clearTimeout)
  }
  owner.timers.clear()
  const errors = []
  for(const cleanup of owner.cleanups) {
    try { cleanup() } catch(error) { errors.push(error) }
  }
  owner.cleanups.clear()
  if(errors.length) throw new AggregateError(errors, 'Script resource cleanup failed.')
}

/** Enters an admitted script generation, or clears ownership for project initialization. */
export function runWithScriptTimers(file, callback, ...args) {
  if(!file) return contexts.run(undefined, callback, ...args)
  let owner = owners.get(file)
  if(!owner) {
    owner = {active: true, timers: new Set(), cleanups: new Set()}
    owners.set(file, owner)
  }
  return contexts.run(owner, callback, ...args)
}

/** Registers synchronous resource removal with the creating script generation. */
export function registerScriptCleanup(cleanup) {
  const owner = contexts.getStore()
  if(!owner) return () => {}
  if(!owner.active) {
    cleanup()
    return () => {}
  }
  owner.cleanups.add(cleanup)
  return () => owner.cleanups.delete(cleanup)
}

/** Captures callback ownership independently of the later event dispatcher. */
export function bindScriptTimerCallback(callback) {
  const owner = contexts.getStore()
  return function(...args) {
    return contexts.run(owner, () => callback.apply(this, args))
  }
}

/** Releases bookkeeping while preserving Node's interchangeable clear functions. */
function clearTimer(handle, clear) {
  const tracked = typeof handle === 'number' || typeof handle === 'string' ? numericHandles.get(Number(handle)) : handle
  const owner = tracked && typeof tracked === 'object' ? handles.get(tracked) : undefined
  owner?.timers.delete(tracked)
  if(owner) {
    cancelled.add(tracked)
    handles.delete(tracked)
    numericHandles.delete(Number(tracked))
  }
  return clear(handle)
}

/** Keeps native handles, callback arguments, receiver, ref/unref and refresh behavior. */
function createTimer(repeat, callback, delay, ...args) {
  const owner = contexts.getStore()
  const create = repeat ? native.setInterval : native.setTimeout
  if(!owner || typeof callback !== 'function') return create(callback, delay, ...args)
  const handle = create(function(...values) {
    if(!repeat) {
      owner.timers.delete(handle)
      numericHandles.delete(Number(handle))
    }
    if(owner.active) return callback.apply(this, values)
  }, delay, ...args)
  if(!owner.active) {
    native.clearTimeout(handle)
    return handle
  }
  handles.set(handle, owner)
  numericHandles.set(Number(handle), handle)
  owner.timers.add(handle)
  const refresh = handle.refresh
  handle.refresh = function() {
    if(owner.active && !cancelled.has(this)) {
      refresh.call(this)
      owner.timers.add(this)
      handles.set(this, owner)
      numericHandles.set(Number(this), this)
    }
    return this
  }
  handle[Symbol.dispose] = function() {
    clearTimer(this, native.clearTimeout)
  }
  return handle
}

/** Installs once; runtime timers outside a script context retain native behavior. */
export function installScriptTimers() {
  if(installed) return
  installed = true
  globalThis.setTimeout = function(callback, delay, ...args) {
    return createTimer(false, callback, delay, ...args)
  }
  // Keep the native Promise API, including its AbortSignal and ref options.
  Object.defineProperty(globalThis.setTimeout, promisify.custom,
    Object.getOwnPropertyDescriptor(native.setTimeout, promisify.custom))
  globalThis.setInterval = function(callback, delay, ...args) {
    return createTimer(true, callback, delay, ...args)
  }
  globalThis.clearTimeout = function(handle) {
    return clearTimer(handle, native.clearTimeout)
  }
  globalThis.clearInterval = function(handle) {
    return clearTimer(handle, native.clearInterval)
  }
}
