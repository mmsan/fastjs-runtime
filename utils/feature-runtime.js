import fs from 'node:fs'
import path from 'node:path'
import {randomUUID, createHash} from 'node:crypto'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {AsyncLocalStorage} from 'node:async_hooks'
import {createRequire} from 'node:module'
import {parseFeatureSource, packageModuleSpecifiers, packageFacadeMembers, staticModuleSpecifiers, validateConfigValue, isConfigValuePresent, ensureFeatureId, featureDirectories, isFeatureId} from './feature-metadata.js'

import {canonicalFeatureId, matchesFeatureIdQuery} from './feature-id.js'
import {parseConfigYaml} from './config-web/yaml.js'
import {runWithScriptIdentity} from './script-identity.js'
import {captureScriptModule, waitScriptModule, importScriptModule, invalidateScriptModule, isScriptModuleCurrent} from './script-modules.js'
import {invalidateScriptTimers} from './script-timers.js'

export {featureDirectories}
/** Distinguishes revoked work from other admission failures at command boundaries. */
function invocationError(staleInvocation = false) {
  const error = new Error('Script invocation is no longer current')
  error.code = 'FAST_SCRIPT_NOT_AUTHORIZED'
  if(staleInvocation) error.staleInvocation = true
  throw error
}
const descriptors = new Map()
const states = new Map()
let roots = []
let hostCall
let sourceChangeHandler
let changeHandler
let refreshing = Promise.resolve()
let refreshActive = false
let applyingChanges = false
let refreshFollowUp
let startupTiming
let startupRefreshCount = 0
let refreshRequested = false
let initialized = false
let readOnlyInventory = false
let prepareInventory
let resolveStaticImport
let onConfigurationRequired
let beforeInvocation
let dataReady
let refreshSource
const invalidSources = new Set()
const configurationNotices = new WeakSet()
let authorityEpoch = 0
let invocationEpoch = 0
let hostAuthoritySuspended = false
const identityProbes = new Map()
let identityRefreshTimer
const invocationContext = new AsyncLocalStorage()
const invocationRecords = new WeakMap()
const moduleSources = new Map()
const activeInvocations = new Set()
let packageBarrier
const packageEventRevisions = new Map()
const packageLifecycle = new AsyncLocalStorage()
export function setPackageInstallBarrier(plan) {
  if(!plan && packageBarrier) for(const file of packageBarrier.files) {
    try { packageEventRevisions.set(file,createHash('sha256').update(fs.readFileSync(file)).digest('hex')) } catch { packageEventRevisions.delete(file) }
  }
  packageBarrier = plan
}
export function packageInstallEventBlocked(file) {
  if(packageBarrier) return true
  if(!file || !packageEventRevisions.has(file)) return false
  try { if(createHash('sha256').update(fs.readFileSync(file)).digest('hex')===packageEventRevisions.get(file)) return true } catch {}
  packageEventRevisions.delete(file)
  return false
}
export function withPackageInstallLifecycle(callback) { return packageLifecycle.run(true,callback) }
export async function drainPackageInvocations(plan) {
  const deadline = Date.now() + 5000
  while([...activeInvocations].some(record => plan.features.includes(record.identity.file))) {
    if(Date.now() >= deadline) throw Object.assign(new Error('An affected script is still running; retry installation when it finishes'),{code:'PACKAGE_INSTALL_BUSY'})
    await new Promise(resolve => setTimeout(resolve,10))
  }
}
/** The current graph is parsed as data, never imported; reverse owners include helper resources. */
export function packageInstallPlan(payload, watchTargets = new Map(), utilityProviders = new Map()) {
  if(!initialized || refreshActive || refreshRequested) throw Object.assign(new Error('Feature inventory is not settled'),{code:'PACKAGE_INSTALL_BUSY'})
  if(!(utilityProviders instanceof Map) || utilityProviders.size > 2048) throw new Error('Invalid private utility provider inventory')
  const root = roots.find(item => item.key === payload.libraryId.toLowerCase() && path.resolve(payload.destinationRoot).toLowerCase() === item.path.toLowerCase())
  if(!root) throw new Error('The installation library is not active')
  for(const item of roots) {
    const stat=fs.statSync(item.path,{bigint:true})
    if(fs.realpathSync(item.path)!==item.path || `${stat.dev}:${stat.ino}`!==item.object || libraryIdentity(item.path)!==item.key) throw new Error('Library identity changed')
  }
  const changed = payload.files.map(file=>path.resolve(root.path,file))
  if(payload.dataOwners) for(const descriptor of descriptors.values()) if(payload.dataOwners.includes(canonicalFeatureId(descriptor.id)) && !changed.includes(descriptor.file)) changed.push(descriptor.file)
  const edges = new Map()
  let total = 0
  const inside = file => roots.some(item => { const relative = path.relative(item.path,file); return relative && !relative.startsWith('..') && !path.isAbsolute(relative) })
  function visit(file) {
    if(edges.has(file)) return
    if(edges.size >= 4096) throw new Error('Static dependency graph is too large')
    const dependencies = new Set([file.replace(/\.[^.\\/]+$/,'.i18n.yml')])
    edges.set(file,dependencies)
    if(!/\.(?:c?js|mjs)$/.test(file) || !fs.existsSync(file)) return
    if(!inside(file) || fs.realpathSync(file)!==file || fs.lstatSync(file).isSymbolicLink()) throw new Error('Linked dependency cannot be installed while running')
    const stat = fs.statSync(file)
    if(stat.size > 8*1024*1024 || (total += stat.size) > 64*1024*1024) throw new Error('Static dependency graph byte limit')
    const source = fs.readFileSync(file,'utf8')
    const library = roots.find(item => { const relative=path.relative(item.path,file); return relative && !relative.startsWith('..') && !path.isAbsolute(relative) })
    if(!library.runtime && utilityProviders.size) {
      for(const name of packageFacadeMembers(source)) {
        const target = utilityProviders.get(name)
        if(!target) continue
        const relative = path.relative(library.path, target)
        if(!relative || relative.startsWith('..') || path.isAbsolute(relative) || isFeatureFile(target)) throw new Error('Invalid private utility provider')
        dependencies.add(target); visit(target)
      }
    }
    // @package-file is library-relative, matching the Host exporter contract.
    let block = false
    for(const line of source.replace(/^\uFEFF/,'').split(/\r?\n/)) {
      const text=line.trim()
      if(block) { if(text.includes('*/')) block=false; continue }
      if(!text || text.startsWith('#!')) continue
      if(text.startsWith('/*')) {block=!text.includes('*/');continue}
      if(!text.startsWith('//')) break
      const match=text.match(/^\/\/\s*@package-file\s+(.+?)\s*$/)
      if(match) {const resource=match[1];const target=path.resolve(library.path,resource);const relative=path.relative(library.path,target);if(/[\\:]/.test(resource) || path.isAbsolute(resource) || !relative || relative.startsWith('..') || path.isAbsolute(relative))throw new Error('Unsafe package resource');dependencies.add(target);visit(target)}
    }
    for(const specifier of packageModuleSpecifiers(source)) {
      let target
      try {
        const resolved=resolveStaticImport ? resolveStaticImport(specifier,pathToFileURL(file).href) : specifier.startsWith('.') ? new URL(specifier,pathToFileURL(file)).href : undefined
        if(!resolved?.startsWith('file:')) continue
        target=fileURLToPath(resolved)
      } catch {
        try { target=createRequire(file).resolve(specifier) } catch { continue }
      }
      if(!inside(target) || /[\\/]node_modules[\\/]/.test(target)) continue
      dependencies.add(target); visit(target)
    }
  }
  for(const file of descriptors.keys()) visit(file)
  const affected = new Set(changed)
  for(const [owner,targets] of watchTargets) {
    if(targets.some(target => changed.some(file => {const relative=path.relative(target,file);return relative === '' || !relative.startsWith('..') && !path.isAbsolute(relative)}))) affected.add(owner)
  }
  let grew=true
  while(grew) { grew=false;for(const [file,dependencies] of edges) if(!affected.has(file) && [...dependencies].some(item=>affected.has(item))) {affected.add(file);grew=true} }
  return {files:changed,modules:[...affected],features:[...affected].filter(isFeatureFile),existingFeatures:[...affected].filter(file=>isFeatureFile(file) && descriptors.has(file) && fs.existsSync(file)),root:root.path}
}

