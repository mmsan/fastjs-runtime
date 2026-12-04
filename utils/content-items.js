/** Runtime-owned dynamic entries. Scripts supply content, never provider identity. */
import fs from 'node:fs'
import {AsyncLocalStorage} from 'node:async_hooks'
import {createHash} from 'node:crypto'
import {captureFeatureRegistration, assertFeatureEnabled, featureForFile, withFeatureInvocation, assertFeatureContinuation} from './feature-runtime.js'

const sources = new Map()
const providerFiles = new Set()
const versions = new Map()
const pendingSources = new Map()
const actions = new Map()
let highestActionSequence = 0
let transport
let diagnosticSequence = 0
const diagnosticEvents = new Set(['attempt','ack','retry','provider-start','provider-ready','provider-error','provider-dispose','provider-withdraw','provider-cleanup','provider-main','authority-invalidated','configuration-changed','source-changed'])
const diagnosticCodes = new Set(['CONTENT_CATALOG_CHANGED','CONTENT_REGISTRATION_NOT_READY','CONTENT_REGISTRATION_TIMEOUT','CONTENT_REGISTRATION_UNAVAILABLE','CONTENT_REGISTRATION_TRANSPORT_UNAVAILABLE','CONTENT_REGISTRATION_CANCELLED','CONTENT_REGISTRATION_INVALID','CONTENT_REGISTRATION_IO_FAILED','CONTENT_REGISTRATION_FAILED','CONTENT_CORE_FAILED','CONTENT_ITEMS_INVALID','FAST_SCRIPT_NOT_AUTHORIZED','HOST_SESSION_EXPIRED','COMMIT_OUTCOME_UNKNOWN','CONTENT_WITHDRAWAL_SUPERSEDED','CONTENT_REGISTRATION_ACK_INVALID','UNCLASSIFIED'])
export function traceContentLifecycle(event, {attempt,version,count,code} = {}) {
  if(!diagnosticEvents.has(event)) return
  if(['attempt','ack','provider-start','provider-ready','provider-main','provider-dispose','provider-withdraw','provider-cleanup','configuration-changed','source-changed'].includes(event) && process.env.FAST_SEARCH_TIMING !== '1') return
  const detail={operation:'contentLifecycle',sequence:++diagnosticSequence,event}
  for(const [key,value] of Object.entries({attempt,version,count})) if(Number.isSafeInteger(value)&&value>=0)detail[key]=value
  if(code!==undefined)detail.code=diagnosticCodes.has(code)?code:'UNCLASSIFIED'
  try{console.info(JSON.stringify(detail))}catch{}
}
const registrationScope = new AsyncLocalStorage()
const recoverableRegistrationCodes = new Set([
  'CONTENT_CATALOG_CHANGED', 'CONTENT_REGISTRATION_NOT_READY', 'CONTENT_REGISTRATION_TIMEOUT',
  'CONTENT_REGISTRATION_UNAVAILABLE', 'CONTENT_REGISTRATION_TRANSPORT_UNAVAILABLE',
])
/** Carries cancellation only; admission and registration authority remain independently validated. */
export function withContentRegistrationScope(assertCurrent, signal, callback) {
  return registrationScope.run({assertCurrent, signal}, callback)
}
function registrationDelay(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if(signal?.aborted) return reject(signal.reason || new Error('Content loading cancelled'))
    const finish = error => { clearTimeout(timer); signal?.removeEventListener('abort', abort); error ? reject(error) : resolve() }
    const abort = () => finish(signal.reason || new Error('Content loading cancelled'))
    const timer = setTimeout(() => finish(), milliseconds)
    signal?.addEventListener('abort', abort, {once: true})
  })
}
const fail = (message, code = 'CONTENT_ITEMS_INVALID') => { throw Object.assign(new Error(message), {code}) }
const keyOf = (scriptId, sourceId) => JSON.stringify([scriptId, sourceId])
const text = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit && !value.includes('\0')
// Host-owned icon names only; no paths, URLs or caller-supplied glyphs.
const contentIcons = new Set(['js', 'markdown', 'text', 'file', 'directory', 'link', 'code', 'python', 'image', 'video', 'audioFile', 'zip', 'word', 'excel', 'ppt'])

