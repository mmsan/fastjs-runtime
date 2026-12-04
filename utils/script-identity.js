/**
 * Durable execution attribution. This context is not an authorization grant.
 * Functional entry points switch identity; ordinary helpers inherit it.
 */
import {AsyncLocalStorage} from 'node:async_hooks'
import {canonicalFeatureId, canonicalBase62FeatureId, base62FeatureId} from './feature-id.js'
import {runWithScriptTimers, bindScriptTimerCallback} from './script-timers.js'

const contexts = new AsyncLocalStorage()
const assignments = new Map()
let assignMissingIdentity

function fail(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

const canonicalId = value => typeof value !== 'string' ? null : value.length === 22
  ? canonicalBase62FeatureId(value) : [32, 36].includes(value.length) ? canonicalFeatureId(value) : null

function normalize(identity) {
  if(!identity || !['script', 'project'].includes(identity.kind) ||
    typeof identity.entryFile !== 'string' || !identity.entryFile ||
    identity.entryFile.length > 4096 || identity.entryFile.includes('\0') ||
    !['javascript', 'python', 'csharp'].includes(identity.language)) {
    throw fail('FAST_SCRIPT_IDENTITY_UNKNOWN', 'The executing script identity is unknown.')
  }
  const scriptId = identity.scriptId == null ? null : canonicalId(identity.scriptId)
  const sourceId = identity.sourceId ?? (typeof identity.scriptId === 'string' && identity.scriptId.length === 22 ? identity.scriptId : undefined)
  if(identity.scriptId != null && !scriptId || identity.kind === 'project' && scriptId !== null) {
    throw fail('FAST_SCRIPT_IDENTITY_INVALID', 'The executing script ID is invalid.')
  }
  if(sourceId !== undefined && canonicalId(sourceId) !== scriptId) throw fail('FAST_SCRIPT_IDENTITY_INVALID', 'The source and persistent script IDs differ.')
  return Object.freeze({...identity, scriptId, ...(sourceId !== undefined ? {sourceId} : {})})
}

/** Called by the existing Host-backed source-identity controller at startup. */
export function setScriptIdentityResolver(resolver) {
  if(resolver !== undefined && typeof resolver !== 'function') throw new TypeError('A source identity resolver is required.')
  assignMissingIdentity = resolver
}

/** Returns immutable attribution, including a known missing ID, without writing source. */
export function currentScriptIdentity() { return contexts.getStore()?.identity }

/** Keeps source Base62 spelling when available; never creates a new script ID. */
export function scriptIdentityDisplayId(identity = currentScriptIdentity()) {
  if(!identity?.scriptId) return undefined
  return identity.sourceId ?? base62FeatureId(identity.scriptId)
}

/** A captured context retains a subsequently verified persistent ID for delayed work. */
export function captureScriptContext() { return contexts.getStore() }

/** Runs a managed entry, restoring its caller for synchronous and asynchronous results. */
export function runWithScriptIdentity(identity, callback, ...args) {
  if(typeof callback !== 'function') throw new TypeError('An entry callback is required.')
  const normalized = normalize(identity)
  return runWithScriptTimers(normalized.kind === 'script' ? normalized.entryFile : undefined, () => {
    const runTimers = bindScriptTimerCallback((work, ...values) => work(...values))
    return contexts.run({identity: normalized, runTimers}, callback, ...args)
  })
}

/** Explicit project initialization is the only entry that may use the empty DB scope. */
export function runWithProjectIdentity(identity, callback, ...args) {
  return runWithScriptIdentity({...identity, kind: 'project', scriptId: null}, callback, ...args)
}

/** Captures registration attribution instead of inheriting the event dispatcher's context. */
export function bindScriptCallback(callback) {
  if(typeof callback !== 'function') throw new TypeError('A callback is required.')
  const captured = captureScriptContext()
  // Unknown registration remains unknown even when another entry dispatches it.
  return bindScriptTimerCallback(function(...args) { return contexts.run(captured, () => callback.apply(this, args)) })
}

/** Keeps cleanup attribution while allowing its awaited timers to finish after revocation. */
export function bindScriptDisposer(callback) {
  if(typeof callback !== 'function') throw new TypeError('A cleanup callback is required.')
  const captured = captureScriptContext()
  return function(...args) {
    return runWithScriptTimers(undefined, () => contexts.run(captured, () => callback.apply(this, args)))
  }
}

/** Reads a captured attribution without creating an identity or granting authorization. */
export function scriptIdentityForContext(context = captureScriptContext()) { return context?.identity }

/** Runs queued internal work with the original entry, including its resolved ID. */
export function runWithScriptContext(context, callback, ...args) {
  if(!context?.identity) throw fail('FAST_SCRIPT_IDENTITY_UNKNOWN', 'The executing script identity is unknown.')
  if(typeof callback !== 'function') throw new TypeError('A callback is required.')
  const run = () => contexts.run(context, callback, ...args)
  return context.runTimers ? context.runTimers(run) : run()
}

/** Resolves storage ownership before any read/write, never falling back to project scope. */
export async function resolveScriptIdentity(context = captureScriptContext()) {
  if(!context?.identity) throw fail('FAST_SCRIPT_IDENTITY_UNKNOWN', 'The executing script identity is unknown.')
  const identity = context.identity
  if(identity.kind === 'project' || identity.scriptId) return identity
  if(typeof assignMissingIdentity !== 'function') {
    throw fail('FAST_SCRIPT_IDENTITY_WRITE_UNAVAILABLE', 'A persistent script ID must be written before using script storage.')
  }
  const key = JSON.stringify([identity.projectRoot || '', identity.libraryId || '', identity.entryFile, identity.sourceRevision || ''])
  let pending = assignments.get(key)
  if(!pending) {
    pending = Promise.resolve().then(() => assignMissingIdentity(identity)).then(result => {
      const rawId = typeof result === 'string' ? result : result?.scriptId ?? result?.id
      const scriptId = canonicalId(rawId)
      if(!scriptId) throw fail('FAST_SCRIPT_IDENTITY_WRITE_UNCONFIRMED', 'The persistent script identity write was not confirmed.')
      const sourceId = typeof result === 'object' ? result?.sourceId : typeof rawId === 'string' && rawId.length === 22 ? rawId : undefined
      if(sourceId !== undefined && canonicalId(sourceId) !== scriptId) throw fail('FAST_SCRIPT_IDENTITY_WRITE_UNCONFIRMED', 'The written source ID differs from the persistent identity.')
      return {scriptId, sourceId}
    })
    assignments.set(key, pending)
    const forget = () => { if(assignments.get(key) === pending) assignments.delete(key) }
    // Coalesce concurrent assignments only. A later missing-ID entry must
    // verify the source again rather than reuse a stale write receipt.
    pending.then(forget, forget)
  }
  const assigned = await pending
  context.identity = normalize({...identity, ...assigned})
  return context.identity
}

/** Converts only a resolved identity into the existing project's database scope. */
export function scriptStorageScope(identity = currentScriptIdentity()) {
  if(!identity) throw fail('FAST_SCRIPT_IDENTITY_UNKNOWN', 'The executing script identity is unknown.')
  if(identity.kind === 'project' && identity.scriptId === null) return ''
  const id = canonicalId(identity.scriptId)
  if(identity.kind !== 'script' || !id) throw fail('FAST_SCRIPT_IDENTITY_MISSING', 'A persistent script ID is required for script storage.')
  return id
}