/** Registers a new application identity once; installed runtime identities must already exist. */
export function libraryIdentity(root, allowCreate = false) {
  const packageFile = path.join(root, 'package.json')
  const text = fs.readFileSync(packageFile, 'utf8')
  const metadata = JSON.parse(text)
  const existing = metadata.fastgoto?.libraryId
  if(existing !== undefined) {
    if(typeof existing !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(existing)) throw Object.assign(new Error('Invalid fastgoto.libraryId in package.json'), {code: 'LIBRARY_ID_INVALID'})
    return existing.toLowerCase()
  }
  if(!allowCreate) throw Object.assign(new Error('Runtime package is missing fastgoto.libraryId'), {code: 'LIBRARY_ID_MISSING'})
  const id = randomUUID()
  metadata.fastgoto = {...metadata.fastgoto, libraryId: id}
  const temporary = packageFile + '.' + randomUUID() + '.tmp'
  fs.writeFileSync(temporary, JSON.stringify(metadata, null, 2) + '\n', {flag: 'wx'})
  try {
    if(fs.readFileSync(packageFile, 'utf8') !== text) throw new Error('package.json changed during identity registration; retry startup')
    fs.renameSync(temporary, packageFile)
  } finally {
    if(fs.existsSync(temporary)) fs.unlinkSync(temporary)
  }
  return id
}

/** The built-in source watcher is loader infrastructure, not a user feature. */
function infrastructureFile(file) {
  return roots.some(root => root.runtime && [path.join(root.path, 'watch', 'fast-watch.js'), path.join(root.path, 'node-init', 'full-screen-bridge.js')].includes(file))
}

/** Resolves source URLs to the registered Windows spelling without retaining loader queries. */
function sourcePath(value, inventory = descriptors) {
  const file = path.resolve(String(value).startsWith('file:') ? fileURLToPath(new URL(value)) : value)
  if(process.platform !== 'win32' || inventory.has(file)) return file
  const matches = [...inventory.keys()].filter(registered => registered.toLowerCase() === file.toLowerCase())
  return matches.length === 1 ? matches[0] : file
}

/** Returns the owning registered feature without guessing from the active command. */
export function featureForFile(value) {
  return descriptors.get(sourcePath(value))
}

/** Return a uniquely registered source by ID without loading or executing its module. */
export function featureForId(id) {
  const matches = [...descriptors.values()].filter(feature => matchesFeatureIdQuery(feature.id, id))
  return matches.length === 1 ? matches[0] : undefined
}

/** Identifies functional source files within the explicitly configured project roots. */
export function isFeatureFile(value) {
  const file = sourcePath(value)
  if(infrastructureFile(file)) return false
  return roots.some(root => {
    const relative = path.relative(root.path, file)
    return !relative.startsWith('..') && !path.isAbsolute(relative) &&
      featureDirectories.includes(relative.split(path.sep)[0]) && /\.(?:c?js|mjs)$/.test(file)
  })
}

/** Loads an explicitly selected adapter through the existing unique identity and grant registry. */
export async function loadFeatureById(id) {
  if(typeof id !== 'string') throw new TypeError('A feature UUID or registered compact alias is required')
  const matches = [...descriptors.values()].filter(feature => matchesFeatureIdQuery(feature.id, id))
  if(matches.length !== 1) throw new Error('Feature adapter identity is missing or duplicated')
  const feature = matches[0]
  return withFeatureInvocation(feature.file, async invocation => {
    const module = await loadFeatureModule(feature.file)
    assertFeatureContinuation(feature.file, invocation)
    return module
  })
}