/** Validate and copy the entire replacement before changing any visible state. */
export function validateContentItems(items) {
  if(!Array.isArray(items) || items.length > 10000) fail('Content item count exceeds the limit')
  const seen = new Set()
  const result = items.map(item => {
    if(!item || Object.getPrototypeOf(item) !== Object.prototype ||
      Object.keys(item).some(key => !['id', 'name', 'keywords', 'target', 'actions', 'icon'].includes(key)) ||
      !text(item.id, 256) || !text(item.name, 512) || !text(item.target, 32767) || seen.has(item.id) ||
      !Array.isArray(item.actions) || !item.actions.length || item.actions.length > 2 ||
      !item.actions.includes('open') || item.actions.some(action => !['open', 'edit'].includes(action)) || new Set(item.actions).size !== item.actions.length ||
      item.keywords !== undefined && (!Array.isArray(item.keywords) || item.keywords.length > 32 || item.keywords.some(word => !text(word, 256)) || new Set(item.keywords).size !== item.keywords.length)) fail('Invalid content item')
    seen.add(item.id)
    return Object.freeze({id: item.id, name: item.name, keywords: Object.freeze([...(item.keywords || [])]), target: item.target, actions: Object.freeze([...item.actions]),
      ...(Object.hasOwn(item, 'icon') ? {icon: contentIcons.has(item.icon) ? item.icon : 'js'} : {})})
  })
  if(Buffer.byteLength(JSON.stringify(result)) > 8 * 1024 * 1024 - 4096) fail('Content items exceed the transport limit')
  return Object.freeze(result)
}

function assertOwner(owner) {
  assertFeatureEnabled(owner.file, owner.snapshot)
  const current = featureForFile(owner.file)
  if(current?.id !== owner.id || current.sourceRevision !== owner.sourceRevision ||
    createHash('sha256').update(fs.readFileSync(owner.file)).digest('hex') !== owner.sourceRevision) fail('Content source was reloaded')
}
function assertCurrent(source) {
  if(sources.get(source.key) !== source) fail('Content source was replaced or disposed')
  assertOwner(source.owner)
}
function nextVersion(key) {
  if(!versions.has(key) && versions.size >= 4096) fail('Content source history capacity reached; restart before more sources')
  const version = (versions.get(key) || 0) + 1
  if(!Number.isSafeInteger(version)) fail('Content source version exhausted')
  versions.set(key, version)
  return version
}
async function publish(source, items, version, withdrawn = false) {
  if(!transport) fail('Content transport is not ready', withdrawn ? 'CONTENT_REGISTRATION_NOT_READY' : undefined)
  const generation = source.generation
  const sameHost = () => source.session && source.session === transport.session() && generation === transport.generation()
  if(!sameHost()) fail('Content registration belongs to an obsolete host session', withdrawn ? 'HOST_SESSION_EXPIRED' : undefined)
  const payload = {scriptId: source.owner.id, sourceId: source.sourceId, version, items, ...(withdrawn ? {withdrawn: true} : {})}
  const scope = withdrawn ? undefined : registrationScope.getStore()
  function assertLive() {
    if(!sameHost()) fail('Content host generation changed', withdrawn ? 'HOST_SESSION_EXPIRED' : undefined)
    if(withdrawn && versions.get(source.key) !== version) fail('Content withdrawal was superseded', withdrawn ? 'CONTENT_WITHDRAWAL_SUPERSEDED' : undefined)
    if(!withdrawn) {
      scope?.signal?.throwIfAborted()
      scope?.assertCurrent()
      assertOwner(source.owner)
      if(pendingSources.get(source.key) !== source && sources.get(source.key) !== source) fail('Content source was replaced or disposed')
    }
  }
  let result
  // Only this versioned metadata snapshot is replayed. Never repeat a caller callback or item action.
  for(let attempt = 0; ; attempt++) {
    assertLive()
    try { traceContentLifecycle("attempt",{attempt:attempt+1,version,count:items.length}); result = await transport.register(payload); break }
    catch(error) {
      assertLive()
      if(attempt >= 2 || !recoverableRegistrationCodes.has(error?.code) ||
        withdrawn && (error.code !== 'CONTENT_CATALOG_CHANGED' || error.hostRejected !== true || versions.get(source.key) !== version)) throw error
      traceContentLifecycle("retry",{attempt:attempt+1,version,code:error.code});
      await registrationDelay(attempt === 0 ? 250 : 750, scope?.signal)
    }
  }
  assertLive()
  if(result?.version !== version || result?.count !== items.length) fail('Content registration acknowledgement is invalid', withdrawn ? 'CONTENT_REGISTRATION_ACK_INVALID' : undefined)
  traceContentLifecycle("ack",{version,count:items.length});
  return result
}
async function replace(source, items) {
  assertCurrent(source)
  const validated = validateContentItems(items)
  const total = [...sources.values()].reduce((count, other) => count + (other === source ? validated.length : other.items.length), 0)
  if(total > 20000) fail('Runtime content item limit exceeded')
  const version = nextVersion(source.key)
  // Register mutations are idempotent versions, not item actions. A timeout never retries an action.
  try { await publish(source, validated, version) }
  catch(error) {
    if(!error.hostRejected) await compensateUnknown(source, version)
    throw error
  }
  assertCurrent(source)
  if(version > source.version) { source.items = validated; source.version = version }
  return {registered: true, version}
}
/** Remove an unacknowledged snapshot with a newer tombstone; never repeat item actions. */
async function compensateUnknown(source, failedVersion) {
  if(versions.get(source.key) !== failedVersion) return
  const version = nextVersion(source.key)
  const current = sources.get(source.key)
  // Stop accepting both the old and uncertain snapshots immediately. An existing poller can replace again.
  if(current) { current.items = Object.freeze([]); current.version = version }
  try { await publish(source, [], version, true) }
  catch { globalThis.f?.error?.('Content registration outcome is unknown. Entries are blocked until the source refreshes or reconnects.', true) }
}

