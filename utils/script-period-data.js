/** Fixed-date, entry-owned automatic JSON objects with observable persistence. */
import {setTimeout, clearTimeout} from 'node:timers'
import {captureScriptContext, scriptIdentityForContext, resolveScriptIdentity, scriptStorageScope,
  runWithScriptContext} from './script-identity.js'

const own = (value, key) => Object.hasOwn(value, key)
const plain = value => value !== null && typeof value === 'object' &&
  (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
function failure(code, message) { return Object.assign(new Error(message), {code}) }
function jsonClone(value) {
  const active = new WeakSet()
  function validate(item) {
    if(item === null || item === undefined || typeof item === 'string' || typeof item === 'boolean') return
    if(typeof item === 'number' && Number.isFinite(item)) return
    if(item instanceof Date && Number.isFinite(item.getTime())) return
    if(item && typeof item === 'object' && active.has(item)) throw failure('FAST_STORAGE_OBJECT_VALUE', 'Circular automatic data cannot be persisted.')
    if(!plain(item) || Object.getOwnPropertySymbols(item).length) {
      throw failure('FAST_STORAGE_OBJECT_VALUE', 'Automatic data supports finite JSON values, valid dates, and acyclic plain objects.')
    }
    active.add(item)
    for(const key of Object.keys(item)) validate(item[key])
    active.delete(item)
  }
  validate(value)
  const text = JSON.stringify(value)
  if(text === undefined) throw failure('FAST_STORAGE_OBJECT_VALUE', 'The value is not persistable JSON.')
  return JSON.parse(text)
}

export function createPeriodDataStore({storeForIdentity, bucketForPeriod, expiresAtForDailyBucket, onError = () => {}, delay = 1000,
  schedule = (callback, milliseconds) => setTimeout(callback, milliseconds), cancel = clearTimeout} = {}) {
  if(typeof storeForIdentity !== 'function' || typeof bucketForPeriod !== 'function') throw new TypeError('Storage and period providers are required.')
  const entries = new Map(), states = new WeakMap()
  let disposed = false

  function keyFor(identity, period, bucket) {
    const owner = identity.scriptId ?? (identity.kind === 'project' ? '' : 'pending:' + JSON.stringify([identity.entryFile, identity.sourceRevision || '']))
    return JSON.stringify([owner, period, bucket])
  }
  function documentFrom(record) {
    if(!record) return {}
    if(record.type !== 'string') throw failure('FAST_STORAGE_OBJECT_TYPE', 'The automatic data key has a different storage type.')
    let value
    try { value = JSON.parse(record.value) } catch { throw failure('FAST_STORAGE_OBJECT_INVALID', 'The stored automatic data is invalid JSON.') }
    if(!plain(value) || Array.isArray(value)) throw failure('FAST_STORAGE_OBJECT_INVALID', 'The stored automatic data must be an object.')
    return jsonClone(value)
  }
  function replaceRoot(state, value) {
    state.silent = true
    try {
      for(const key of Object.keys(state.target)) delete state.target[key]
      for(const [key, entry] of Object.entries(value)) Object.defineProperty(state.target, key, {value: entry, writable: true, enumerable: true, configurable: true})
    } finally { state.silent = false }
  }
  function report(state, error) {
    state.error = error
    try { runWithScriptContext(state.context, () => onError(error, stateFor(state.proxy))) } catch { /* Reporting cannot discard pending edits. */ }
  }
  function mark(state) {
    if(state.silent) return
    state.generation++
    state.dirty = true
    if(!state.timer && !disposed) {
      state.timer = schedule(() => { state.timer = undefined; flush(state.proxy).catch(() => {}) }, delay)
      state.timer?.unref?.()
    }
  }
  function wrap(state, object) {
    if(!plain(object)) return object
    if(state.proxies.has(object)) return state.proxies.get(object)
    const proxy = new Proxy(object, {
      get(target, key, receiver) { return wrap(state, Reflect.get(target, key, receiver)) },
      set(target, key, value) {
        if(typeof key === 'symbol') throw failure('FAST_STORAGE_OBJECT_VALUE', 'Symbol properties cannot be persisted.')
        const input = state.targets.get(value) || value
        // Persisted JSON has one owner. Do not retain another script's proxy
        // or an external mutable object that can bypass this object's traps.
        const raw = input !== null && typeof input === 'object' ? jsonClone(input) : input
        if(typeof raw === 'function' || typeof raw === 'symbol' || typeof raw === 'bigint') throw failure('FAST_STORAGE_OBJECT_VALUE', 'The value is not persistable JSON.')
        if(raw !== undefined) jsonClone(raw)
        const old = target[key]
        if(own(target, key) && Object.is(old, raw)) return true
        const success = key === 'length' && Array.isArray(target)
          ? Reflect.set(target, key, raw)
          : Reflect.defineProperty(target, key, {value: raw, writable: true, enumerable: true, configurable: true})
        if(success) mark(state)
        return success
      },
      deleteProperty(target, key) {
        const existed = own(target, key), success = Reflect.deleteProperty(target, key)
        if(success && existed) mark(state)
        return success
      },
      defineProperty(target, key, descriptor) {
        if(typeof key === 'symbol' || !own(descriptor, 'value') || descriptor.get || descriptor.set || descriptor.enumerable === false || descriptor.configurable === false) {
          throw failure('FAST_STORAGE_OBJECT_VALUE', 'Automatic data supports ordinary enumerable JSON properties.')
        }
        if(descriptor.value !== undefined) jsonClone(descriptor.value)
        const value = descriptor.value !== undefined ? jsonClone(descriptor.value) : undefined
        const success = Reflect.defineProperty(target, key, {...descriptor, value, writable: true, enumerable: true, configurable: true})
        if(success) mark(state)
        return success
      },
      setPrototypeOf() { throw failure('FAST_STORAGE_OBJECT_VALUE', 'Automatic data prototypes cannot be changed.') },
      preventExtensions() { throw failure('FAST_STORAGE_OBJECT_VALUE', 'Automatic data must remain mutable.') },
    })
    state.proxies.set(object, proxy); state.targets.set(proxy, object); states.set(proxy, state)
    return proxy
  }
  function stateOf(object) {
    const state = states.get(object)
    if(!state) throw new TypeError('An automatic period data object is required.')
    return state
  }
  function stateFor(object) {
    const state = stateOf(object), identity = scriptIdentityForContext(state.context)
    return Object.freeze({scriptId: identity?.scriptId ?? null, period: state.period, bucket: state.bucket,
      pending: state.dirty, saving: Boolean(state.saving), ready: state.ready, revision: state.revision,
      error: state.error ? {code: state.error.code || 'FAST_STORAGE_WRITE_FAILED', message: state.error.message} : null})
  }
  function load(state, identity) {
    const store = storeForIdentity(identity), record = store.readRecord(state.name), value = documentFrom(record)
    if(state.dirty) {
      // A missing source ID creates a new namespace. Never overwrite data if
      // an existing namespace unexpectedly appears during its assignment.
      if(record) throw failure('FAST_STORAGE_CONFLICT', 'Automatic data appeared while the persistent script ID was being assigned.')
    } else replaceRoot(state, value)
    state.store = store; state.revision = record?.revision ?? null; state.ready = true
    const key = keyFor(identity, state.period, state.bucket), existing = entries.get(key)
    if(existing && existing !== state) throw failure('FAST_STORAGE_CONFLICT', 'Another live automatic data object owns this namespace.')
    entries.set(key, state)
  }
  function initialize(state) {
    const identity = scriptIdentityForContext(state.context)
    if(identity?.scriptId || identity?.kind === 'project') {
      scriptStorageScope(identity); load(state, identity); return Promise.resolve()
    }
    const task = resolveScriptIdentity(state.context).then(resolved => load(state, resolved))
    task.catch(error => report(state, error))
    return task
  }
  function get(period) {
    if(disposed) throw failure('FAST_STORAGE_CLOSED', 'Automatic data storage is closed.')
    if(!['today', 'week'].includes(period)) throw new TypeError('Use today or week.')
    const context = captureScriptContext(), identity = scriptIdentityForContext(context)
    if(!identity) throw failure('FAST_SCRIPT_IDENTITY_UNKNOWN', 'The executing script identity is unknown.')
    const bucket = bucketForPeriod(period)
    if(typeof bucket !== 'string' || !bucket || bucket.length > 128) throw new TypeError('A fixed date bucket is required.')
    const key = keyFor(identity, period, bucket)
    if(entries.has(key)) return entries.get(key).proxy
    const state = {context, period, bucket, name: '__data' + (period === 'today' ? 'Today' : 'Week') + ':' + bucket,
      expiresAt: period === 'today' ? expiresAtForDailyBucket?.(bucket) : undefined,
      ttl: (period === 'today' ? 3 : 21) * 86400, target: {}, generation: 0, dirty: false, ready: false,
      proxies: new WeakMap(), targets: new WeakMap(), revision: null}
    state.proxy = wrap(state, state.target)
    entries.set(key, state)
    try { state.initialization = initialize(state) } catch(error) { entries.delete(key); throw error }
    return state.proxy
  }
  async function flush(object) {
    const state = stateOf(object)
    if(state.saving) { await state.saving; if(state.dirty) return flush(object); return stateFor(object) }
    if(state.timer) { cancel(state.timer); state.timer = undefined }
    const work = (async () => {
      await state.initialization
      if(!state.dirty) return stateFor(object)
      const generation = state.generation, snapshot = JSON.stringify(state.target)
      try {
        const committed = state.store.compareAndSet(state.name, state.revision, snapshot, state.ttl, state.expiresAt)
        state.revision = committed.revision
      } catch(error) {
        if(error.code !== 'FAST_STORAGE_PERIOD_EXPIRED') throw error
        // A held proxy may outlive its bucket. Let pending autosaves drain without recreating it.
      }
      state.error = undefined
      if(state.generation === generation) state.dirty = false
      return stateFor(object)
    })()
    state.saving = work
    try { await work } catch(error) { report(state, error); throw error } finally { if(state.saving === work) state.saving = undefined }
    return stateFor(object)
  }
  async function retry(object) {
    const state = stateOf(object)
    if(!state.ready) {
      try { state.initialization = initialize(state) } catch(error) { report(state, error); throw error }
    }
    return flush(object)
  }
  async function update(object, updater) {
    const state = stateOf(object)
    if(typeof updater !== 'function') throw new TypeError('A synchronous updater is required.')
    await state.initialization
    if(state.dirty) throw failure('FAST_STORAGE_PENDING_CHANGES', 'Save or resolve pending edits before an atomic data update.')
    const generation = state.generation
    let next
    const record = state.store.atomicUpdateRecord(state.name, text => {
      const value = text === null ? {} : documentFrom({type: 'string', value: text})
      const result = updater(value)
      if(result && typeof result.then === 'function') throw failure('FAST_STORAGE_ASYNC_UPDATE', 'An atomic updater must be synchronous.')
      next = jsonClone(result === undefined ? value : result)
      if(!plain(next) || Array.isArray(next)) throw failure('FAST_STORAGE_OBJECT_VALUE', 'Automatic data must remain an object.')
      if(state.generation !== generation) throw failure('FAST_STORAGE_PENDING_CHANGES', 'The updater changed the live automatic data object.')
      return JSON.stringify(next)
    }, state.ttl, state.expiresAt)
    replaceRoot(state, next); state.revision = record.revision; state.error = undefined
    return state.proxy
  }
  return Object.freeze({get, flush, retry, update, state: stateFor,
    /** Wait for every pending/in-flight save, including when another bucket fails. */
    async flushAll() {
      const results = await Promise.allSettled([...new Set(entries.values())]
        .filter(state => state.dirty || state.saving).map(state => flush(state.proxy)))
      const errors = results.filter(result => result.status === 'rejected').map(result => result.reason)
      if(errors.length) throw new AggregateError(errors, 'Automatic data flush failed.')
      return results.map(result => result.value)
    },
    dispose() { disposed = true; for(const state of new Set(entries.values())) if(state.timer) { cancel(state.timer); state.timer = undefined } },
  })
}