/** Loads a managed namespace after prior cleanup, retaining its actual disposal hooks. */
export async function loadFeatureModule(value) {
  const file = sourcePath(value)
  const invocation = invocationContext.getStore()
  if(!isFeatureFile(file)) return import(pathToFileURL(file).href)
  assertFeatureContinuation(file, invocation)
  const category = featureForFile(file)?.category
  if(['node-init', 'host-init', 'system-init'].includes(category)) return import(pathToFileURL(file).href)
  const record = captureScriptModule(file)
  await waitScriptModule(record)
  assertFeatureContinuation(file, invocation)
  try {
    const module = await importScriptModule(record, () => import(pathToFileURL(file).href))
    assertFeatureContinuation(file, invocation)
    return module
  } catch(error) {
    if(isScriptModuleCurrent(record)) {
      const results = await Promise.allSettled([
        Promise.resolve().then(() => invalidateScriptTimers(file)), invalidateScriptModule(file),
      ])
      const failures = results.filter(result => result.status === 'rejected').map(result => result.reason)
      if(failures.length) throw new AggregateError([error, ...failures], 'Script initialization and cleanup failed.')
    }
    throw error
  }
}

/** Returns static descriptors for a functional category without loading source modules. */
export function featuresInCategory(category) {
  return [...descriptors.values()].filter(feature => feature.category === category)
}

/** Returns the identity/schema signature used to retain unchanged authorization snapshots. */
function featureSignature(feature) {
  if(!feature) return
  const schema = (feature.config || []).map(({field, type, required, hasDefaultValue, hasDefault, defaultValue}) => [field, type, required===true, required ? [hasDefaultValue,hasDefault,defaultValue] : null]).sort((a, b) => a[0].localeCompare(b[0]))
  return JSON.stringify([feature.id, feature.rootKey, feature.relativePath, schema, feature.category === 'api' ? feature.apiAllowedIPs : null])
}

/** Fingerprints verified module inputs for cache freshness only, never execution authority. */
export function featureModuleStateKey(value) {
  if(!isFeatureFile(value)) return
  const file = sourcePath(value)
  assertFeatureEnabled(file)
  const descriptor = descriptors.get(file)
  return createHash('sha256').update(JSON.stringify([featureSignature(descriptor), descriptor.sourceRevision, states.get(file)])).digest('hex')
}

/** Checks the current configuration/identity grant only; this is not invocation admission. */
export function assertFeatureEnabled(value, snapshot) {
  if(isFeatureFile(snapshot?.file || value) && dataReady && !dataReady()) invocationError()
  return assertFeatureConfiguration(value, snapshot)
}

/** Rejects stale or incomplete configuration before starting asynchronous admission work. */
function assertFeatureConfiguration(value, snapshot) {
  const file = snapshot?.file || sourcePath(value)
  if(!isFeatureFile(file)) return
  if(packageBarrier && !packageLifecycle.getStore() && packageBarrier.features.includes(file) && !activeInvocations.has(invocationRecords.get(invocationContext.getStore()))) invocationError()
  const descriptor = descriptors.get(file)
  const state = states.get(file)
  const obsolete = snapshot !== undefined && (snapshot !== state?.snapshot || value != null && sourcePath(value) !== file)
  if(!initialized || invalidSources.has(file) || !(descriptor?.id || descriptor?.id === null && state?.unassignedIdentity === true) || state?.state !== 'enabled' || obsolete) {
    const error = new Error(`Script is ${obsolete ? 'obsolete' : invalidSources.has(file) ? 'source-invalid' : state?.state || 'pending'}: ${path.basename(file)}`)
    error.code = 'FAST_SCRIPT_NOT_AUTHORIZED'
    error.file = file
    throw error
  }
  if(state.configurationState === 'needs-configuration' || state.configurationState === 'needs-adjustment') {
    if(!configurationNotices.has(state.snapshot)) {
      configurationNotices.add(state.snapshot)
      Promise.resolve().then(()=>onConfigurationRequired?.(file)).catch(()=>{})
    }
    const error = new Error('Script needs required configuration: ' + path.basename(file))
    // Retain the existing catch contract at every import/timer/watch/startup gate.
    error.code = 'FAST_SCRIPT_NOT_AUTHORIZED'
    error.configurationState = state.configurationState
    error.missingRequiredFields = [...state.missingRequiredFields]
    error.file = file
    throw error
  }
  return state.snapshot
}

/** Candidate display does not evaluate source or require complete configuration. */
export function assertFeatureCandidate(value, snapshot) {
  const file=snapshot?.file||sourcePath(value)
  if(!isFeatureFile(file))return
  const descriptor=descriptors.get(file),state=states.get(file)
  if(!initialized||!(descriptor?.id||descriptor?.id===null&&state?.unassignedIdentity===true)||!state||state.state==='disabled'||snapshot!==undefined&&snapshot!==state.snapshot)invocationError()
  return state.snapshot
}

/** A static configuration entry keeps an incomplete dynamic command visible without importing it. */
export function featureConfigurationCandidate(value) {
  const snapshot=assertFeatureCandidate(value),file=sourcePath(value),state=states.get(file)
  if(!state||state.state==='enabled'&&state.configurationState==='ready')return
  const descriptor=descriptors.get(file)
  return {name:descriptor.title||path.basename(file),filePath:file,featureSnapshot:snapshot,configurationOnly:true,run:()=>openFeatureConfiguration(file)}
}

function invocationIdentity(file) {
  const descriptor = descriptors.get(file)
  return {file, id: descriptor.id, sourceId: descriptor.sourceId, libraryId: descriptor.rootKey, relativePath: descriptor.relativePath,
    sourceRevision: descriptor.sourceRevision, projectRoot: roots.find(root => root.key === descriptor.rootKey)?.path}
}

/** Captures only the current identity/configuration state; source bytes are not authorization. */
async function admitFeatureInvocation(value, registrationSnapshot) {
  if(value == null) return
  const file = sourcePath(value)
  if(!isFeatureFile(file)) return
  const snapshot = assertFeatureConfiguration(file, registrationSnapshot), epoch = invocationEpoch
  try {
    await beforeInvocation?.()
  } catch(error) {
    if(epoch !== invocationEpoch && error?.code === 'FAST_SCRIPT_NOT_AUTHORIZED') invocationError(true)
    throw error
  }
  if(epoch !== invocationEpoch) invocationError(true)
  if(packageBarrier && !packageLifecycle.getStore() && packageBarrier.features.includes(file)) invocationError()
  assertFeatureEnabled(file, snapshot)
  const invocation = Object.freeze({file, toJSON: () => undefined})
  const record = {identity: invocationIdentity(file), snapshot, epoch: invocationEpoch, released: false}
  invocationRecords.set(invocation,record)
  activeInvocations.add(record)
  return invocation
}