async function withdraw(source) {
  if(sources.get(source.key) !== source) return {removed: false}
  sources.delete(source.key)
  pendingSources.delete(source.key)
  const version = nextVersion(source.key)
  if(transport?.connected()) await publish(source, [], version, true)
  return {removed: true}
}

/** Track loading providers before their first snapshot, without publishing empty items. */
export function trackContentSourceStartup() {
  const owner = captureFeatureRegistration()
  if(!owner?.id || featureForFile(owner.file)?.category !== 'host-init') fail('Content loading requires an identified host-init feature')
  assertOwner(owner)
  providerFiles.add(owner.file)
  return owner
}

/** The caller's admitted host-init identity is the only provider namespace. */
export async function registerItems(request) {
  if(!request || Object.getPrototypeOf(request) !== Object.prototype || Object.keys(request).some(key => !['sourceId', 'items'].includes(key)) || !text(request.sourceId, 128)) fail('Invalid content source')
  const owner = captureFeatureRegistration()
  if(!owner?.id || featureForFile(owner.file)?.category !== 'host-init') fail('Content registration requires an identified host-init feature')
  assertOwner(owner)
  const items = validateContentItems(request.items)
  const key = keyOf(owner.id, request.sourceId)
  if(!sources.has(key) && sources.size >= 128) fail('Runtime content source limit exceeded')
  if([...sources.values()].reduce((total, source) => total + (source.key === key ? 0 : source.items.length), items.length) > 20000) fail('Runtime content item limit exceeded')
  const source = {key, owner, sourceId: request.sourceId, items: [], version: 0,
    generation: transport?.generation(), session: transport?.session()}
  if(!source.session || !source.generation) fail('Content host session is not ready')
  const previous = sources.get(key)
  const version = nextVersion(key)
  providerFiles.add(owner.file)
  pendingSources.set(key, source)
  try {
    await publish(source, items, version)
    assertOwner(owner)
    if(pendingSources.get(key) !== source || sources.get(key) !== previous) fail('Content registration was superseded')
    source.items = items
    source.version = version
    sources.set(key, source)
    if(pendingSources.get(key) === source) pendingSources.delete(key)
  } catch(error) {
    if(!error.hostRejected) await compensateUnknown(source, version)
    // Keep unknown publications for later lifecycle withdrawal. Confirmed rejects preserve the prior owner.
    if(error.hostRejected && pendingSources.get(key) === source) pendingSources.delete(key)
    throw error
  }
  return Object.freeze({replace: items => replace(source, items), dispose: () => withdraw(source)})
}

