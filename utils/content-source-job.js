import {waitContentSourceReady} from './content-source-ready.js'
/** Admitted background work for content sources only; ordinary node-init stays awaited; host-init owns Host-scoped jobs. */
import {assertFeatureEnabled, featureForFile, withFeatureInvocation} from './feature-runtime.js'
import {trackContentSourceStartup, withContentRegistrationScope, traceContentLifecycle} from './content-items.js'
import {currentCredentialSession} from './open-service-auth.js'

/** Return immediately, retaining an explicit readiness promise and a draining disposer. */
export function startContentSourceJob(start, {onError = () => {}} = {}) {
  const owner = trackContentSourceStartup()
  const session = currentCredentialSession()
  if(!owner?.id || !session || typeof start !== 'function') throw new Error('Content loading requires an admitted source and host session')
  const abort = new AbortController()
  const resources = []
  const operations = new Set()
  let status = 'loading', failure, cleanupFailure, disposal
  traceContentLifecycle('provider-start')
  function assertCurrent() {
    abort.signal.throwIfAborted()
    assertFeatureEnabled(owner.file, owner.snapshot)
    const current = featureForFile(owner.file)
    if(currentCredentialSession() !== session || current?.id !== owner.id || current.sourceRevision !== owner.sourceRevision)
      throw new Error('Content loading belongs to an obsolete source or host session')
  }
  function own(resource) {
    if(!resource || typeof resource.dispose !== 'function') throw new Error('Content resource must be disposable')
    resources.push(resource)
    return resource
  }
  function invoke(callback, acquire = false) {
    assertCurrent()
    const operation = withFeatureInvocation(owner.file, async invocation => {
      assertCurrent()
      const value = await withContentRegistrationScope(assertCurrent, abort.signal, callback)
      // Record an acknowledged resource even if disposal won the race with its RPC.
      if(acquire) own(value)
      assertCurrent()
      return value
    }, owner.snapshot)
    operations.add(operation)
    operation.finally(() => operations.delete(operation)).catch(() => {})
    return operation
  }
  async function release() {
    const errors = []
    while(resources.length) {
      try { await resources.pop().dispose() } catch(error) { errors.push(error) }
    }
    if(errors.length) { cleanupFailure = new AggregateError(errors, 'Content resource cleanup was not confirmed'); throw cleanupFailure }
  }
  const ready = new Promise(resolve => setImmediate(resolve)).then(async () => {
    await waitContentSourceReady(abort.signal, session)
    assertCurrent()
    await start({signal: abort.signal, assertCurrent, own, invoke: callback => invoke(callback), acquire: callback => invoke(callback, true)})
    assertCurrent()
    status = 'ready'
    traceContentLifecycle('provider-ready')
  }).catch(async error => {
    failure = error
    traceContentLifecycle("provider-error",{code:error?.code||"UNCLASSIFIED"})
    const cancelled = abort.signal.aborted || currentCredentialSession() !== session
    status = cancelled ? 'disposed' : 'error'
    abort.abort(error)
    await Promise.allSettled([...operations])
    try { await release() } catch(cleanupError) { failure = new AggregateError([error, cleanupError], 'Content loading and cleanup failed') }
    if(!cancelled) { try { onError(failure) } catch {} }
    throw failure
  })
  // Startup does not await readiness; retain an observable rejection without an unhandled one.
  ready.catch(() => {})
  return Object.freeze({
    ready,
    get status() { return status },
    get error() { return failure },
    dispose() {
      if(disposal) return disposal
      traceContentLifecycle('provider-dispose')
      abort.abort()
      status = 'disposed'
      disposal = (async () => {
        await ready.catch(() => {})
        await Promise.allSettled([...operations])
        await release()
        if(cleanupFailure) throw cleanupFailure
      })()
      return disposal
    },
  })
}