/** Admits static local dependencies before ESM linking; no source is evaluated during discovery. */
export async function beginFeatureInvocation(value, registrationSnapshot) {
  const invocation = await admitFeatureInvocation(value, registrationSnapshot)
  if(!invocation) return invocation
  const root = invocationRecords.get(invocation)
  root.members = new Map([[root.identity.file, root]])
  root.cacheHashes = new Map()
  root.staticSpecifiers = new Map()
  const edges = new Map()
  const sourceHashes = new Map()
  let totalBytes = 0
  /** Reads bounded local declarations after each managed target has its own lease. */
  async function visit(file) {
    if(edges.has(file)) return
    if(edges.size >= 128) invocationError()
    // Let transport callbacks run between synchronous source scans, including cached admissions.
    await new Promise(resolve => setImmediate(resolve))
    edges.set(file, [])
    if(isFeatureFile(file) && !root.members.has(file)) {
      const dependency = await admitFeatureInvocation(file)
      root.members.set(file, invocationRecords.get(dependency))
    }
    const stat = fs.statSync(file, {bigint: true})
    const size = Number(stat.size)
    if(size > 8 * 1024 * 1024 || totalBytes + size > 32 * 1024 * 1024) invocationError()
    const revision = [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':')
    const snapshot = states.get(file)?.snapshot
    let cached = moduleSources.get(file)
    if(!cached || cached.revision !== revision || cached.snapshot !== snapshot) {
      const bytes = fs.readFileSync(file)
      if(bytes.length !== size) invocationError()
      const sourceHash = createHash('sha256').update(bytes).digest('hex')
      const source = new TextDecoder('utf-8', {fatal: true}).decode(bytes)
      // Synchronous publication shares one parse across overlapping invocations; grants stay invocation-local.
      cached = {revision, snapshot, sourceHash, specifiers: staticModuleSpecifiers(source)}
      moduleSources.set(file, cached)
    }
    totalBytes += size
    sourceHashes.set(file, cached.sourceHash)
    root.staticSpecifiers.set(file, new Set(cached.specifiers))
    for(const specifier of cached.specifiers) {
      let resolved
      try {
        if(resolveStaticImport) {
          const url = resolveStaticImport(specifier, pathToFileURL(file).href)
          if(!url.startsWith('file:')) continue
          resolved = fileURLToPath(url)
        } else {
          resolved = specifier.startsWith('.') || specifier.startsWith('file:')
            ? fileURLToPath(new URL(specifier, pathToFileURL(file))) : createRequire(file).resolve(specifier)
        }
      } catch {
        // ESM-only package conditions are resolved by Node; unmanaged packages grant no feature lease.
        continue
      }
      if(!path.isAbsolute(resolved) || /[\\/]node_modules[\\/]/.test(resolved) || !/\.m?js$/.test(resolved)) continue
      const target = fs.realpathSync(resolved)
      if(!roots.some(item => { const relative = path.relative(item.path, target); return !relative.startsWith('..') && !path.isAbsolute(relative) })) continue
      edges.get(file).push(target)
      await visit(target)
    }
  }
  try {
    await visit(root.identity.file)
    assertFeatureContinuation(root.identity.file, invocation)
    for(const file of edges.keys()) {
      const seen = new Set(), hashes = []
      let containsManaged = false
      /** Includes local helper bytes for cache freshness, without treating them as authorization. */
      function collect(target) {
        if(seen.has(target)) return
        seen.add(target)
        containsManaged ||= root.members.has(target)
        hashes.push(target + '\0' + sourceHashes.get(target))
        for(const dependency of edges.get(target) || []) collect(dependency)
      }
      collect(file)
      const record = root.members.get(file)
      // Shared helpers keep their normal ESM identity unless they retain a managed dependency.
      if(containsManaged) root.cacheHashes.set(file, record && hashes.length === 1 ? sourceHashes.get(file) : createHash('sha256').update(hashes.sort().join('\n')).digest('hex'))
    }
    return invocation
  } catch(error) {
    await finishFeatureInvocation(invocation).catch(() => {})
    if(error?.code === 'ENOENT' && error.path === root.identity.file) invocationError()
    throw error
  }
}

/** Retains explicit disable/configuration invalidation across an asynchronous callback. */
export function assertFeatureContinuation(value, invocation) {
  if(value == null || !isFeatureFile(value)) return
  const file = sourcePath(value), record = invocation && invocationRecords.get(invocation)
  if(!record || record.released || record.identity.file !== file) invocationError()
  for(const member of record.members?.values() || [record]) {
    if(member.epoch !== invocationEpoch) invocationError(true)
    if(member.released) invocationError()
    assertFeatureEnabled(member.identity.file, member.snapshot)
  }
  return invocation
}

export async function finishFeatureInvocation(invocation) {
  if(invocation === undefined) return
  const record = invocationRecords.get(invocation)
  if(!record) invocationError()
  for(const member of record.members?.values() || [record]) { member.released = true; activeInvocations.delete(member) }
}

/** Owns admission, loader context and release across the complete asynchronous callback. */
export async function withFeatureInvocation(value, callback, registrationSnapshot) {
  if(typeof callback !== 'function') throw new TypeError('Invocation callback is required')
  const invocation = await beginFeatureInvocation(value, registrationSnapshot)
  try {
    const identity = invocation && invocationRecords.get(invocation)?.identity
    return await invocationContext.run(invocation, () => identity
      ? runWithScriptIdentity({kind: 'script', scriptId: identity.id, entryFile: identity.file,
        language: 'javascript', sourceId: identity.sourceId, libraryId: identity.libraryId, relativePath: identity.relativePath,
        sourceRevision: identity.sourceRevision, projectRoot: identity.projectRoot}, () => callback(invocation))
      : callback(invocation))
  } finally {
    await finishFeatureInvocation(invocation)
  }
}

/** Returns the active feature entry path after revalidating its current invocation. */
export function currentFeatureInvocationFile() {
  const invocation = invocationContext.getStore()
  const record = invocation && invocationRecords.get(invocation)
  if(!record) return
  assertFeatureContinuation(record.identity.file, invocation)
  return record.identity.file
}