/** Source-only refresh is limited to content providers, leaving unrelated startup behavior unchanged. */
export function hasFeatureContent(file) { return providerFiles.has(file) }

/** Called before cleanup/reload, so old timers cannot publish during an await. */
export async function withdrawFeatureContent(file) {
  if(!fs.existsSync(file)) providerFiles.delete(file)
  const owned = new Map([...sources, ...pendingSources].filter(([, source]) => source.owner.file === file))
  const pending = []
  for(const [key, source] of owned) {
    sources.delete(key)
    pendingSources.delete(key)
    const version = nextVersion(key)
    if(!transport?.connected() || source.session !== transport.session() || source.generation !== transport.generation()) continue
    pending.push(publish(source, [], version, true).catch(error => {
      const code = diagnosticCodes.has(error?.code) ? error.code : 'UNCLASSIFIED'
      const hostRejected = error?.hostRejected === true
      if(code === 'CONTENT_WITHDRAWAL_SUPERSEDED' || (code === 'HOST_SESSION_EXPIRED' && !hostRejected &&
        (source.session !== transport?.session() || source.generation !== transport?.generation()))) return
      const detail = {scriptId: source.owner.id, sourceId: source.sourceId, version, code, hostRejected}
      globalThis.f?.error?.('Content withdrawal failed ' + JSON.stringify(detail), false)
    }))
  }
  await Promise.allSettled(pending)
}

/** Inject only the existing authenticated configuration bridge. */
export function configureContentItems(value) { transport = value }

/** Exact registered owner and target dispatch; a request ID is consumed before effects begin. */
export async function contentItemAction(payload) {
  if(!payload || !text(payload.requestId, 128) || !Number.isSafeInteger(payload.actionSequence) || payload.actionSequence <= 0 || !Number.isSafeInteger(payload.version) || payload.version <= 0 ||
    !text(payload.scriptId, 128) || !text(payload.sourceId, 128) || !text(payload.id, 256) || !['open', 'edit'].includes(payload.action)) fail('Invalid content action')
  const requestKey = payload.actionSequence
  if(requestKey <= highestActionSequence - 4096) fail('Content action replay window expired')
  const fingerprint = JSON.stringify([payload.requestId, payload.scriptId, payload.sourceId, payload.version, payload.id, payload.action, payload.target])
  const old = actions.get(requestKey)
  if(old) {
    if(old.fingerprint !== fingerprint) fail('Content request identity was reused')
    return old.promise
  }
  highestActionSequence = Math.max(highestActionSequence, requestKey)
  for(const sequence of actions.keys()) if(sequence <= highestActionSequence - 4096) actions.delete(sequence)
  const source = sources.get(keyOf(payload.scriptId, payload.sourceId))
  if(!source || source.version !== payload.version) fail('Content entry is stale')
  assertCurrent(source)
  const item = source.items.find(item => item.id === payload.id)
  if(!item || item.target !== payload.target || !item.actions.includes(payload.action)) fail('Content action does not match its registered entry')
  const promise = Promise.resolve().then(() => withFeatureInvocation(source.owner.file, async invocation => {
    assertCurrent(source)
    const module = transport?.module(source.owner.file)
    assertFeatureContinuation(source.owner.file, invocation)
    assertCurrent(source)
    if(source.version !== payload.version || typeof module?.onItemAction !== 'function') fail('Content action handler is unavailable or stale')
    await module.onItemAction({sourceId: source.sourceId, id: item.id, action: payload.action, target: item.target})
    return {handled: true}
  }, source.owner.snapshot))
  actions.set(requestKey, {fingerprint, promise})
  return promise
}

/** Transport generations are already authenticated and cannot replay prior actions. */
export function expireContentItemActions() { actions.clear(); highestActionSequence = 0 }