/** Captures a registration owner without allowing caller-supplied identity or stale continuations. */
export function captureFeatureRegistration() {
  const file = currentFeatureInvocationFile()
  if(!file) return
  const record = invocationRecords.get(invocationContext.getStore())
  return Object.freeze({...record.identity, snapshot: record.snapshot})
}

/** Cache freshness only: content changes do not require source approval. */
export function featureInvocationSourceHash(value) {
  if(value == null || !isFeatureFile(value)) return
  const file = sourcePath(value)
  assertFeatureCandidate(file)
  const record = invocationContext.getStore() && invocationRecords.get(invocationContext.getStore())
  return (!record?.released && record?.cacheHashes?.get(file)) || createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

export function invocationModuleCacheKey(value) {
  if(isFeatureFile(value)) return featureInvocationSourceHash(value)
  const record = invocationContext.getStore() && invocationRecords.get(invocationContext.getStore())
  return !record?.released ? record?.cacheHashes?.get(sourcePath(value)) : undefined
}

/** Waits for copied files to settle before adding identity metadata. */
function identityWriteReady(file) {
  const stat = fs.statSync(file)
  const previous = identityProbes.get(file)
  const stable = previous && previous.size === stat.size && previous.mtime === stat.mtimeMs && Date.now() - previous.observedAt >= 500
  if(!previous || previous.size !== stat.size || previous.mtime !== stat.mtimeMs) identityProbes.set(file, {size: stat.size, mtime: stat.mtimeMs, observedAt: Date.now()})
  if(!stable && !identityRefreshTimer) {
    identityRefreshTimer = setTimeout(() => {
      identityRefreshTimer = undefined
      refreshFeatures().catch(error => globalThis.f?.log?.(error, true))
    }, 550)
    identityRefreshTimer.unref?.()
  }
  return stable
}

/** Recursively discovers metadata without importing or evaluating any feature source. */
function discover() {
  const result = new Map()
  for(const root of roots) {
    for(const category of featureDirectories) {
      const directory = path.join(root.path, category)
      if(!fs.existsSync(directory)) continue
      const walk = current => {
        for(const entry of fs.readdirSync(current, {withFileTypes: true})) {
          if(entry.isSymbolicLink() || entry.name.startsWith('.')) continue
          const file = path.join(current, entry.name)
          if(entry.isDirectory()) walk(file)
          else if(/\.(?:c?js|mjs)$/.test(entry.name) && !infrastructureFile(file)) {
            const relativePath = path.relative(root.path, file).split(path.sep).join('/')
            const bytes = fs.readFileSync(file)
            const source = bytes.toString('utf8')
            const descriptor = {...parseFeatureSource(source, {file, category, rootKey: root.key, relativePath}),
              sourceRevision: createHash('sha256').update(bytes).digest('hex')}
            // Identity assignment and copy repair are performed only by the guarded Host bridge.
            result.set(file, descriptor)
          }
        }
      }
      walk(directory)
    }
  }
  return result
}

/** Loads only host-validated settings; missing host support leaves every feature pending. */
export async function initializeFeatures(projectRoots, call, onChanged, options = {}) {
  await invalidateFeatures()
  readOnlyInventory = options.readOnlyInventory === true
  if(options.prepareInventory !== undefined && typeof options.prepareInventory !== 'function') throw new TypeError('The trusted inventory preparation hook must be a function')
  prepareInventory = options.prepareInventory
  if(options.beforeInvocation!==undefined && typeof options.beforeInvocation!=='function' || options.dataReady!==undefined && typeof options.dataReady!=='function') throw new TypeError('Invalid package data readiness hooks')
  beforeInvocation=options.beforeInvocation
  dataReady=options.dataReady
  if(options.resolveStaticImport !== undefined && typeof options.resolveStaticImport !== 'function') throw new TypeError('The trusted static module resolver must be a function')
  resolveStaticImport = options.resolveStaticImport
  if(options.onConfigurationRequired!==undefined&&typeof options.onConfigurationRequired!=='function')throw new TypeError('Configuration notice hook must be a function')
  onConfigurationRequired=options.onConfigurationRequired
  if(call.refreshSource!==undefined&&typeof call.refreshSource!=='function')throw new TypeError('The local source refresh hook must be a function')
  refreshSource=call.refreshSource
  // Establish every gated namespace before validating identities. If a package
  // changes or validation fails, its files must not become non-feature imports.
  roots = projectRoots.map(root => ({key: null, runtime: !!root.runtime, path: path.resolve(root.path)}))
  for(const root of roots) {
    root.path = fs.realpathSync(root.path)
    root.key = libraryIdentity(root.path, !root.runtime && !readOnlyInventory)
    const stat=fs.statSync(root.path,{bigint:true})
    root.object=`${stat.dev}:${stat.ino}`
  }
  if(new Set(roots.map(root => root.key)).size !== roots.length) throw Object.assign(new Error('Duplicate library identities across active roots'), {code: 'LIBRARY_ID_DUPLICATE'})
  hostCall = call
  changeHandler = onChanged
  if(options.onSourceChanged !== undefined && typeof options.onSourceChanged !== 'function') throw new TypeError('The trusted source change hook must be a function')
  sourceChangeHandler = options.onSourceChanged
  if(options.startupTiming !== undefined && typeof options.startupTiming !== 'function') throw new TypeError('The startup timing observer must be a function')
  startupTiming = options.startupTiming
  // Establish the gated namespace before startup imports without waiting for Host I/O.
  if(options.deferInitialRefresh !== true) await refreshFeatures()
}

/** Retains a grant only for one verified ID-comment insertion with unchanged configuration. */
export async function reconcileStorageIdentity(receipt) {
  const file = sourcePath(receipt?.file || '')
  const previous = descriptors.get(file), state = states.get(file)
  const alreadyRegistered = previous?.id === receipt?.scriptId && previous?.sourceId === receipt?.sourceId && previous?.sourceRevision === receipt?.sourceRevision
  if(!initialized || refreshActive && !applyingChanges || !previous || !alreadyRegistered && (previous.id !== null || state?.unassignedIdentity !== true) ||
    state.state !== 'enabled' || state.configurationState !== 'ready' ||
    previous.rootKey !== receipt.libraryId || previous.relativePath !== receipt.relativePath ||
    previous.sourceRevision !== (alreadyRegistered ? receipt.sourceRevision : receipt.previousSourceRevision)) invocationError()
  const bytes = fs.readFileSync(file), edit = receipt.sourceEdit
  const inserted = typeof edit?.text === 'string' ? Buffer.from(edit.text, 'utf8') : undefined
  const sha = value => createHash('sha256').update(value).digest('hex')
  if(!inserted?.length || !Number.isSafeInteger(edit.offset) || edit.offset < 0 ||
    !bytes.subarray(edit.offset, edit.offset + inserted.length).equals(inserted) || sha(bytes) !== receipt.sourceRevision ||
    sha(Buffer.concat([bytes.subarray(0, edit.offset), bytes.subarray(edit.offset + inserted.length)])) !== receipt.previousSourceRevision) invocationError()
  const descriptor = {...parseFeatureSource(bytes.toString('utf8'), {file, category: previous.category,
    rootKey: previous.rootKey, relativePath: previous.relativePath}), sourceRevision: receipt.sourceRevision}
  if(descriptor.diagnostics.length || descriptor.id !== receipt.scriptId || descriptor.sourceId !== receipt.sourceId ||
    featureSignature({...descriptor, id: alreadyRegistered ? descriptor.id : null}) !== featureSignature(previous)) invocationError()
  // Query the protected provider after its writer/readback/inventory checks. Source hashes alone never admit scripts.
  const reply = await hostCall({operation: 'snapshot'}, {inventoryPrepared: true})
  const matches = reply?.features?.filter(item => item.file === file && item.id === descriptor.id &&
    item.libraryId === descriptor.rootKey && item.relativePath === descriptor.relativePath)
  if(matches?.length !== 1 || matches[0].state !== 'enabled' ||
    matches[0].configurationState !== 'ready' || matches[0].missingRequiredFields?.length || matches[0].adjustmentFields?.length ||
    Object.keys(matches[0].values || {}).length || descriptors.get(file) !== previous || states.get(file) !== state || sha(fs.readFileSync(file)) !== receipt.sourceRevision) invocationError()
  // The source-only insertion preserves this immutable snapshot; all unrelated invalidation/disable paths remain unchanged.
  descriptors.set(file, descriptor)
  const {unassignedIdentity, ...next} = state
  states.set(file, next)
  return {reconciled: true, scriptId: descriptor.id, sourceId: descriptor.sourceId}
}

/** Readiness is transient; it never changes a persisted enable/disable choice. */
export function isFeatureConfigurationReady() { return initialized && (!refreshActive || applyingChanges) && !refreshRequested }

/** Joins current discovery for catalog loading without scheduling another refresh. */
export function ensureFeatureConfigurationReady() {
  return isFeatureConfigurationReady() ? Promise.resolve() : refreshActive ? refreshing : refreshFeatures()
}

/** Revokes selected grants after a save, or all grants when Host validation is unavailable. */
export async function invalidateFeatures(files, {hostSession = false} = {}) {
  if(!files) hostAuthoritySuspended = hostSession
  // An explicit invalidation cancels an idle follow-up. An active flight keeps
  // its queued request so a newer authenticated session can recover afterward.
  if(!files && !refreshActive && refreshFollowUp) {
    clearTimeout(refreshFollowUp)
    refreshFollowUp = undefined
    refreshRequested = false
  }
  authorityEpoch++
  if(!files) invocationEpoch++
  const previous = files ? [...new Set(files.map(file => sourcePath(file)))] : [...states.keys()]
  if(!files) initialized = false
  if(!files) moduleSources.clear()
  else for(const file of previous) moduleSources.delete(file)
  if(!files) invalidSources.clear()
  else for(const file of previous) invalidSources.delete(file)
  // Keep only Node-owned registration snapshots while all execution is suspended.
  // A fresh Host synchronize must verify identical identity, configuration and source
  // before initialized becomes true. Old in-flight invocation epochs never revive.
  const retained = file => hostSession && descriptors.get(file)?.category === 'node-init'
  for(const file of previous) if(!retained(file)) states.delete(file)
  for(const file of previous) if(!retained(file)) await changeHandler?.(file,{reason:"authority-invalidated", invalidateModule: !hostSession})
}

/** Serializes inventory refreshes and atomically replaces the active configuration snapshot. */
export function refreshFeatures(file) {
  if(packageBarrier && !packageLifecycle.getStore()) return Promise.resolve({warnings:[],deferredForPackageInstall:true})
  if(file!==undefined) {
    if(typeof file!=='string'||!path.isAbsolute(file))return Promise.reject(new TypeError('An absolute changed source path is required'))
    file=sourcePath(file)
    if(isFeatureConfigurationReady()) {
      try {
        const root=roots.find(item=>{const relative=path.relative(item.path,file);return relative&&!relative.startsWith('..')&&!path.isAbsolute(relative)})
        if(!root)throw new TypeError('The changed source is outside the active libraries')
        let rootsCurrent=false
        try { rootsCurrent=roots.every(item=>{const stat=fs.statSync(item.path,{bigint:true});return fs.realpathSync(item.path)===item.path&&`${stat.dev}:${stat.ino}`===item.object&&libraryIdentity(item.path)===item.key}) } catch {}
        if(rootsCurrent&&!isFeatureFile(file)) {
          moduleSources.delete(file)
          return Promise.resolve({warnings:[]})
        }
        const descriptor=descriptors.get(file),local=rootsCurrent&&descriptor&&refreshSource?.(file,descriptor)
        if(local?.then)throw new TypeError('The local source refresh hook must be synchronous')
        if(local) {
          if(local.invalid)invalidSources.add(file)
          else {
            invalidSources.delete(file)
            if(local.descriptor)descriptors.set(file,local.descriptor)
          }
          if(local.invalid||!local.unchanged) {
            moduleSources.delete(file)
            return Promise.resolve(sourceChangeHandler?.(file)).then(warnings => ({warnings: [...(Array.isArray(warnings) ? warnings : []), ...(local.invalid ? ['The changed script has invalid source metadata. Fix that file before running it.'] : [])]}))
          }
          return Promise.resolve({warnings:local.invalid?['The changed script has invalid source metadata. Fix that file before running it.']:[]})
        }
      } catch(error) {
        if(isFeatureFile(file))invalidSources.add(file)
        moduleSources.delete(file)
        // Deleted sources need the full protected inventory refresh below.
        if(!['ENOENT','ENOTDIR'].includes(error?.code))return Promise.reject(error)
      }
    }
  }
  moduleSources.clear()
  if(refreshActive) {
    refreshRequested = true
    return refreshing
  }
  if(refreshFollowUp) {
    clearTimeout(refreshFollowUp)
    refreshFollowUp = undefined
  }
  refreshActive = true
  let inventoryRetries = 0
  let timingPhase
  refreshing = Promise.resolve().then(async () => {
    const warnings = []
    do {
      const prefix = ++startupRefreshCount <= 2 ? 'config-' + (startupRefreshCount === 1 ? 'first' : 'second') : undefined
      timingPhase = prefix && prefix + '-inventory'
      if(timingPhase) startupTiming?.(timingPhase, 'begin')
      const expectedEpoch = authorityEpoch
      const resumedHostSession = hostAuthoritySuspended
      refreshRequested = false
      // Trusted source-identity infrastructure runs before either inventory
      // snapshot. The inventory itself stays read-only, including test fixtures.
      let nextDescriptors, reply
      try {
        await prepareInventory?.()
        if(expectedEpoch !== authorityEpoch) throw new Error('Configuration authority changed during inventory preparation')
        nextDescriptors = discover()
        const inventory = [...nextDescriptors.values()].map(({config, apiAllowedIPs, ...descriptor}) => ({...descriptor, config: config.map(({initializerExpression, initializerStart, initializerEnd, ...field}) => field)}))
        if(timingPhase) startupTiming?.(timingPhase, 'ok')
        timingPhase = prefix && prefix + '-host-state'
        if(timingPhase) startupTiming?.(timingPhase, 'begin')
        reply = await hostCall({operation: 'synchronize', features: inventory}, {inventoryPrepared: true})
      } catch(error) {
        // A rejected read inventory can be rescanned without revoking every unrelated provider.
        if(error?.code !== 'IDENTITY_REPAIR_INVENTORY_CHANGED' || error.hostRejected !== true || expectedEpoch !== authorityEpoch || inventoryRetries >= 2) throw error
        await new Promise(resolve => setTimeout(resolve, 100 * ++inventoryRetries))
        if(expectedEpoch !== authorityEpoch) invocationError()
        refreshRequested = true
        continue
      }
      if(timingPhase) startupTiming?.(timingPhase, 'ok')
      timingPhase = undefined
      if(reply?.error || !Array.isArray(reply?.features)) throw new Error(reply?.error || 'Script configuration host support is unavailable')
      if(expectedEpoch !== authorityEpoch) throw new Error('Configuration authority changed during refresh')
      const nextStates = new Map()
      const idCounts = new Map()
      for(const descriptor of nextDescriptors.values()) if(descriptor.id) idCounts.set(descriptor.id, (idCounts.get(descriptor.id) || 0) + 1)
      for(const item of reply.features) {
        if(!item || typeof item.file !== 'string') continue
        const file = sourcePath(item.file, nextDescriptors)
        const descriptor = nextDescriptors.get(file)
        if(!descriptor || item.id !== descriptor.id || item.libraryId !== descriptor.rootKey || item.relativePath !== descriptor.relativePath || !['pending', 'enabled', 'disabled', 'conflict'].includes(item.state)) continue
        const effectiveState = item.state
      const values = Object.create(null)
        const missingIdentity = descriptor.id === null && item.unassignedIdentity === true && item.identityState === 'missing' && item.sourceRevision === descriptor.sourceRevision
        let invalid = !!descriptor.diagnostics?.length || (descriptor.id ? idCounts.get(descriptor.id) !== 1 : !missingIdentity)
        for(const field of descriptor.config || []) {
          if (effectiveState === 'enabled' && Object.hasOwn(item.values || {}, field.field)) {
            if(validateConfigValue(field.type, item.values[field.field])) values[field.field] = item.values[field.field]
            else invalid = true
          }
        }
        const required=(descriptor.config||[]).filter(field=>field.required===true)
        const missing=new Set(required.filter(field=>Object.hasOwn(values,field.field)?(!isConfigValuePresent(field.type,values[field.field]) || field.sensitive && !values[field.field].trim()):!field.hasDefaultValue).map(field=>field.field))
        if(item.missingRequiredFields!==undefined) {
          if(!Array.isArray(item.missingRequiredFields)||item.missingRequiredFields.some(key=>!required.some(field=>field.field===key)))invalid=true
          else { if(item.configurationState==='needs-configuration')missing.clear(); for(const key of item.missingRequiredFields)missing.add(key) }
        }
        if(item.configurationState!==undefined&&!['ready','needs-configuration','needs-adjustment'].includes(item.configurationState)||item.configurationState==='needs-configuration'&&!missing.size)invalid=true
        const configurationState=item.configurationState==='needs-adjustment'?'needs-adjustment':missing.size?'needs-configuration':'ready'
        const next = {...(missingIdentity ? {unassignedIdentity: true} : {}), state: effectiveState === 'disabled' ? 'disabled' : invalid || effectiveState === 'conflict' ? 'conflict' : effectiveState, configurationState, missingRequiredFields:[...missing], values: effectiveState!=='enabled' || invalid || missing.size || configurationState==='needs-adjustment' ? {} : values}
        const previous = states.get(file)
        const unchanged = featureSignature(descriptors.get(file)) === featureSignature(descriptor) && JSON.stringify(previous) === JSON.stringify(next) && (descriptor.category !== 'node-init' || descriptors.get(file)?.sourceRevision === descriptor.sourceRevision)
        next.snapshot = unchanged ? previous.snapshot : Object.freeze({file, toJSON: () => undefined})
        nextStates.set(file, next)
      }
      const changed = [...new Set([...states.keys(), ...nextStates.keys()])].filter(file =>
        states.get(file)?.snapshot !== nextStates.get(file)?.snapshot)
      const sourceChanged = [...nextStates.keys()].filter(file => !changed.includes(file) && descriptors.get(file)?.sourceRevision !== nextDescriptors.get(file)?.sourceRevision)
      descriptors.clear()
      for(const pair of nextDescriptors) descriptors.set(...pair)
      states.clear()
      for(const pair of nextStates) states.set(...pair)
      invalidSources.clear()
      initialized = true
      hostAuthoritySuspended = false
      // The protected inventory is fully installed before application reload hooks run.
      applyingChanges = true
      timingPhase = prefix && prefix + '-feature-effects'
      if(timingPhase) startupTiming?.(timingPhase, 'begin')
      try {
        // Synchronous lifecycle gates must see recovered data before deciding whether to start a feature.
        await beforeInvocation?.()
        if(expectedEpoch !== authorityEpoch) invocationError()
        for(const file of changed) {
          const reported = await changeHandler?.(file, resumedHostSession ? {invalidateModule: false} : undefined)
          if(Array.isArray(reported)) warnings.push(...reported)
        }
        for(const file of sourceChanged) {
          const reported = await sourceChangeHandler?.(file, resumedHostSession ? {invalidateModule: false} : undefined)
          if(Array.isArray(reported)) warnings.push(...reported)
        }
      } finally { applyingChanges = false }
      if(timingPhase) startupTiming?.(timingPhase, 'ok')
      timingPhase = undefined
    } while(refreshRequested)
    return {warnings: [...new Set(warnings)]}
  })
  refreshing = refreshing.catch(async error => {
    if(timingPhase) startupTiming?.(timingPhase, 'failed', error)
    await invalidateFeatures(undefined, {hostSession: hostAuthoritySuspended})
    throw error
  }).finally(() => {
    refreshActive = false
    // A failed flight must not lose a request made by a newer host session.
    // Start only after settlement; failure alone never creates another retry.
    if(refreshRequested && !refreshFollowUp) {
      refreshRequested = false
      refreshFollowUp = setTimeout(() => {
        refreshFollowUp = undefined
        const started = Date.now()
        refreshFeatures().catch(() => {
          globalThis.console?.info?.(JSON.stringify({operation: 'configurationRefresh', phase: 'queued-followup', thread: 'node-event-loop', elapsedMs: Math.max(0, Date.now() - started), status: 'UNAVAILABLE'}))
        })
      }, 0)
      refreshFollowUp.unref?.()
    }
  })
  return refreshing
}

/** Tests presence without treating false, zero or empty strings as unset. */
export function hasConfiguredValue(moduleUrl, field) {
  assertFeatureEnabled(moduleUrl)
  const state = states.get(sourcePath(moduleUrl))
  return !!state && Object.hasOwn(state.values, field)
}

/** Returns a configured value or normalizes an evaluated source fallback. */
export function configuredValue(moduleUrl, field, fallback) {
  assertFeatureEnabled(moduleUrl)
  const state = states.get(sourcePath(moduleUrl))
  if(state && Object.hasOwn(state.values, field)) return structuredClone(state.values[field])
  const schema = featureForFile(sourcePath(moduleUrl))?.config.find(item => item.field === field)
  return schema?.type === 'yaml' && typeof fallback === 'string' ? parseConfigYaml(fallback) : fallback
}

/** Rewrites annotated initializer expressions only, preserving the original source file. */
/** Transform the Node load result; identity/configuration checks remain below. */
export function transformLoadedFeatureSource(moduleUrl, loadedSource, format) {
  if(!isFeatureFile(moduleUrl)) return loadedSource
  const source = typeof loadedSource === 'string' ? loadedSource : Buffer.from(loadedSource).toString('utf8')
  return transformFeatureSource(moduleUrl, source)
}

export function transformFeatureSource(moduleUrl, source) {
  const file = sourcePath(moduleUrl)
  if(!isFeatureFile(file)) return source
  assertFeatureEnabled(file)
  const registered = featureForFile(file)
  const descriptor = parseFeatureSource(source, {...registered, file})
  if(descriptor.diagnostics.length || featureSignature(descriptor) !== featureSignature(registered)) {
    const error = new Error('Script identity or metadata changed; refresh configuration before loading')
    error.code = 'FAST_SCRIPT_NOT_AUTHORIZED'
    throw error
  }
  const edits = (descriptor.config || []).filter(field => Number.isInteger(field.initializerStart) && Number.isInteger(field.initializerEnd) || Number.isInteger(field.variableEnd))
  let result = source
  for(const field of edits.sort((a, b) => (b.initializerStart ?? b.variableEnd) - (a.initializerStart ?? a.variableEnd))) {
    const hasInitializer = Number.isInteger(field.initializerStart)
    const start = hasInitializer ? field.initializerStart : field.variableEnd
    const end = hasInitializer ? field.initializerEnd : field.variableEnd
    const original = hasInitializer ? source.slice(start, end) : 'undefined'
    const args = `${JSON.stringify(file)}, ${JSON.stringify(field.field)}`
    const fallback = field.type === 'yaml' ? `globalThis.f.featureConfigValue(${args}, (${original}))` : `(${original})`
    const expression = `${hasInitializer ? '' : ' = '}(globalThis.f.hasFeatureConfigValue(${args}) ? globalThis.f.featureConfigValue(${args}) : ${fallback})`
    result = result.slice(0, start) + expression + result.slice(end)
  }
  return result
}

/** Opens settings without executing source; a removed target has no form. */
export async function openFeatureConfiguration(file) {
  const source = sourcePath(file)
  try {
    return await hostCall({operation: 'open', file: source})
  } catch(error) {
    if(error?.code === 'IDENTITY_INVALID') {
      try { fs.lstatSync(source) } catch(sourceError) {
        if(['ENOENT', 'ENOTDIR'].includes(sourceError?.code)) return {opened: false}
      }
    }
    throw error
  }
}

/** Creates explicit module-owned data/cache/temp accessors for authorized feature code. */
export function featureSpace(moduleUrl, db, dataRoot) {
  assertFeatureEnabled(moduleUrl)
  const {id} = featureForFile(moduleUrl)
  const key = name => `feature:${id}:${String(name)}`
  return Object.freeze({
    id,
    get: name => db.get(key(name)),
    set: (name, value) => db.set(key(name), value),
    delete: name => db.del(key(name)),
    cacheDir: path.join(dataRoot, 'features', id, 'cache'),
    tempDir: path.join(dataRoot, 'features', id, 'temp'),
  })
}
