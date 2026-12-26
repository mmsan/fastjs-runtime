import {createApiPairing,createCaPairingFence} from './utils/api-pairing.js'
import {redeemApiPair,requestApiPairLink,commitApiPair,leaseApiPair,cancelApiPair} from './utils/node-resume.js'
import {createConnectGuide} from './utils/api-connect-guide.js'
import {waitContentSourceReady, markContentNodeReady, markContentHostReady, resetContentHostReady} from './utils/content-source-ready.js'
import {createHostInitLifecycle, startupResult} from './utils/host-init-lifecycle.js'
import {updateWindowHistory} from './utils/window-history.js'
import childProcess from 'node:child_process'
import {configureContentItems, contentItemAction, withdrawFeatureContent, expireContentItemActions, hasFeatureContent, traceContentLifecycle} from './utils/content-items.js'
import fs from 'node:fs'
import {registerHooks} from 'node:module'
import path from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import Koa from 'koa'
import {apiIPList, isApiLoopback, isApiRequestAllowed, isApiRequestBoundaryAllowed, normalizeApiIP} from './utils/api-access.js'
import {createApiListeners} from './utils/api-listeners.js'
import {createApiChannelServer, authorizeApiRequest, getApiTLSAddresses, getApiConnectState, getApiPairingTransport, getApiDeviceGuide, isApiSecureRequest, closeApiChannelService} from './utils/api-channel-service.js'
import {listenFixed, setServiceEndpoint} from './utils/service-endpoints.js'
import {publishServiceEndpoints, installApiTlsConsumer} from './utils/node-resume.js'
import {startSessionDeadline} from './utils/session-deadline.js'
import bodyParser from 'koa-bodyparser'
import Router from 'koa-router'
import {packageInstallPlan, setPackageInstallBarrier, packageInstallEventBlocked, drainPackageInvocations, withPackageInstallLifecycle, initializeFeatures, refreshFeatures, invalidateFeatures, reconcileStorageIdentity, isFeatureConfigurationReady, ensureFeatureConfigurationReady, assertFeatureEnabled, withFeatureInvocation, assertFeatureContinuation, featureInvocationSourceHash, invocationModuleCacheKey, featureModuleStateKey, currentFeatureInvocationFile, isFeatureFile, featureForFile, loadFeatureById, featuresInCategory, configuredValue, hasConfiguredValue, transformFeatureSource, transformLoadedFeatureSource, openFeatureConfiguration, featureSpace} from './utils/feature-runtime.js'
import {dataRoot as featureDataRoot, databasePath as featureDatabasePath} from './utils/runtime-paths.js'
import _ from 'lodash'
import {isLiveJs} from './utils/f-fast.js'
import {fastEndpoints} from './utils/test-endpoints.js'
import {supportedLocales, invalidateI18n} from './utils/i18n.js'
import {createRuntimeConfigController} from './utils/config-web/controller.js'
import {createPackageInstallRuntime} from './utils/package-install-runtime.js'
import {createPackageDataRuntime} from './utils/package-data-runtime.js'
import {createPackageUtilities, commitPersonalUtilities} from './utils/package-utilities.js'
import {runtimeScriptDatabase} from './utils/script-storage.js'
import {canonicalBase62FeatureId, canonicalFeatureId} from './utils/feature-id.js'
import {featureDirectories, parseFeatureSource} from './utils/feature-metadata.js'
import {requestScriptPackage} from './utils/script-package.js'
import {createConfigurationPolicyHooks} from './utils/config-web/policy.js'
import runtimeDb from './utils/db.js'
import {reloadLastRunnedJs} from './utils/f-accessors.js'
import {prepareNodeExit, subscribeOnExit} from './utils/node-exit.js'
import {sweepExpiredScripts} from './utils/script-fields.js'
import {createScriptRetention} from './utils/script-retention.js'
import {setScriptIdentityResolver, bindScriptCallback, runWithProjectIdentity} from './utils/script-identity.js'
import {installScriptTimers, invalidateScriptTimers, registerScriptCleanup, currentScriptTimerOwner} from './utils/script-timers.js'
import {invalidateScriptModule} from './utils/script-modules.js'
import {loadFeatureModule} from './utils/feature-runtime.js'

installScriptTimers()

const startupTimingPhases = new Map()
const startupTimingCodes = new Set(['HOST_SESSION_EXPIRED', 'CONFIGURATION_NOT_READY', 'PRODUCTION_BRIDGE_UNAVAILABLE'])
/** Emits at most one bounded timing pair per startup phase, without error text or capabilities. */
function traceStartupTiming(phase, status, error) {
  if(process.env.FAST_SEARCH_TIMING !== '1') return
  const previous = startupTimingPhases.get(phase)
  if(previous?.complete || status === 'begin' && previous) return
  const now = performance.now()
  const started = previous?.started ?? now
  startupTimingPhases.set(phase, {started, complete: status !== 'begin'})
  const code = status !== 'failed' ? 'NONE' : startupTimingCodes.has(error?.code) ? error.code : 'NODE_STARTUP_FAILED'
  try {
    console.info(JSON.stringify({operation: 'startup', phase, thread: 'node-event-loop', elapsedMs: Math.max(0, Math.floor(now - started)), status, code}))
  } catch {}
}
traceStartupTiming('runtime-entry', 'ok')

// region init
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const moduleProjectRoot = path.resolve(__dirname)
const runtimeFacadeFile = path.join(moduleProjectRoot, 'utils', 'f.js')
const applicationProjectRoot = process.env.FASTJS_PROJECT_ROOT && path.resolve(process.env.FASTJS_PROJECT_ROOT)
const personalFacadeFile = applicationProjectRoot && path.join(applicationProjectRoot, 'utils', 'f.js')
const moduleProjectRoots = [moduleProjectRoot, applicationProjectRoot].filter(Boolean)
const fixedRuntimeModules = new Set(['content-items.js', 'content-source-ready.js', 'host-init-lifecycle.js', 'feature-runtime.js', 'feature-metadata.js', 'feature-manifest.js', 'package-install-runtime.js', 'package-utilities.js', 'package-data-runtime.js', 'script-package-data.js', 'script-identity.js', 'script-timers.js', 'script-modules.js', 'service-endpoints.js',
  'api-access.js', 'api-listeners.js', 'api-channel-service.js', 'api-channel-authority.js', 'api-device-grants.js', 'api-device-host-provider.js', 'api-tls-pipe.js', 'api-pair-pipe.js', 'api-pairing.js', 'api-connect-guide.js', 'api-phone-locales.js', 'api-protocol-server.js',
  'editor-service-status.js', 'f-message.js', 'f-state.js', 'js-grpc-server.js', 'script-db-store.js', 'script-fields.js', 'dictionary-fields.js', 'script-retention.js', 'script-missing-tracker.js', 'script-period-data.js', 'script-storage.js', 'node-exit.js', 'node-resume.js', 'open-service-auth.js', 'encoder.js', 'password-cipher.js', 'db.js', 'f-accessors.js', 'f-fast.js', 'i18n.js', 'runtime-paths.js',
  'browser-bridge-auth.js', 'browser-native-host.js', 'socket-browser.js', 'socket-idea.js', 'socket-vscode.js', 'socket-visual-studio.js', 'editor-bridge.js', 'editor-bridge-live.js', 'editor-bridge-focus.js', 'editor-bridge-path.js', 'editor-package-target.js'])

/** Infrastructure shares one module instance until the managed Node handover. */
function isRuntimeInfrastructure(file) {
  if(moduleProjectRoots.some(root => path.relative(root, file) === 'fast.js')) return true
  const relative = utilityPathKey(path.relative(path.join(moduleProjectRoot, 'utils'), file))
  return fixedRuntimeModules.has(relative) || relative.startsWith('config-web' + path.sep)
}

function projectPaths(relativePath) {
  return moduleProjectRoots.map(root => path.join(root, relativePath)).filter(fs.existsSync)
}

function isProjectModule(file) {
  return moduleProjectRoots.some(root => {
    const relative = path.relative(root, file)
    return relative && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative) &&
      !relative.startsWith('node_modules' + path.sep)
  })
}

const moduleVersions = new Map()
const utilityImporters = new Map()
const loadedStartupFeatures = new Map()
const packageWatchTargets = new Map()
const deferredPackageWatchEvents = new Map()
let suppressPackageReload = false
let packageSocketReloadBatch = false
const packageReloadFiles = new Set()
let startupFeaturesReady = false
const unsupportedLocalesReported = new Set()
let localeRevision = 0
let resolveStaticImport

function isAdmissionDenial(error) {
  return error?.code === 'FAST_SCRIPT_NOT_AUTHORIZED'
}

/** Match resolver and watcher paths even when Windows reports different casing. */
function utilityPathKey(file) {
  return process.platform === 'win32' ? file.toLowerCase() : file
}

/** Force an already-loaded project module to receive a new URL on its next import. */
function invalidateModuleVersion(file) {
  const key = utilityPathKey(file)
  const previous = moduleVersions.get(key)
  if(previous) moduleVersions.set(key, {...previous, mtime: -1})
}

/** Record local import edges so re-exports also get refreshed after a leaf edit. */
function recordUtilityImport(file, parentURL) {
  // Feature entries are loaded dynamically by the runtime and have their own refresh path.
  if(!parentURL?.startsWith('file:') || isFeatureFile(file)) return
  const parent = fileURLToPath(parentURL)
  if(!isProjectModule(parent) || isFeatureFile(parent)) return
  const key = utilityPathKey(file)
  let importers = utilityImporters.get(key)
  if(!importers) utilityImporters.set(key, importers = new Set())
  importers.add(parent)
}

/** Find the edited modules and their already-loaded importers, including cycles. */
function utilityReloadPaths(files) {
  const affected = new Map()
  const pending = [...files]
  for(const file of pending) {
    const key = utilityPathKey(file)
    if(affected.has(key)) continue
    affected.set(key, file)
    if(key === utilityPathKey(runtimeFacadeFile) || personalFacadeFile && key === utilityPathKey(personalFacadeFile)) continue
    for(const importer of utilityImporters.get(key) ?? []) pending.push(importer)
  }
  return affected
}

/** Allow the existing project watcher to route facade dependencies outside utils/. */
function affectsUtilityFacade(file) {
  const affected = utilityReloadPaths([file])
  return affected.has(utilityPathKey(runtimeFacadeFile)) ||
    (personalFacadeFile && affected.has(utilityPathKey(personalFacadeFile)))
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    // Resolve declarations without loading modules or re-entering this admission hook.
    resolveStaticImport = (target, parentURL) => nextResolve(target, {...context, parentURL, importAttributes: {}}).url
    let result
    try {
      result = nextResolve(specifier, context)
    } catch(error) {
      if(error.code === 'ERR_MODULE_NOT_FOUND' && error.url?.startsWith('file:')) {
        const missing = fileURLToPath(error.url)
        if(isProjectModule(missing)) recordUtilityImport(missing, context.parentURL)
      }
      throw error
    }
    if(!result.url.startsWith('file:')) return result
    
    const url = new URL(result.url)
    const file = fileURLToPath(url)
    if(!isProjectModule(file)) return result
    recordUtilityImport(file, context.parentURL)
    // Static consumers keep the live facade. The reload URL carries its own cache key.
    const key = utilityPathKey(file)
    if(key === utilityPathKey(runtimeFacadeFile)) return result
    if(isRuntimeInfrastructure(file) || !fs.existsSync(file)) return result
    
    const stateKey = featureModuleStateKey(file)
    const cacheHash = invocationModuleCacheKey(file)
    if(cacheHash) url.searchParams.set('entry', cacheHash)
    const mtime = fs.statSync(file).mtimeMs
    const previous = moduleVersions.get(key)
    
    // 第一次加载
    if(!previous) {
      const version = 1
      moduleVersions.set(key, {mtime, version, stateKey})
      url.searchParams.set('v', version)
      return {...result, url: url.href}
    }
    
    // 文件没变
    if(previous.mtime === mtime && previous.stateKey === stateKey) {
      if(previous.version) {
        url.searchParams.set('v', previous.version)
        return {...result, url: url.href}
      }
      
      return result
    }
    
    // 文件发生变化
    const version = previous.version + 1
    moduleVersions.set(key, {mtime, version, stateKey})
    
    url.searchParams.set('v', version)
    return {...result, url: url.href}
  },
  load(url, context, nextLoad) {
    const result = nextLoad(url, context)
    if(!url.startsWith('file:') || !isFeatureFile(url) || !['module', 'commonjs'].includes(result.format)) return result
    // Preserve raw entry bytes for optional strict admission before UTF-8/config transformation.
    const source = result.source == null ? fs.readFileSync(fileURLToPath(url)) : result.source
    return {...result, source: transformLoadedFeatureSource(url, source, result.format)}
  }
})

const {default: f} = await import('./utils/f.js')
globalThis.f = f
let runtimeUtilityDescriptors = Object.getOwnPropertyDescriptors(f)
let personalUtilityNames = new Set()
let personalUtilityBindings = new Map()

/**
 * Imports private extensions without publishing them to the live facade.
 * @param {string} [revision] A cache key for a hot reload candidate.
 */
async function importPersonalUtilities(revision) {
  if(!personalFacadeFile) return {}
  const url = pathToFileURL(personalFacadeFile)
  if(revision) url.searchParams.set('reload', revision)
  return runWithProjectIdentity({entryFile: personalFacadeFile, language: 'javascript'}, () => import(url.href))
}

/** Records private ownership only after its descriptors have been committed. */
function rememberPersonalUtilities({bindings, conflicts}) {
  personalUtilityBindings = bindings
  personalUtilityNames = new Set(bindings.keys())
  for(const name of conflicts) f.error(`personal f utility conflict: ${name}`, true)
}

rememberPersonalUtilities(commitPersonalUtilities(f, await importPersonalUtilities(), personalUtilityBindings, new Set(Object.keys(runtimeUtilityDescriptors))))

const pendingUtilityPaths = new Set()
let utilityReload = Promise.resolve()
let utilityRevision = 0

/**
 * Rebuilds the f facade after one or more utils source files change.
 * @param {string} filePath Changed utils file path.
 */
function reloadUtilities(filePath) {
  const epoch = configController.generation, credential = currentCredentialSession()
  pendingUtilityPaths.add(filePath)
  f.debounce('_reloadUtilities', () => {
    utilityReload = utilityReload.catch(() => {}).then(async () => {
      if(epoch !== configController.generation || credential !== currentCredentialSession()) return
      const files = [...pendingUtilityPaths]
      pendingUtilityPaths.clear()
      if(!files.length) return
      try {
        await reloadUtilitiesNow(files)
      } catch(error) {
        for(const file of files) pendingUtilityPaths.add(file)
        if(!isAdmissionDenial(error)) f.error(error, true)
      }
    })
  }, {delay: 150})
}

/**
 * Imports both utility candidates before publishing either one.
 * @param {string[]} files Coalesced, changed source paths.
 */
async function reloadUtilitiesNow(files) {
  const affected = utilityReloadPaths(files)
  const restart = [...affected.values()].find(file => isRuntimeInfrastructure(file) || /\.(?:cjs|json)$/i.test(file))
  if(restart) {
    f.requestRuntimeRestart(path.basename(restart))
    return
  }
  const epoch = configController.generation, credential = currentCredentialSession()
  const assertCurrent = () => {
    if(epoch !== configController.generation || credential !== currentCredentialSession()) throw Object.assign(new Error('Script invocation is no longer current'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED'})
  }
  for(const file of affected.values()) invalidateModuleVersion(file)
  const revision = String(++utilityRevision)
  const url = pathToFileURL(runtimeFacadeFile)
  url.searchParams.set('reload', revision)
  let nextF, utilities
  try {
    ({default: nextF} = await import(url.href))
    assertCurrent()
    utilities = await importPersonalUtilities(revision)
    assertCurrent()
    await ensureFeatureConfigurationReady()
  } catch(error) {
    assertCurrent()
    throw error
  }
  assertCurrent()
  commitUtilityReload(nextF, utilities)
  try {
    await ensurePackageDataRecovered()
  } catch(error) {
    if(epoch === configController.generation && credential === currentCredentialSession() && !isAdmissionDenial(error)) f.error(error, true)
    return
  }
  assertCurrent()
  f.info('[reload f] ' + path.basename(files.at(-1)))
}

/** Prepares descriptors without invoking accessors, then commits to the same live object. */
function commitUtilityReload(nextF, utilities) {
  if(!Object.isExtensible(f)) throw new Error('The utility facade is not extensible')
  const nextDescriptors = Object.getOwnPropertyDescriptors(nextF)
  const prototype = Object.getPrototypeOf(nextF)
  const draft = Object.create(prototype, Object.getOwnPropertyDescriptors(f))
  packageUtilities.removeOwnedBindings(draft)
  const liveNames = new Set(['addRun', 'addFocusRuns', 'locale', 'supportedLocales', 'fast', 'socketServer', 'socketBrowserHandlers', 'chrome', 'isLiveJs', 'reloadUtilities', 'isRuntimeInfrastructure', 'affectsUtilityFacade'])
  for(const name of Reflect.ownKeys(runtimeUtilityDescriptors)) {
    if(!liveNames.has(name) && !Object.hasOwn(nextDescriptors, name)) delete draft[name]
  }
  for(const name of Reflect.ownKeys(nextDescriptors)) {
    const descriptor = nextDescriptors[name], previous = runtimeUtilityDescriptors[name]
    if(liveNames.has(name) || previous && Reflect.ownKeys(descriptor).every(key => Object.is(descriptor[key], previous[key]))) continue
    Object.defineProperty(draft, name, descriptor)
  }
  const personal = commitPersonalUtilities(draft, utilities, personalUtilityBindings, new Set(Object.keys(nextDescriptors)))
  const descriptors = Object.getOwnPropertyDescriptors(draft)
  packageUtilities.invalidate()
  for(const name of Reflect.ownKeys(f)) {
    if(!Object.hasOwn(descriptors, name)) delete f[name]
  }
  Object.setPrototypeOf(f, prototype)
  Object.defineProperties(f, descriptors)
  runtimeUtilityDescriptors = nextDescriptors
  rememberPersonalUtilities(personal)
}

f.reloadUtilities = reloadUtilities
f.isRuntimeInfrastructure = isRuntimeInfrastructure
f.affectsUtilityFacade = affectsUtilityFacade
const {default: redisModule} = await import('./utils/redis.js')
const {registerJsPid} = await import('./utils/f-state.js')
const fastMessage = await import('./utils/f-message.js')
const redisConst = await import('./utils/channel.js')
const {startJsGrpcServer} = await import('./utils/js-grpc-server.js')
const localData = await import('./utils/local-data-store.js')
const {log} = redisModule
const {publishToFast, publishToFastAsync, subscribeToFast, sendToFast, waitForGrpcReady} = fastMessage
const {Listen, To, Key} = redisConst

globalThis._ = _
const {currentCredentialSession, waitForOpenService, onOpenServiceChange, hasOpenService, isOpenServiceReconnectError, isInventorySessionRpc} = await import('./utils/open-service-auth.js')
onOpenServiceChange(resetContentHostReady)

/** Fixed configuration effects over the existing authenticated host channel. */
async function callConfigurationRuntime(payload, options = {}) {
  // Content snapshots must not borrow a replacement session while awaiting authentication.
  const contentSession = payload.operation === 'registerContentItems' ? currentCredentialSession() : undefined
  const inventorySession = isInventorySessionRpc(payload) ? currentCredentialSession() : undefined
  const budget = ['apiDeviceChange', 'apiDevicePair', 'apiTlsSetup'].includes(payload.operation) ? 100000 : 45000
  const deadline = Math.min(Date.now() + budget, Number.isFinite(options.deadline) ? options.deadline : Infinity)
  try {
    traceStartupTiming('session-admission', 'begin')
    try {
      await waitForOpenService(undefined, deadline)
      traceStartupTiming('session-admission', 'ok')
    } catch(error) {
      traceStartupTiming('session-admission', 'failed', error)
      throw error
    }
    if(payload.operation === 'registerContentItems' && (!contentSession || contentSession !== currentCredentialSession()))
      throw new Error('Content host session changed before registration')
    if(isInventorySessionRpc(payload) && (!inventorySession || inventorySession !== currentCredentialSession()))
      throw Object.assign(new Error('Inventory host session changed before dispatch'), {code:'HOST_SESSION_EXPIRED'})
    const readinessSession = currentCredentialSession()
    const inspectLocaleRevision = payload.operation === 'inspect' ? ++localeRevision : 0
    if(payload.operation === 'inspect') traceStartupTiming('host-inspect', 'begin')
    const result = await new Promise((resolve, reject) => {
      exe.emit({topic: 'configurationRuntime', data: JSON.stringify({...payload, session: currentCredentialSession()})}, {deadline}, (error, response) => {
        if(error) return reject(Object.assign(new Error('The configuration host transport is unavailable.'),
          {code: payload.operation === 'registerContentItems' ? 'CONTENT_REGISTRATION_TRANSPORT_UNAVAILABLE' :
            isOpenServiceReconnectError(error) ? 'HOST_SESSION_EXPIRED' : 'PRODUCTION_BRIDGE_UNAVAILABLE'}))
        try {
          if(typeof response?.data !== 'string' || Buffer.byteLength(response.data) > 8 * 1024 * 1024 + 1024) throw new Error('Configuration response limit')
          resolve(JSON.parse(response.data))
        } catch { reject(new Error('The configuration host response is invalid.')) }
      })
    })
    if(payload.operation === 'inspect') traceStartupTiming('host-inspect', result?.ok === true ? 'ok' : 'failed', result?.error)
    if(payload.operation === 'inspect' && result?.ok === true && readinessSession === currentCredentialSession()) {
      markContentHostReady(result.result?.contentSourcesReady, readinessSession)
      if(inspectLocaleRevision === localeRevision && typeof result.result?.locale === 'string') {
        const locale = f.normalizeLocale(result.result.locale)
        f.locale = f.supportedLocales.includes(locale) ? locale : 'en'
      }
    }
    return result
  } catch(error) {
    if(payload.operation === 'inspect' && startupTimingPhases.has('host-inspect')) traceStartupTiming('host-inspect', 'failed', error)
    if(Number.isFinite(options.deadline) && Date.now() >= deadline) {
      throw Object.assign(new Error('Configuration refresh has not completed.'), {code: 'CONFIGURATION_NOT_READY'})
    }
    throw error
  }
}


/** Tracks a current startup instance, or cleans up an obsolete instance returned after an await. */
f.trackStartupFeature = async (file, module, instance, featureSnapshot) => {
  const result = startupResult(module, instance)
  try {
    assertFeatureContinuation(file, featureSnapshot)
  } catch(error) {
    const cleanup = result.dispose
    if(typeof cleanup === 'function') await cleanup()
    else f.error('An obsolete startup script returned without a cleanup hook. Restart FastJS to stop its existing callbacks: ' + path.basename(file), true)
    throw error
  }
  loadedStartupFeatures.set(path.resolve(file), result)
}
f.featureConfigValue = configuredValue
f.hasFeatureConfigValue = hasConfiguredValue
f.featureSpace = moduleUrl => featureSpace(moduleUrl, f.db, featureDataRoot || path.dirname(featureDatabasePath))
f.loadFeatureById = loadFeatureById
f.withFeatureInvocation = withFeatureInvocation
f.openFeatureConfiguration = openFeatureConfiguration
f.refreshFeatureConfiguration = refreshFeatures
const changedFeatureFiles = new Set()
let refreshApiListeners = () => {}
let closeApiListeners = () => {}
const featureLifecycles = new Map()
const featureLifecycleTokens = new Map()
/** Serialize each provider's cleanup/reload and discard superseded queued work. */
const hostInitializers = createHostInitLifecycle({
  waitReady: waitContentSourceReady,
  currentSession: currentCredentialSession,
  enabled: (file, snapshot) => { try { assertFeatureEnabled(file, snapshot);return true } catch { return false } },
  run: (file, signal) => withFeatureInvocation(file, async invocation => {
    const module = await loadFeatureModule(file)
    assertFeatureContinuation(file, invocation)
    const instance = typeof module.main === 'function' ? await module.main({signal}) : undefined
    return startupResult(module, instance)
  }),
  publish: (file, result) => loadedStartupFeatures.set(file, result),
  withdraw: file => { loadedStartupFeatures.delete(file);withdrawFeatureContent(file).catch(handleException) },
  report: handleException,
})
function onFeatureConfigurationChanged(file, detail) {
  setImmediate(() => refreshApiListeners())
  if(detail?.invalidateModule !== false) invalidateScriptTimers(file)
  if(featureForFile(file)?.category === 'host-init' || hostInitializers.has(file)) {
    hostInitializers.stop(file)
    if(detail?.invalidateModule !== false) invalidateModuleVersion(file)
    changedFeatureFiles.add(file)
    let snapshot
    try { snapshot = assertFeatureEnabled(file) } catch {}
    if(snapshot && hasOpenService()) hostInitializers.update(file, snapshot)
    else hostInitializers.stop(file)
    return Promise.resolve([])
  }
  if(hasFeatureContent(file)) traceContentLifecycle(["authority-invalidated","source-changed"].includes(detail?.reason)?detail.reason:"configuration-changed")
  if(suppressPackageReload) { packageReloadFiles.add(file); return Promise.resolve([]) }
  if(hasFeatureContent(file)) traceContentLifecycle("provider-withdraw")
  const withdrawal = withdrawFeatureContent(file)
  const moduleCleanup = detail?.invalidateModule !== false && !['node-init', 'host-init', 'system-init'].includes(featureForFile(file)?.category)
    ? invalidateScriptModule(file) : Promise.resolve()
  const token = {}
  featureLifecycleTokens.set(file, token)
  const previous = featureLifecycles.get(file) || Promise.resolve()
  const next = Promise.all([previous.catch(() => {}), withdrawal, moduleCleanup]).then(async () => {
    if(featureLifecycleTokens.get(file) !== token) return []
    return applyFeatureConfigurationChanged(file, () => featureLifecycleTokens.get(file) === token, detail?.invalidateModule !== false)
  })
  featureLifecycles.set(file, next)
  const finish = () => { if(featureLifecycles.get(file) === next) { featureLifecycles.delete(file); featureLifecycleTokens.delete(file) } }
  next.then(finish, finish)
  return next
}
/** Rebuilds registrations; an unchanged Host session recovery keeps its evaluated module. */
async function applyFeatureConfigurationChanged(file, isCurrent, invalidateModule = true) {
  const warnings = []
  if(invalidateModule) invalidateModuleVersion(file)
  changedFeatureFiles.add(file)
  const startup = loadedStartupFeatures.get(file)
  if(startup) {
    const cleanup = startup.dispose
    if(typeof cleanup === 'function') {
      await cleanup()
      loadedStartupFeatures.delete(file)
      if(hasFeatureContent(file)) traceContentLifecycle("provider-cleanup")
      if(!isCurrent()) return warnings
      try {
        await withFeatureInvocation(file, async invocation => {
          const next = await loadFeatureModule(file)
          assertFeatureContinuation(file, invocation)

          if(!isCurrent()) return
          if(hasFeatureContent(file)) traceContentLifecycle("provider-main")
          const instance = typeof next.main === 'function' ? await next.main({}) : undefined
          await f.trackStartupFeature(file, next, instance, invocation)
        })
      } catch(error) {
        if(!isAdmissionDenial(error)) throw error
      }
    } else {
      loadedStartupFeatures.set(file, startup)
      warnings.push('An already-running startup script has no cleanup hook. Restart FastJS to stop its existing callbacks.')
      f.error('Script configuration saved; an already-running startup script has no cleanup hook. Restart FastJS to stop its existing callbacks: ' + path.basename(file), true)
    }
  }
  if(!startup && startupFeaturesReady && featureForFile(file)?.category === 'node-init') {
    try {
      await withFeatureInvocation(file, async invocation => {
        const module = await loadFeatureModule(file)
        assertFeatureContinuation(file, invocation)

        if(!isCurrent()) return
        const instance = typeof module.main === 'function' ? await module.main({}) : undefined
        await f.trackStartupFeature(file, module, instance, invocation)
      })
    } catch(error) {
      if(!isAdmissionDenial(error)) throw error
    }
  }
  if(f.reloadWatch && /[\\/]watch[\\/]/.test(file)) await f.reloadWatch(file)
  const handlers = globalThis[Symbol.for('fast.handlers.state')]
  if(handlers) {
    for(const key of Object.keys(handlers.clipboardRunsMap || {})) {
      if(handlers.clipboardRunsMap[key]?.featureSnapshot?.file === file || handlers.clipboardRunsMap[key]?.filePath === file) delete handlers.clipboardRunsMap[key]
    }
    for(const key of Object.keys(handlers.focusRunsMap || {})) {
      if(handlers.focusRunsMap[key]?.featureSnapshot?.file === file || handlers.focusRunsMap[key]?.filePath === file || handlers.focusRunsMap[key]?.cmd?.filePath === file) delete handlers.focusRunsMap[key]
    }
  }
  if(!packageSocketReloadBatch && f.initBrowserSocket && /[\\/]socket-browser[\\/]/.test(file)) await f.initBrowserSocket()
  return warnings
}
const configRoots = [
  {runtime: true, path: moduleProjectRoot},
  ...(applicationProjectRoot && applicationProjectRoot !== moduleProjectRoot ? [{runtime: false, path: applicationProjectRoot}] : []),
]
const packageUtilities = createPackageUtilities({
  root: applicationProjectRoot, facade: f,
  generation: () => configController.generation, session: currentCredentialSession, request: callConfigurationRuntime,
  isFeature: isFeatureFile,
  load: (url, file) => runWithProjectIdentity({entryFile: file, language: 'javascript'}, () => import(url)),
  invalidateModule: invalidateModuleVersion,
  reportConflict: name => f.error(`package f utility conflict: ${name}`, true),
})
const dictionaryDataOwner='b89718bf-8a75-4b96-9937-424633b78966'
/** Resolve only the configured private application and literal functional paths. */
function packageDataScripts(payload, exporting) {
  const root=configRoots.find(item=>!item.runtime && typeof payload.root==='string' && path.resolve(payload.root).toLowerCase()===path.resolve(item.path).toLowerCase())
  if(!root || !Array.isArray(payload.scripts) || !payload.scripts.length || payload.scripts.length>1024) throw new Error('Invalid package data library')
  const physical=fs.realpathSync(root.path), metadata=path.join(physical,'package.json')
  const stat=fs.lstatSync(metadata)
  if(physical.toLowerCase()!==path.resolve(root.path).toLowerCase() || stat.isSymbolicLink() || !stat.isFile() || stat.nlink!==1 || stat.size>1024*1024 || JSON.parse(fs.readFileSync(metadata,'utf8').replace(/^\uFEFF/,''))?.fastgoto?.libraryId!==payload.libraryId) throw new Error('Package data library identity changed')
  const owners=[], seen=new Set()
  for(const script of payload.scripts) {
    if(!script || Object.keys(script).length!==2 || !Object.hasOwn(script,'id') || !Object.hasOwn(script,'relativePath') ||
      typeof script.relativePath!=='string' || script.relativePath.length>240 || /[\\:\x00-\x1f]/.test(script.relativePath) || path.posix.isAbsolute(script.relativePath) ||
      script.relativePath.split('/').some(part=>!part || part==='.' || part==='..') || !featureDirectories.includes(script.relativePath.split('/')[0]) || !/\.(?:js|cjs|mjs)$/.test(script.relativePath) || seen.has(script.relativePath) ||
      (script.id===null ? !exporting : canonicalFeatureId(script.id)!==script.id)) throw new Error('Invalid package data script')
    seen.add(script.relativePath)
    if(exporting) {
      const file=path.join(physical,...script.relativePath.split('/')), feature=featureForFile(file)
      const source=fs.lstatSync(file)
      if(source.isSymbolicLink() || !source.isFile() || source.nlink!==1 || fs.realpathSync(file).toLowerCase()!==file.toLowerCase() || !feature || feature.id!==script.id || feature.rootKey!==payload.libraryId) throw new Error('Package data source identity changed')
    }
    if(script.id!==null) owners.push(script.id)
  }
  if(new Set(owners).size!==owners.length) throw new Error('Duplicate package data owners')
  return owners
}
/** The shared dictionary is the sole built-in data provider outside selected scripts. */
function requireDictionaryDataOwner() {
  const matches=featuresInCategory('request').filter(feature=>canonicalFeatureId(feature.id)===dictionaryDataOwner)
  if(matches.length!==1 || path.relative(moduleProjectRoot,matches[0].file).replaceAll('\\','/')!=='request/dictionary.js') throw new Error('The shared dictionary owner is unavailable')
  return dictionaryDataOwner
}
const packageDataRuntime=createPackageDataRuntime({
  database:()=>runtimeScriptDatabase(featureDatabasePath), generation:()=>configController.generation,
  exportOwners:payload=>{
    const owners=packageDataScripts(payload,true)
    if(typeof payload.dictionary!=='boolean') throw new Error('Invalid dictionary data selection')
    if(payload.dictionary) owners.push(requireDictionaryDataOwner())
    return [...new Set(owners)]
  },
  importOwners:payload=>{
    const owners=packageDataScripts(payload,false)
    if(payload.records?.some(record=>record.scriptId===dictionaryDataOwner)) {
      if(payload.records.some(record=>record.scriptId===dictionaryDataOwner && !['dictionary','dictionary_en'].includes(record.name))) throw new Error('Invalid shared dictionary key')
      owners.push(requireDictionaryDataOwner())
    }
    return [...new Set(owners)]
  },
})
let packageDataRecoveredGeneration
let packageDataRecovery
/** Recover a committed data intent before admitting any functional module or callback. */
async function ensurePackageDataRecovered() {
  const epoch = configController.generation, credential = currentCredentialSession()
  await recoverPackageData()
  if(epoch !== configController.generation || credential !== currentCredentialSession()) throw Object.assign(new Error('Script invocation is no longer current'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED'})
  await packageUtilities.ensure()
  if(epoch !== configController.generation || credential !== currentCredentialSession()) throw Object.assign(new Error('Script invocation is no longer current'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED'})
}
/** Recover durable package data independently of utility imports and feature refresh. */
async function recoverPackageData() {
  const epoch=configController.generation
  if(packageDataRecoveredGeneration===epoch) return
  if(packageDataRecovery?.generation===epoch) return packageDataRecovery.work
  const read=async(operation,fields={})=>{
    let reply
    try { reply=await callConfigurationRuntime({protocol:1,operation,generation:epoch,...fields}) }
    catch(error) {
      if(epoch!==configController.generation || error?.code==='HOST_SESSION_EXPIRED') throw Object.assign(new Error('Script invocation is no longer current'),{code:'FAST_SCRIPT_NOT_AUTHORIZED'})
      throw error
    }
    if(epoch!==configController.generation || reply?.protocol===1 && typeof reply.generation==='string' && (reply.generation!==epoch || ['GENERATION_CHANGED','SESSION_UNAVAILABLE'].includes(reply?.error?.code))) throw Object.assign(new Error('Script invocation is no longer current'),{code:'FAST_SCRIPT_NOT_AUTHORIZED'})
    if(reply?.protocol!==1 || reply.generation!==epoch || reply.ok!==true) {
      const code=/^[A-Z][A-Z0-9_]{0,63}$/.test(reply?.error?.code) ? reply.error.code : 'INVALID_RESPONSE'
      throw Object.assign(new Error(`Redis package data recovery is unavailable (${code})`),{code:'PACKAGE_DATA_RECOVERY_REQUIRED'})
    }
    return reply.result
  }
  const work=(async()=>{
    const metadata=await read('packageDataRecovery')
    if(!Array.isArray(metadata?.imports) || metadata.imports.length>32) throw new Error('Invalid Redis package recovery inventory')
    for(const item of metadata.imports) {
      if(!item || Object.keys(item).length!==2 || typeof item.receiptSha256!=='string' || !/^[a-f0-9]{64}$/.test(item.receiptSha256)) throw new Error('Invalid Redis package receipt')
      await packageDataRuntime.recover(item.intent,(index,offset)=>read('readPackageDataRecovery',{libraryId:item.intent.libraryId,receiptSha256:item.receiptSha256,index,offset}),
        ()=>read('verifyPackageDataRecovery',{libraryId:item.intent.libraryId,receiptSha256:item.receiptSha256}))
    }
    if(epoch!==configController.generation) throw new Error('Redis package recovery session changed')
    packageDataRecoveredGeneration=epoch
  })()
  packageDataRecovery={generation:epoch,work}
  try { await work } finally { if(packageDataRecovery?.work===work) packageDataRecovery=undefined }
}
const packageInstaller = createPackageInstallRuntime({
  data:packageDataRuntime,
  generation: () => configController.generation,
  plan: payload => {
    const plan = packageInstallPlan(payload,packageWatchTargets,packageUtilities.providers(personalUtilityNames))
    // Recheck after draining: an admitted startup may finish registering its controller.
    plan.preflight=()=>{ for(const file of plan.features) {
      const entry=loadedStartupFeatures.get(file)
      if(entry && typeof(entry.instance?.dispose || entry.module.destroy || entry.module.dispose) !== 'function') throw Object.assign(new Error('An affected startup script has no cleanup hook; installation requires an explicit runtime stop'),{code:'PACKAGE_LIFECYCLE_UNMANAGED'})
    } }
    plan.preflight()
    return plan
  },
  freeze: plan => {
    if(plan) f.packageInstallVersion=(f.packageInstallVersion || 0)+1
    setPackageInstallBarrier(plan)
    if(!plan) {
      const pending=[...deferredPackageWatchEvents.values()];deferredPackageWatchEvents.clear()
      for(const replay of pending) setImmediate(replay)
    }
  },
  drain: drainPackageInvocations,
  stop: async (plan, stopped) => {
    plan.preflight?.()
    for(const file of plan.features) {
      invalidateScriptTimers(file)
      if(!['node-init','host-init','system-init'].includes(featureForFile(file)?.category)) {
        await invalidateScriptModule(file)
        if(!stopped.includes(file)) stopped.push(file)
      }
      const startup=loadedStartupFeatures.get(file)
      if(startup) {
        const cleanup=startup.dispose
        await cleanup()
        loadedStartupFeatures.delete(file)
        stopped.push(file)
      }
      const watched=f.closePackageWatch?.(file)
      if(watched && !stopped.includes(file)) stopped.push(file)
    }
  },
  refresh: plan => withPackageInstallLifecycle(async () => {
    const epoch = configController.generation, credential = currentCredentialSession()
    const assertCurrent = () => {
      if(epoch !== configController.generation || credential !== currentCredentialSession()) throw Object.assign(new Error('Script invocation is no longer current'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED'})
    }
    suppressPackageReload=true
    try {
      if(!plan.cacheInvalidated) {
        for(const file of plan.modules) invalidateModuleVersion(file)
        plan.cacheInvalidated=true
      }
      for(const file of plan.files) if(file.endsWith('.i18n.yml')) invalidateI18n(file)
      packageUtilities.invalidate()
      const utilities = await importPersonalUtilities(String(++utilityRevision))
      assertCurrent()
      rememberPersonalUtilities(commitPersonalUtilities(f, utilities, personalUtilityBindings, new Set(Object.keys(runtimeUtilityDescriptors))))
      await refreshFeatures()
    } finally {suppressPackageReload=false}
  }),
  resume: (plan, committed, stopped) => withPackageInstallLifecycle(async () => {
    const warnings=[...(plan.reloadWarnings || [])]
    let reloadFailed=plan.reloadFailed===true
    plan.startedHooks ??= new Set()
    plan.resumedFiles ??= new Set()
    const files=committed ? [...new Set([...plan.features,...packageReloadFiles])] : [...new Set(stopped)]
    packageReloadFiles.clear()
    // Invalidate the complete closure before importing any member.
    if(!plan.cacheInvalidated) {for(const file of plan.modules) invalidateModuleVersion(file);plan.cacheInvalidated=true}
    packageSocketReloadBatch=true
    try { for(const file of files) {
      if(plan.resumedFiles.has(file) && !(['node-init','host-init'].includes(featureForFile(file)?.category) && !loadedStartupFeatures.has(file)) && !(featureForFile(file)?.category==='watch' && !f.hasPackageWatch?.(file))) continue
      try {
        warnings.push(...await onFeatureConfigurationChanged(file))
        plan.resumedFiles.add(file)
        const feature=featureForFile(file)
        if(committed && ['cmd','input','copy'].includes(feature?.category)) {
          await withFeatureInvocation(file,async invocation=>{
            const module=await loadFeatureModule(file)
            assertFeatureContinuation(file,invocation)
            const changedKey=file+'\0onChanged'
            if(feature.category==='cmd' && typeof module.onChanged==='function' && !plan.startedHooks.has(changedKey)) {
              plan.startedHooks.add(changedKey)
              await module.onChanged()
            }
          })
        }
      } catch(error) {
        if(!isAdmissionDenial(error)) {reloadFailed=true;warnings.push('A committed script could not be reloaded: ' + path.basename(file))}
      }
    }
    } finally { packageSocketReloadBatch=false }
    if(!plan.socketStarted && files.some(file=>featureForFile(file)?.category==='socket-browser') && f.initBrowserSocket) {
      plan.socketStarted=true
      try {await f.initBrowserSocket()} catch(error) {if(!isAdmissionDenial(error)){reloadFailed=true;warnings.push('A committed socket handler could not be reloaded.')}}
    }
    plan.reloadFailed=reloadFailed;plan.reloadWarnings=warnings
    return {warnings,reloadFailed}
  })
})
let httpHandler
const serveHttp = (request, response) => {
  if(httpHandler) return httpHandler(request, response)
  response.writeHead(503, {'Cache-Control': 'no-store'})
  response.end('Service not ready')
}
const serverKoa = createApiChannelServer(serveHttp)
const httpPort = await listenFixed(serverKoa, fastEndpoints.HTTP, '127.0.0.1')
serverKoa.on('close', () => setServiceEndpoint('HTTP', 0))
serverKoa.on('error', () => { setServiceEndpoint('HTTP', 0); console.error('HTTP listener unavailable') })
// The canonical configuration origin must bind before publishing HTTP readiness.
const serverConfigKoa = createApiChannelServer(serveHttp, {requestTimeout: 120000, connectionLifetime: 180000})
try {
  await new Promise((resolve, reject) => {
    serverConfigKoa.once('error', reject)
    serverConfigKoa.listen({port: httpPort, host: '127.0.0.2'}, () => {
      serverConfigKoa.off('error', reject)
      resolve()
    })
  })
} catch(error) {
  closeApiChannelService()
  serverKoa.close()
  serverKoa.closeAllConnections()
  throw Object.assign(new Error('Required configuration listener unavailable'), {code: 'API_CONFIGURATION_UNAVAILABLE', listenerCode: error?.code})
}
serverConfigKoa.on('error', () => {
  httpHandler = undefined
  setServiceEndpoint('HTTP', 0)
  closeApiListeners()
  serverKoa.close()
  console.error('Required configuration listener unavailable; HTTP stopped')
})
serverKoa.once('close', () => {serverConfigKoa.close();serverConfigKoa.closeAllConnections()})
const caPairingFence = createCaPairingFence(() => pairing.idle())
const configController = createRuntimeConfigController({
  caPairingFence,
  itemMobile: {isSecureRequest: isApiSecureRequest, tlsAddresses: getApiTLSAddresses,
    refreshListeners: () => refreshApiListeners(), listenerReady: address => apiLanListeners.readyForItems(address)},
  apiDeviceGuide: () => getApiDeviceGuide(httpPort),
  installApiTlsConsumer: install => installApiTlsConsumer(install, caPairingFence.acquire), onApiTlsChange: () => refreshApiListeners(),
  apiDeviceCatalog: () => featuresInCategory('api').filter(feature => typeof feature.id === 'string' && feature.id).map(feature => ({id: feature.id, label: path.basename(feature.file, path.extname(feature.file))})),
  onContentItemAction: contentItemAction, startupTiming: traceStartupTiming,
  packageInstaller, packageData:packageDataRuntime, recoverPackageData:ensurePackageDataRecovered, identityRepair: true, deferInitialDiscovery: true, isRuntimeReady: isFeatureConfigurationReady,
  roots: configRoots, request: callConfigurationRuntime, openScriptPackage: requestScriptPackage,
  openScriptFile: async (file, {assertAuthorized}) => {
    assertAuthorized()
    await f.gotoJs(file)
    return {opened: true}
  },
  currentEditorFile:sourceWindow=>f.editorBridge?.getCurrentConfigurationFile?.(sourceWindow),
  isConnected: hasOpenService, subscribeGeneration: onOpenServiceChange,
  httpPort,
  refreshRuntime: refreshFeatures, invalidateRuntime: () => invalidateFeatures(undefined, {hostSession: true}), reconcileStorageIdentity,
  ensureRuntimeReady: ensureFeatureConfigurationReady,
  createPolicyHooks: options => createConfigurationPolicyHooks({...options, runtimeRoot: moduleProjectRoot, discoveryFile:path.join(featureDataRoot||path.dirname(featureDatabasePath),'script-config-discovery.v1.json')}),
})
configureContentItems({generation: () => configController.generation, session: currentCredentialSession, connected: hasOpenService, module: file => loadedStartupFeatures.get(file)?.module, register: payload => configController.registerContentItems(payload)})
configController.host.on('generation', expireContentItemActions)
setScriptIdentityResolver(identity => configController.ensureScriptIdentityForStorage(identity))
/** Reports only fixed diagnostic values; initialization errors may contain private data. */
function reportFeatureConfigurationFailure(error, stage) {
  if(!hasOpenService() || isOpenServiceReconnectError(error)) return
  const codes = ['LIBRARY_ID_MISSING', 'LIBRARY_ID_INVALID', 'LIBRARY_ID_DUPLICATE', 'IDENTITY_SCAN_INCOMPLETE', 'TRUST_ROOT_CHANGED', 'TRUST_INVENTORY_CHANGED', 'TRUST_SOURCE_CHANGED', 'TRUST_OLD_LOCATION_PRESENT', 'TRUST_IDENTITY_CHANGED', 'TRUST_IDENTITY_METADATA_CONFLICT', 'TRUST_RECOVERY_REQUIRED', 'TRUST_OUTCOME_UNKNOWN', 'IDENTITY_REPAIR_BARRIER_PENDING', 'PROTECTED_CONFIG_INVALID']
  const code = codes.includes(error?.code) ? error.code : 'FEATURE_CONFIGURATION_FAILED'
  f.error([
    'Script configuration is unavailable. Functional scripts remain blocked until the protected host bridge reconnects.',
    `Feature configuration failure: stage=${stage === 'initialize' ? 'initialize' : 'refresh'}; code=${code}`,
  ], true)
}

// A missing real Core/host bridge leaves all execution grants invalid. Keep the
// authenticated diagnostic page and the rest of the runtime infrastructure alive.
try {
  await initializeFeatures(configRoots, configController.provider, onFeatureConfigurationChanged, {readOnlyInventory: true, onSourceChanged: (file, detail) => onFeatureConfigurationChanged(file,{reason:"source-changed", ...detail}), prepareInventory: configController.prepareInventory, deferInitialRefresh: true, onConfigurationRequired:configController.notifyConfigurationRequired,
    beforeInvocation:ensurePackageDataRecovered, dataReady:()=>packageDataRecoveredGeneration===configController.generation && packageUtilities.ready(),
    resolveStaticImport: (specifier, parentURL) => resolveStaticImport(specifier, parentURL), startupTiming: traceStartupTiming})
} catch(error) {
  await invalidateFeatures()
  reportFeatureConfigurationFailure(error, 'initialize')
}

const moduleExtensions = new Set(['.js', '.cjs'])
const onTopChangedHandlers = new Map()
const windowLocationChangedHandlers = new Map()

function bindWindowChangeHandler(handler) {
  return bindScriptCallback(async window => {
    try { await handler(window) } catch(error) { f.error(error) }
  })
}

/** Removes script-owned window subscriptions on reload, including callbacks already queued. */
function subscribeWindowChange(handlers, handler, name) {
  if(typeof handler !== 'function') throw new TypeError(name + ': handler must be a function')
  const owner = currentScriptTimerOwner()
  for(const callback of handlers.values()) {
    if(callback.original === handler && callback.owner === owner) return callback.unsubscribe
  }
  let active = true
  let unregister = () => {}
  const unsubscribe = () => {
    if(!active) return false
    active = false
    unregister()
    return handlers.delete(bound)
  }
  const bound = bindWindowChangeHandler(window => { if(active) return handler(window) })
  bound.original = handler
  bound.owner = owner
  bound.unsubscribe = unsubscribe
  handlers.set(bound, bound)
  unregister = registerScriptCleanup(unsubscribe)
  return unsubscribe
}

/** Subscribe to geometry updates without rerunning foreground-window handlers. */
f.subscribeOnWindowLocationChanged = handler => {
  return subscribeWindowChange(windowLocationChangedHandlers, handler, 'subscribeOnWindowLocationChanged')
}

f.subscribeOnTopChanged = handler => {
  return subscribeWindowChange(onTopChangedHandlers, handler, 'subscribeOnTopChanged')
}

function notifyOnTopChanged(window) {
  for(const handler of onTopChangedHandlers.values()) handler(window)
}

function isModuleFile(filePath) {
  return moduleExtensions.has(path.extname(filePath))
}

async function runNodeInitModules() {
  let timingCount = 0
  for(const nodeInitPath of projectPaths('node-init')) {
    await f.util.readDirAsync(nodeInitPath, {
      deepness: 13,
      fileCallback: async ({filePath}) => {
        if(!isModuleFile(filePath)) return
        const timingPrefix = timingCount < 32 ? `node-init-${++timingCount}` : undefined
        let timingPhase
        try {
          if(timingPrefix) {
            timingPhase = `${timingPrefix}-admit`
            traceStartupTiming(timingPhase, 'begin')
          }
          await withFeatureInvocation(filePath, async invocation => {
            if(timingPhase) traceStartupTiming(timingPhase, 'ok')
            timingPhase = undefined
            if(timingPrefix) {
              timingPhase = `${timingPrefix}-import`
              traceStartupTiming(timingPhase, 'begin')
            }
            const module = await loadFeatureModule(filePath)
            if(timingPhase) traceStartupTiming(timingPhase, 'ok')
            timingPhase = undefined
            const {main} = module
            assertFeatureContinuation(filePath, invocation)

            if(timingPrefix && typeof main === 'function') {
              timingPhase = `${timingPrefix}-main`
              traceStartupTiming(timingPhase, 'begin')
            }
            const instance = typeof main === 'function' ? await main({}) : undefined
            if(timingPhase) traceStartupTiming(timingPhase, 'ok')
            timingPhase = undefined
            if(timingPrefix) {
              timingPhase = `${timingPrefix}-track`
              traceStartupTiming(timingPhase, 'begin')
            }
            await f.trackStartupFeature(filePath, module, instance, invocation)
            if(timingPhase) traceStartupTiming(timingPhase, 'ok')
            timingPhase = undefined
          })
        } catch(e) {
          if(timingPhase) traceStartupTiming(timingPhase, 'failed', e)
          if(!isAdmissionDenial(e)) f.error(e, true)
        }
      },
    })
  }
}

function warmF13Modules() {
  setTimeout(async () => {
    try {
      for(const directory of ['clipboard-cmd', 'code']) {
        for(const modulePath of projectPaths(directory)) {
          await f.util.readDirAsync(modulePath, {
            deepness: 13,
            fileCallback: async ({filePath}) => {
              if(!isModuleFile(filePath)) return
              try {
                await withFeatureInvocation(filePath, async invocation => {
                  await loadFeatureModule(filePath)
                  assertFeatureContinuation(filePath, invocation)

                })
              } catch(e) {
                if(!isAdmissionDenial(e)) f.error(e, true)
              }
            },
          })
        }
      }
    } catch(e) {
      if(!isAdmissionDenial(e)) f.error(e, true)
    }
  })
}

let lastDoc = {}
function bindIdeCurrentWindowProperties() {
  const filePath = f.editorBridge?.getCurrentFilePath?.()
  if(filePath) f.fast.currentWindow.filePath = filePath
  const dir = f.editorBridge?.getCurrentProjectBasePath?.()
  if(dir) f.fast.currentWindow.dir = dir
}
/**
 * 输入提示(逗号命令, 分号命令)
 * @param doc
 */
const d = (strs, ...args) => {
  let doc = ''
  for(let i = 0; i < _.size(strs); i++) {
    doc += strs[i]
    doc += args[i] || ''
  }
  
  let fromFile
  let row
  let isJoinLast = false
  fromFile = _.find(f.getFilesFromException(new Error()), (file, k) => {
    return f.isValidFileRowCol(file)
  })
  
  row = parseInt(_.first(fromFile.match(/(?<=:)\d+(?=:\d+$)/) || []))
  let fromFileMore=fromFile
  fromFile = _.replace(fromFile, /:\d+:\d+$/g, '')
  
  
  isJoinLast = fromFile === lastDoc.fromFile && row === lastDoc.row + 1
  
  if(!isJoinLast && !_.startsWith(doc, '  ')) doc = '\n' + doc
  
  let dd = {
    doc,
    fromFile,
    fromFileMore,
    row,
    time: new Date()
  }
  lastDoc = dd
  f.docs.push(dd)
}
globalThis.d = d
if(!process.argv.includes('-dev')) {
  console.log = f.show
  console.error = e => {
    if(_.isString(e) && _.startsWith(e, 'TeX parse')) return
    f.error(e, false)
  }
}

//  ➞ idea 代码提示
// eslint-disable-next-line
if(false) {
  // 1eslint-disable-next-line
  
  
  window.f = f
  window.d = d
  // idea tip
  if(false) {
    (async () => {
      window.f = await import('./utils/f.js')
    })()
  }
  window._ = _
  const exe = await import('./proto/exe-auto.js')
  window.exe = exe
}
process.on('uncaughtException', handleException)
process.on('unhandledRejection', handleException)

let initTime = new Date()

let filesException = []
const pendingErrorFiles = []

// 全局异常处理
function handleException(err) {
  if(err?.isShow === false) return
  if(_.startsWith(err.message, 'Tex parse')) return
  if(new Date() - initTime < 5000 && /f\..+is not a function/g.test(err.message)) {
    return
  }
  
  
  let errStr = err.stack?.toString() || ''
  let files = f.getFilesFromException(err)
  let projectPaths = f.jsPaths.map(v => f.path.normalize(v).toLowerCase())
  
  files = _.map(files, (file, k) => {
    file = _.replace(file, /^file:\/\/\/([a-z]:[\/\\])/i, '$1')
    return f.path.normalize(file)
  })
  
  let lines = _.split(errStr, /\r?\n/g)
  
  
  if(_.includes(lines[0], '.js') && !_.includes(lines[0], ' ')) {
    let lineErr = _.find(lines, (line, k) => _.includes(line, '^'))
    if(lineErr) {
      files.unshift(lines[0] + ':' + (lineErr.indexOf('^') + 1))
    } else {
      files.unshift(lines[0])
    }
  }
  
  _.remove(files, file => {
    let filePath = f.path.normalize(_.replace(file, /^file:\/\/\/([a-z]:[\/\\])/i, '$1')).toLowerCase()
    return !/[\\/]/.test(file) ||
      !projectPaths.some(projectPath => filePath === projectPath || filePath.startsWith(projectPath + f.path.sep)) ||
      /\b(node_modules)\b/g.test(file)
  })
  let first = _.first(files)
  let willShow = false
  if(!filesException.includes(first)) {
    filesException.push(first)
    
    if(!_.endsWith(err.message, ' .')) {
      willShow = true
    }
  }
  if(first && willShow) {
    if(f.fast.handshakeTime) {
      addErrorCommand(first)
    } else {
      pendingErrorFiles.push(first)
    }
  }
  if(err.message.includes('resource busy or locked')) {
    willShow = false
  }
  
  f.error(err, willShow, first) // 这里传 Error 对象 ➞ 会渲染路径
}

/** Registers error navigation after the Host has supplied the display locale. */
function addErrorCommand(first) {
  f.addRun({
    filePath: fileURLToPath(import.meta.url),
    name: f.tLong({"en":"Locate error","zh-CN":"定位错误","zh-TW":"定位錯誤","ja":"エラー箇所へ移動","es":"Localizar el error","de":"Fehlerstelle finden","fr":"Localiser l’erreur", ko: "오류 위치로 이동"}),
    icon: 'js',
    isShowLater: true,
    isDefault: true,
    run: async () => {
      await f.gotoJs(first)
    }
  })
}

// 初始化当天和本周的共享变量，并按周期自动清理和持久化
const persistenceErrorTimes = new Map()

/** Logs a state persistence failure once per tag per minute. */
function reportPersistenceError(error, tag) {
  const now = Date.now()
  if(now - (persistenceErrorTimes.get(tag) || 0) < 60_000) return
  persistenceErrorTimes.set(tag, now)
  f.error(error, false, tag)
}


f.__tempdir = process.env.tempDir

setTimeout(async () => {
  let desktop = localData.getString('●desktop') || await runtimeDb.get('●desktop')
  desktop = f.util.unQuotes(desktop)
  f.desktop = desktop ? f.path.join(desktop) : f.path.join(f.os.homedir(), 'Desktop')
  watchPaths()
  
  // Period objects are acquired lazily from each script's fixed identity/date bucket.
  // Legacy global __dataToday/__dataWeek values remain untouched for later migration.

  // The host synchronizes both windows on connect. A delayed cache read can overwrite live focus.
  if(f.timeInputManual === 0) {
    f.timeInputManual = new Date(await runtimeDb.hget('fast', 'timeInputManual'))
  }
  
})

// endregion

// region task 守护
const interval = 5_000


let lastTime = 0
let timerId

function runTimers() {
  timerId = _.uniqueId()
  let tid = timerId
  let t = setInterval(async () => {
    if(tid !== timerId) {
      clearInterval(t)
      return
    }
    lastTime = new Date()
    // 定时任务
    for(const timerPath of projectPaths('timer')) {
      await f.util.readDirAsync(timerPath, {
        fileCallback: async ({filePath}) => {
          if(isModuleFile(filePath)) {
            lastTime = new Date()
            setTimeout(async () => {
              try {
                // Admission happens when this tick actually starts, not when it was queued.
                await withFeatureInvocation(filePath, async invocation => {
                  const {main} = await loadFeatureModule(filePath)
                  assertFeatureContinuation(filePath, invocation)

                  await main()
                })
              } catch(error) { if(!isAdmissionDenial(error)) f.error(error, true) }
            })
          }
        },
      })
    }
  }, interval)
}

function daemon() {
  if(new Date() - lastTime < 2 * interval) return
  
  if(!f.fast?.currentWindow?.process) {
    setTimeout(() => {
      f.emit('initCurrentWindow', {}).then()
    }, 2000)
  }
  runTimers()
  if(process.env.FASTJS_RUNTIME_ROOT) return
  
  setInterval(async () => {
    if(lastTime && new Date() - lastTime > 60_000) {
      runTimers()
    }
    // Legacy direct launches may opt in using an explicit host launch contract.
    // Installed/runtime launches already returned above and never use this watchdog.
    if(process.env.FASTJS_LEGACY_HOST_AUTOSTART !== '1') return
    const executable = process.env.FAST_HOST_EXECUTABLE || ''
    if(!executable || !path.isAbsolute(executable) || !fs.existsSync(executable)) return
    const executableName = path.basename(executable)
    if(!(await f.isRunningByCmd(executableName))) {
      const marker = process.env.FAST_HOST_PUBLISH_MARKER || ''
      const publishMarkerTime = marker && path.isAbsolute(marker)
        ? fs.statSync(marker, {throwIfNoEntry: false})?.mtimeMs : undefined
      if((f.__timeFastRelease && new Date() - f.__timeFastRelease < 120_000) ||
        (publishMarkerTime && new Date() - publishMarkerTime < 120_000)) return
      childProcess.execFile(executable, [], {windowsHide: true}, error => error && f.error(error, true))
    }
  }, 5000)
}

daemon()

const execSync = childProcess.execSync

let lastReceivedFromExeTime = new Date()


// VS ➞ fast.exe 上次监听到的时间
let lastWatchVSFastTime = new Date()

function isFastexeEditting() {
  return new Date().getTime() - lastWatchVSFastTime.getTime() < 20 * 1000
}


// endregion

// region 环境上下文
if(process.argv.includes('-dev')) {
  f.isDev = true
}

// socket-browser
f.initBrowserSocket = async () => {
  f.socketBrowserHandlers = {}
  for(const socketBrowserPath of projectPaths('socket-browser')) {
    await f.util.readDirAsync(socketBrowserPath, {
      fileCallback: async ({filePath}) => {
        if(!isModuleFile(filePath)) return
        let featureSnapshot
        if(isFeatureFile(filePath)) { try { featureSnapshot = assertFeatureEnabled(filePath) } catch { return } }
        let fileName = f.path.basename(filePath)
        fileName = fileName.substr(0, fileName.lastIndexOf('.'))
        fileName = f.to.humpName(fileName)
        try {
          await withFeatureInvocation(filePath, async invocation => {
            await loadFeatureModule(filePath)
            assertFeatureContinuation(filePath, invocation)

          }, featureSnapshot)
        } catch(error) { if(isAdmissionDenial(error)) return; throw error }
        f.socketBrowserHandlers[fileName] = {
          async onMessage(...args) {
            return withFeatureInvocation(filePath, async invocation => {
              const current = await loadFeatureModule(filePath)
              assertFeatureContinuation(filePath, invocation)

              return current.onMessage?.(...args)
            }, featureSnapshot)
          },
        }
      },
    })
  }
}
await f.initBrowserSocket()


f.fast = f.installCurrentUrlCache({
  windows: {}, // 窗口信息 hwnd: window
  clipboard: {
    type: 'text',
    files: null,
    id: '',
    fromFile: '',
    fromWindow: '3343674',
    fromWindowTitle: '',
    fromWindowProcess: '',
    time: '',
    text: '',
  },
  currentWindow: {
    /**
     * 窗口标题
     */
    title: '',
    /**
     * 程序进程名 没有.exe
     */
    process: '',
    /**
     * if 目录 ➞ 路径
     */
    dir: '',
    className: '',
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  },
  lastaWindow: {
    /**
     * 窗口标题
     */
    title: '',
    /**
     * 程序进程名 没有.exe
     */
    process: '',
    /**
     * if 目录 ➞ 路径
     */
    dir: '',
  },
  
  editable: true,
  _perfectMatchTime: 0,
  /**
   * 有完美匹配命令
   * 剪切板命令完美匹配到命令的时间, 在之后一段时间不会发送剪切板命名 ➞ fast
   * @returns {boolean}
   */
  get hasPerfectMatch() {
    return this.editable && (new Date() - this._perfectMatchTime < 1800)
  },
  set hasPerfectMatch(val) {
    if(val) {
      let fromFile = _.find(f.getFilesFromException(new Error()), (file, k) => {
        return f.isValidFileRowCol(file)
      })
      f.lastRunnedJs = fromFile
      if(!this.editable) return
      this._perfectMatchTime = new Date()
      this._perfectMatchSent = f.isRunningF13({data: 'perfectMatch'})
    } else {
      this._perfectMatchTime = new Date(0)
    }
  },
  
})


// endregion

const loadJsCommands = () => import('./handlers/js-command.js')
const loadCode = () => import('./handlers/code.js')
const loadClipboard = () => import('./handlers/clipboard.js')
const loadFocus = () => import('./handlers/focus.js')
await Promise.all([loadJsCommands(), loadClipboard(), loadFocus()])
f.runJsCmd = (...args) => loadJsCommands().then(module => module.runJsCmd(...args))

// region onMsg

/**
 * 消息处理
 * @param channel
 * @param msg
 */
function onMsg(channel, msg) {
  this.type = null
  this.msgObj = null
  switch(channel) {
    case Listen.CtrlAltI:
      this.type = this.type || 'up'
    case Listen.CtrlAltK:
      this.type = this.type || 'down'
    case Listen.CtrlAltJ:
      this.type = this.type || 'left'
    case Listen.CtrlAltL:
      this.type = this.type || 'right'
      msg = JSON.parse(msg || '{}')
      f.onUDLR(this.type, msg).then()
      break
    case Listen.ToContext:
      this.msgObj = JSON.parse(msg)
      break
    case Listen.ToRefreshJsServer:
      // Editor save notifications carry one source path; only an explicit empty request restarts Node.
      if(!msg) { f.reStartJs(); break }
      refreshFeatures(msg).then(result => {
        if(result?.warnings?.length) f.show(result.warnings, true)
      }).catch(error => {
        if(isOpenServiceReconnectError(error)) return
        f.error(f.tLong({"zh-CN":"脚本更新失败，请等待配置就绪后重试。","en":"Script refresh failed. Wait for configuration to be ready and try again."}), true)
      })
      break
    case Listen.ToWindowLocationChanged: {
      const geometry = JSON.parse(msg)
      const currentWindow = f.fast.currentWindow
      if(!geometry?.hwnd || geometry.hwnd !== currentWindow?.hwnd) break
      if(!['x', 'y', 'width', 'height'].every(key => Number.isFinite(geometry[key]))) break
      Object.assign(currentWindow, {x: geometry.x, y: geometry.y, width: geometry.width, height: geometry.height})
      currentWindow.monitor = geometry.monitor ?? null
      currentWindow.screens = Array.isArray(geometry.screens) ? geometry.screens : []
      delete currentWindow.isScreenFull
      for(const handler of windowLocationChangedHandlers.values()) handler(currentWindow)
      break
    }
    case Listen.ToFocusCmdContent: // create focus
      let focusContent = JSON.parse(msg)
      if(!focusContent?.hwnd) break
      if(f.isVsCode?.()) {
        let has
        focusContent.title = _.replace(focusContent.title, /^[•●] /g, v => {
          has = true
          return ''
        })
        if(has) msg = JSON.stringify(focusContent)
      }
      const previousWindow = f.fast.currentWindow
      updateWindowHistory(f.fast, focusContent)
      const focusChanged = String(previousWindow?.hwnd ?? '') !== String(focusContent.hwnd ?? '') ||
        previousWindow?.title !== focusContent.title || previousWindow?.process !== focusContent.process
      if(f.isBrowser(focusContent.process)) f.notifyBrowserUrlChange(focusChanged)
      else if(focusChanged) f.invalidateCurrentUrlCache()
      
      bindIdeCurrentWindowProperties()
      
      // 正在开发什么类型的文件
      if(f.isJs()) {
        f.editCodeType = 'js'
      } else if(f.isPy()) {
        f.editCodeType = 'py'
      } else if(f.isJava()) {
        f.editCodeType = 'java'
      } else if(f.isGo()) {
        f.editCodeType = 'go'
      } else if(f.isCs()) {
        f.editCodeType = 'cs'
      } else if(f.isRs()) {
        f.editCodeType = 'rs'
      } else if(f.isC()) {
        f.editCodeType = 'c'
      } else if(f.isCpp()) {
        f.editCodeType = 'cpp'
      } else {
        f.editCodeType = ''
      }
      notifyOnTopChanged(focusContent)
      
      focusContent.__getTime = _.now()
      f.fast.windows ??= {}
      f.fast.windows[focusContent.hwnd] = focusContent
      
      const windowCutoff = Date.now() - 30 * 60_000
      for(const [hwnd, window] of Object.entries(f.fast.windows)) {
        if(window.__getTime < windowCutoff) delete f.fast.windows[hwnd]
      }
      
      // 执行窗口切换事件
      let cbs = f.processShowEvents[f.fast.currentWindow.process]
      if(cbs) {
        for(let cb of cbs) {
          setTimeout(() => {
            cb()
          }, 500)
        }
        f.processShowEvents[f.fast.currentWindow.process].length = 0
      }
      
      

      if(!focusContent.skipFocusCommands) loadFocus().then(module => module.createFocusCmd(focusContent))
      
      // 正在 VS ➞ fast.exe
      if(f.editorBridge?.getCurrentPlatform?.() === 'visualStudio' && f.editorBridge?.getCurrentProjectName?.() === 'fast') lastWatchVSFastTime = new Date()
      
      break
    case Listen.ToFocusCmdCancel:
      loadFocus().then(module => module.cancelFocusCommands())
      break
    case Listen.ToFocusCmdRun: // run focus
    {
      let runFocus = JSON.parse(msg)
      loadFocus().then(module => module.runFocusCommand(runFocus)).catch(handleException)
    }
      break
    case Listen.ToRunJsCmd: // jsCmd
      {
        const pending = f.pendingInputCommands ||= new Set()
        const running = loadJsCommands().then(module => module.runJsCmd(msg))
        pending.add(running)
        running.finally(() => pending.delete(running)).catch(handleException)
      }
      break
    case Listen.Ctrl3:loadJsCommands().then(module => module.ctrl3())
      break
    case Listen.Ctrl4:
      loadJsCommands().then(module => module.ctrl4())
      break
    case Listen.Ctrl5:
      loadJsCommands().then(module => module.ctrl5())
      break
    case Listen.Ctrl6:
      loadJsCommands().then(module => module.ctrl6())
      break
    case Listen.RequestCommon:
      {
        const request = JSON.parse(msg)
        if(request.type === 'refreshBrowserUrl') {
          let context = {}
          try { context = typeof request.data === 'string' ? JSON.parse(request.data) : request.data || {} } catch {}
          Promise.resolve(f.refreshBrowserUrl(context)).catch(handleException)
          break
        }
        loadJsCommands().then(module => module.requestCommon(request)).catch(handleException)
      }
      break
    case Listen.ToIsJsServerStart:
      localeRevision++
      daemon()
      f.emit('isLiveJs', {}).then()
      let handshake = {}
      try {
        handshake = JSON.parse(msg)
      } catch (e) {
      }
      const selectedLocale = f.normalizeLocale(handshake.locale)
      const advertisedLocales = supportedLocales(handshake.supportedLocales)
      f.supportedLocales = advertisedLocales
      f.locale = advertisedLocales.includes(selectedLocale) ? selectedLocale : 'en'
      if(f.locale !== selectedLocale && !unsupportedLocalesReported.has(selectedLocale)) {
        unsupportedLocalesReported.add(selectedLocale)
        f.error(f.tLong({
          en: `Unsupported locale ${selectedLocale}; supported: ${advertisedLocales.join(', ')}`,
          'zh-CN': `不支持的语言 ${selectedLocale}; 可用语言: ${advertisedLocales.join(', ')}`,
          'zh-TW': `不支援的語言 ${selectedLocale}; 可用語言: ${advertisedLocales.join(', ')}`,
          es: `Idioma no admitido ${selectedLocale}; idiomas disponibles: ${advertisedLocales.join(', ')}`,
          ja: `サポートされていない言語 ${selectedLocale}; 利用可能な言語: ${advertisedLocales.join(', ')}`,
          de: `Nicht unterstützte Sprache ${selectedLocale}; verfügbare Sprachen: ${advertisedLocales.join(', ')}`,
          fr: `Langue non prise en charge ${selectedLocale}; langues disponibles : ${advertisedLocales.join(', ')}`,
          ko: `지원하지 않는 언어 ${selectedLocale}; 지원 언어: ${advertisedLocales.join(', ')}`,
        }), true)
      }
      markContentHostReady(handshake.contentSourcesReady, currentCredentialSession())
      f.fast.version = _.get(handshake, 'version')
      f.fast.pythonExe = handshake.pythonExe
      f.fast.handshakeTime = new Date()
      for(const file of pendingErrorFiles.splice(0)) addErrorCommand(file)
      let fastHwnd = handshake.hwnd || _.last(_.split(msg, '?'))
      if(!f.fast.path && _.isString(handshake.path) && handshake.path) {
        f.fast.path = handshake.path
      }
      void f.refreshBrowserNativeHost().catch(() => {})
      
      if(f.__fastHwnd !== fastHwnd) {
        f.__fastHwnd = fastHwnd
        init()
      }
      break
    case Listen.ToStopJsServer: // stop
      if(shouldStopJsServer(msg)) {
        let exitCode = 0
        closeApiListeners()
        prepareNodeExit('stop').catch(() => {
          exitCode = 1
          console.error('JavaScript exit cleanup failed during Node stop')
        }).then(() => configController.dispose()).catch(handleException).finally(() => {
          serverKoa?.close?.()
          process.exit(exitCode)
        })
      }
      break
    case Listen.OnClipboardChange: // onClipboardChange
      let content = JSON.parse(msg)
      loadClipboard().then(module => module.onClipBoardChange(content))
      break
    case Listen.ToCliipboardContent: // create 剪切板命令
      let clipBoardContent = JSON.parse(msg)
      if(clipBoardContent.isForCode) {
        loadCode().then(module => module.code(clipBoardContent))
        break
      }
      
      loadClipboard().then(module => {
        module.updateClipboard(clipBoardContent)
        return module.createClipboardCmd(clipBoardContent)
      })
      break
    case Listen.ToOnInput: // on input
      loadClipboard().then(module => module.onInput(msg))
      break
    case Listen.PythonToJs: // 接受python响应消息
    {
      let msg_ = JSON.parse(msg)
      if(!msg_.tid) {
        f.error([f.tLong({
          en: 'Python response is missing tid ',
          'zh-CN': 'Python 响应消息中缺少 tid ',
          'zh-TW': 'Python 回應訊息中缺少 tid ',
          es: 'A la respuesta de Python le falta tid ',
          ja: 'Python の応答に tid がありません ',
          de: 'In der Python-Antwort fehlt tid ',
          fr: 'La réponse Python ne contient pas de tid ',
         ko: "Python 응답에 tid가 없습니다 "}) + '\n     | ', msg_], true)
        break
      }
      if(f.pyCallbacks[msg_.tid]) {
        f.pyCallbacks[msg_.tid](msg_)
        delete f.pyCallbacks[msg_.tid]
      }
    }
      break
    case Listen.ToCliipboardRun: // run 剪切板命令
    {
      let runObj = JSON.parse(msg)
      loadClipboard().then(module => module.runClipboardCommand(runObj)).catch(handleException)
    }
      break
    default:
      log(`${channel} - case out`)
      break
  }
}


const stopId = {
  timestamp: Date.now(),
  pid: process.pid,
}

function shouldStopJsServer(msg) {
  if(!msg) return true

  try {
    const sender = JSON.parse(msg)
    const timestamp = Number(sender?.timestamp)
    if(!Number.isFinite(timestamp)) return true
    if(timestamp !== stopId.timestamp) return timestamp > stopId.timestamp

    const pid = Number(sender?.pid)
    return Number.isFinite(pid) && pid > stopId.pid
  } catch(e) {
    const timestamp = Date.parse(msg)
    return !Number.isFinite(timestamp) || timestamp > stopId.timestamp
  }
}

subscribeToFast(Reflect.ownKeys(Listen).map(key => Listen[key]), async (channel, msg) => {
  try {
    try {
      let msg_ = JSON.parse(msg)
      let file = _.get(msg_, 'file')
      if(file) {
        await runtimeDb.hset('temp', 'lastRunJs', file)
        localData.setHash('temp', 'lastRunJs', file)
      }
    } catch (e) {
    
    }
    onMsg.call({}, channel, msg)
    lastReceivedFromExeTime = new Date()
  } catch (e) {
    log(e)
  }
})
// 关闭已经打开的fast服务, 使用当前服务
// Bound startup only while an authenticated Host session remains available.
await waitForOpenService()
const stopStartupDeadline = startSessionDeadline(hasOpenService, onOpenServiceChange, 45000, () => {
  console.error('Fast Node startup handshake timed out after 45 seconds')
  process.exit(1)
})
await waitForGrpcReady()
f.isLiveJs = isLiveJs
while(true) {
  try {
    await publishToFastAsync(Listen.ToStopJsServer, JSON.stringify(stopId))
    break
  } catch (e) {
    await f.sleep(100)
  }
}
const jsPidRegistration = await registerJsPid(stopId.timestamp)
if(!jsPidRegistration?.ok) process.exit(0)
traceStartupTiming('grpc-ready', 'begin')
try {
  await Promise.all([
    reloadLastRunnedJs(f),
    startJsGrpcServer({configurationRuntime: configController.dispatchAuthenticated}),
  ])
  traceStartupTiming('grpc-ready', 'ok')
} catch(error) {
  traceStartupTiming('grpc-ready', 'failed', error)
  throw error
}
stopStartupDeadline()

// The authenticated diagnostic page is available before protected refresh completes.
// region api
const app = new Koa()
configController.mount(app)
const pairing = createApiPairing({caFence:caPairingFence,transport:getApiPairingTransport,redeem:redeemApiPair,requestLink:requestApiPairLink,getLinkIntent:()=>configController.currentPairingIntent(),linkAvailable:()=>configController.host.capabilities?.apiDeviceInlineLink===true&&configController.host.capabilities?.apiDeviceCodePairing4===true,scanAvailable:()=>configController.host.capabilities?.apiDeviceLinkScan===true,commit:commitApiPair,lease:leaseApiPair,cancel:cancelApiPair})
app.use(async(ctx,next)=>{
  if(!['/pair','/api/pair/start','/api/pair/redeem','/api/pair/request','/api/pair/commit','/api/pair/lease','/api/pair/cancel'].includes(ctx.path))return next()
  ctx.respond=false;await pairing(ctx.req,ctx.res)
})
const connectGuide = createConnectGuide({
  expectedPort: httpPort,
  getPublicState: getApiConnectState,
  isSecureRequest: isApiSecureRequest,
  validateRequest: request => {
    const socket = request.socket, headers = request.headers || {}
    if(normalizeApiIP(socket?.localAddress, true) === '127.0.0.2' || typeof headers.host !== 'string') return false
    let hosts = 0
    for(let i=0;i<(request.rawHeaders?.length||0);i+=2) if(request.rawHeaders[i].toLowerCase()==='host') hosts++
    if(hosts !== 1 || headers.host === '127.0.0.2:' + socket.localPort) return false
    const secure = isApiSecureRequest(request)
    if(socket.encrypted && !secure) return false
    if(!isApiRequestBoundaryAllowed({remoteAddress:socket.remoteAddress,localAddress:socket.localAddress,localPort:socket.localPort,host:headers.host})) return false
    const probe = secure && request.method === 'GET' && request.url === '/connect/probe'
    if(probe && headers.origin !== 'http://' + headers.host) return false
    if(headers.origin && headers.origin !== (probe ? 'http://' : secure ? 'https://' : 'http://') + headers.host) return false
    return !headers['sec-fetch-site'] || (probe ? ['none','same-origin','same-site','cross-site'] : ['none','same-origin']).includes(headers['sec-fetch-site'])
  },
})
app.use(async (ctx, next) => {
  ctx.respond = false
  await connectGuide(ctx.req, ctx.res, () => {ctx.respond = true;return next()})
})
const apiPolicy = feature => {
  try {
    if(!feature) throw new Error('API unavailable')
    // A source edit must not borrow an older discovered network policy while
    // the ordinary watcher/configuration refresh is still pending.
    const current = parseFeatureSource(fs.readFileSync(feature.file, 'utf8'), feature)
    const policyShape = item => [item.apiAllowedIPs, item.config.find(field => field.field === 'allowedIPs')]
    if(current.apiAllowedIPs === null || current.diagnostics.length || JSON.stringify(policyShape(current)) !== JSON.stringify(policyShape(feature))) throw new Error('API policy refresh required')
    return configuredValue(feature.file, 'allowedIPs', feature.apiAllowedIPs)
  } catch {
    throw Object.assign(new Error('API access denied'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED'})
  }
}
const apiFeature = ctx => {
  if(ctx.method !== 'POST') return null
  const matches = featuresInCategory('api').filter(item => '/' + path.basename(item.file, path.extname(item.file)) === ctx.path)
  return matches.length === 1 ? matches[0] : null
}
const apiRequest = ctx => Object.freeze({
  remoteAddress: ctx.req.socket.remoteAddress,
  localAddress: ctx.req.socket.localAddress, localPort: ctx.req.socket.localPort,
  host: ctx.get('host'), origin: ctx.get('origin'), fetchSite: ctx.get('sec-fetch-site'),
  isJson: !!ctx.is('application/json'),
})
const denyApi = ctx => {ctx.status = 403; ctx.set('Cache-Control', 'no-store'); ctx.body = {error: 'API access denied'}}
const apiCapability = Symbol('apiCapability')
const apiChannelError = error => ['API_FORBIDDEN', 'API_TLS_UNAVAILABLE', 'API_UNAUTHORIZED', 'API_RATE_LIMITED', 'API_REQUEST_EXPIRED'].includes(error?.code)
/** Writes the public API error without disclosing device or credential state. */
const rejectApiError = (ctx, error) => {
  ctx.status = apiChannelError(error) ? error.status : 403
  ctx.set('Cache-Control', 'no-store')
  if(ctx.status === 401) {
    ctx.set('WWW-Authenticate', 'Bearer')
    ctx.body = {error: f.tLong({
      en: 'Authorization failed. Paste the latest device authorization code into the auth field in the request headers. In FastGoTo, open API device authorization and check that the device can use this feature.',
      'zh-CN': '授权失败。请把最新的设备授权码粘贴到快捷指令请求头里的 auth 字段，并在 FastGoTo 的「API 设备授权」中确认该设备有权使用此功能。',
      'zh-TW': '授權失敗。請將最新的裝置授權碼貼到捷徑請求標頭中的 auth 欄位，並在 FastGoTo 的「API 裝置授權」中確認此裝置有權使用這項功能。',
      ja: '認証に失敗しました。最新のデバイス認証コードをリクエストヘッダーの auth 欄に貼り付けてください。FastGoTo の「API デバイス認証」で、このデバイスに対象の機能を使う権限があるか確認してください。',
      ko: '인증에 실패했습니다. 최신 기기 인증 코드를 요청 헤더의 auth 필드에 붙여 넣으세요. FastGoTo의 「API 기기 인증」에서 이 기기가 해당 기능을 사용할 권한이 있는지 확인하세요.',
      es: 'Error de autorización. Pega el código de autorización más reciente del dispositivo en el campo auth de las cabeceras de la solicitud. En «Autorización de dispositivos API» de FastGoTo, comprueba que el dispositivo puede usar esta función.',
      de: 'Autorisierung fehlgeschlagen. Füge den neuesten Geräteautorisierungscode in das Feld auth in den Anfrage-Headern ein. Prüfe in FastGoTo unter „API-Geräteautorisierung“, ob das Gerät diese Funktion nutzen darf.',
      fr: 'Échec de l’autorisation. Collez le dernier code d’autorisation de l’appareil dans le champ auth des en-têtes de la requête. Dans FastGoTo, ouvrez « Autorisation des appareils API » et vérifiez que l’appareil peut utiliser cette fonction.',
    })}
    return
  }
  ctx.body = {error: ctx.status === 503 ? 'API temporarily unavailable' : 'API access denied'}
}
// Configuration retains its independent loopback-only boundary and mount order.
// Gate all remaining routes before body parsing and module execution.
app.use(async (ctx, next) => {
  const feature = apiFeature(ctx)
  if(!feature) {
    if(!isApiLoopback(ctx.req.socket.remoteAddress)) return denyApi(ctx)
    return next()
  }
  // The canonical configuration origin is never an alternate API origin.
  if(normalizeApiIP(ctx.req.socket.localAddress, true) === '127.0.0.2') return denyApi(ctx)
  let capability
  try {
    const snapshot = assertFeatureEnabled(feature.file)
    const state = {feature, invocation: undefined, capability: undefined}
    capability = await authorizeApiRequest(ctx.req, {
      api: feature.id,
      assertActive: () => {
        assertFeatureEnabled(feature.file, snapshot)
        if(state.invocation) assertFeatureContinuation(feature.file, state.invocation)
      },
      httpAllowed: () => isApiRequestAllowed(apiRequest(ctx), apiPolicy(featureForFile(feature.file))),
    })
    state.capability = capability
    ctx.state[apiCapability] = state
    await next()
    await capability.refresh()
  } catch(error) {
    if(!apiChannelError(error) && !isAdmissionDenial(error)) throw error
    rejectApiError(ctx, error)
  } finally {
    delete ctx.state[apiCapability]
    capability?.dispose()
  }
})
const parseApiBody = bodyParser({jsonLimit: '1mb', formLimit: '56kb', textLimit: '1mb'})
const parseClipboardUpload = bodyParser({enableTypes: ['json'], jsonLimit: '24mb'})
const clipboardUploadFeatureId = canonicalBase62FeatureId('3Mv0rMvi1Fb2g49MxNpOcE')
app.use((ctx, next) => {
  const feature = ctx.state[apiCapability]?.feature
  // A 16 MiB clipboard attachment needs room for Base64 and the JSON envelope.
  if(ctx.path === '/copy' && feature?.id === clipboardUploadFeatureId && ctx.is('application/json'))
    return parseClipboardUpload(ctx, next)
  return parseApiBody(ctx, next)
})
// Static inventory routing allows newly enabled API features without importing pending modules.
app.use(async (ctx, next) => {
  const state = ctx.state[apiCapability]
  if(!state) return next()
  const {feature, capability} = state
  ctx.body = await withFeatureInvocation(feature.file, async invocation => {
    state.invocation = invocation
    try {
      // Admission/body parsing may await; every phase must still be authorized.
      await capability.refresh()
      const {main, sensitiveResponse} = await loadFeatureModule(feature.file)
      await capability.refresh()
      if(sensitiveResponse === true) ctx.set('Cache-Control', 'no-store')
      const result = await main(ctx.request.body, capability.transport)
      await capability.refresh()
      return result
    } finally {
      // The invocation lease ends when this callback returns. The outer gate
      // continues to verify the captured script configuration snapshot.
      state.invocation = undefined
    }
  })
})
httpHandler = app.callback()
const apiLanListeners = createApiListeners({port: httpPort, handler: serveHttp, createServer: createApiChannelServer,
  tlsAddresses: getApiTLSAddresses,
  itemHttpAddress: () => configController.service.itemMobile.httpAddress(),
  allowedIPs: () => featuresInCategory('api').flatMap(feature => {
    try {return [...(apiIPList(apiPolicy(feature)) || [])].filter(ip => !isApiLoopback(ip))} catch {return []}
  }),
  report: () => console.error('Additional API listener unavailable; no wildcard or fallback listener was opened'),
})
refreshApiListeners = () => apiLanListeners.refresh()
closeApiListeners = () => {apiLanListeners.close();closeApiChannelService();serverConfigKoa.close();serverConfigKoa.closeAllConnections()}
onOpenServiceChange(() => apiLanListeners.refresh())
serverKoa.on('close', closeApiListeners)
process.once('exit', closeApiListeners)
traceStartupTiming('http-endpoint-publish', 'begin')
try {
  setServiceEndpoint('HTTP', httpPort)
  await publishServiceEndpoints()
  traceStartupTiming('http-endpoint-publish', 'ok')
} catch(error) {
  traceStartupTiming('http-endpoint-publish', 'failed', error)
  throw error
}
// Protected configuration holds the Host admission lease; publish startup endpoints before taking it.
configController.markTransportReady()
// endregion

const initialFeatureSession = currentCredentialSession()
try {
  await ensureFeatureConfigurationReady()
  await ensurePackageDataRecovered()
  traceStartupTiming('browser-socket', 'begin')
  try {
    await f.initBrowserSocket()
    traceStartupTiming('browser-socket', 'ok')
  } catch(error) {
    traceStartupTiming('browser-socket', 'failed', error)
    throw error
  }
} catch(error) {
  if(initialFeatureSession === currentCredentialSession()) {
    await invalidateFeatures()
    reportFeatureConfigurationFailure(error, 'refresh')
  }
}
try {
  // registerJsPid 会在主程序确认旧 Node 服务已退出并释放端口后才返回成功。
  traceStartupTiming('socket-import', 'begin')
  try {
    await import('./utils/socket-browser.js')
    traceStartupTiming('socket-import', 'ok')
  } catch(error) {
    traceStartupTiming('socket-import', 'failed', error)
    throw error
  }
  f.editorBridge.subscribe(msg => {
    if(['focus.changed', 'editor.state'].includes(msg.type)) bindIdeCurrentWindowProperties()
  })
  traceStartupTiming('node-init', 'begin')
  try {
    await runNodeInitModules()
    traceStartupTiming('node-init', 'ok')
  } catch(error) {
    traceStartupTiming('node-init', 'failed', error)
    throw error
  }
  startupFeaturesReady = true
  markContentNodeReady()
  traceStartupTiming('f13-warmup', 'begin')
  try {
    warmF13Modules()
    traceStartupTiming('f13-warmup', 'ok')
  } catch(error) {
    traceStartupTiming('f13-warmup', 'failed', error)
    throw error
  }
} catch(e) {
  f.error(e, true)
}


function init() {
  // hotkey 列表 ➞ fast.exe
  traceStartupTiming('hotkey-publish', 'begin')
  try {
    f.sendHotkeyToFast()
    traceStartupTiming('hotkey-publish', 'ok')
  } catch(error) {
    traceStartupTiming('hotkey-publish', 'failed', error)
    throw error
  }
}


init()

// Schedule only after successful service admission. Unobserved time is never charged to an owner.
const maintenanceDatabase = () => runtimeScriptDatabase(featureDatabasePath)
const retention = createScriptRetention({
  database: maintenanceDatabase, roots: configRoots, categories: featureDirectories,
  features: featuresInCategory, isFeature: isFeatureFile,
  ready: () => startupFeaturesReady && hasOpenService() && isFeatureConfigurationReady() &&
    !packageInstaller.held && packageDataRecoveredGeneration === configController.generation && packageUtilities.ready(),
  report: () => reportPersistenceError(new Error('Script retention deferred pending a verified inventory.'), 'script-retention'),
})
let orderlyShutdown = false
subscribeOnExit(() => { orderlyShutdown = true })
process.once('exit', code => retention.close(orderlyShutdown && code === 0))
onOpenServiceChange(() => { if(!orderlyShutdown) retention.invalidate() })

/** Expire ordinary keys independently of the separate missing-owner review. */
function maintainScriptStorage() {
  if(!startupFeaturesReady || !hasOpenService() || packageInstaller.held) return
  try { sweepExpiredScripts(maintenanceDatabase()) }
  catch(error) { reportPersistenceError(error, 'script-expiration') }
  retention.check()
}
setTimeout(maintainScriptStorage, 15000).unref()
setInterval(maintainScriptStorage, 3600000).unref()



// endregion

// region 监听文件变化
/**
 * Watches a file or directory for changes and debounces duplicate events.
 *
 * Files are watched through their parent directory. Directories are watched recursively.
 * Duplicate notifications for an unchanged file target are ignored.
 * Set `watchParent` when the target directory may be deleted.
 *
 * @param {string} watchPath File or directory to watch.
 * @param {(event: {eventType: 'rename'|'change', fileName: string, watchPath: string}) => void|Promise<void>} run Change handler.
 * @param {string} filePath Path used in error logs.
 * @param {boolean} [watchParent=false] Watch the target's parent directory.
 * @returns {{close(): void}|undefined} Watcher handle, or `undefined` if setup fails.
 */
function watch(watchPath, run, filePath, watchParent = false, featureSnapshot) {
  const report = err => log('监听文件变化 ➞ ' + filePath + '\n' + (err?.stack || err))
  let target = f.path.resolve(watchPath)
  let stat
  try {
    stat = fs.statSync(target, {throwIfNoEntry: false})
    // Windows short paths must expand before libuv compares long event paths.
    target = stat ? fs.realpathSync.native(target) : f.path.join(fs.realpathSync.native(f.path.dirname(target)), f.path.basename(target))
  } catch (err) {
    report(err)
    return
  }
  // 已存在的带点目录按目录监听; 不存在的路径保留扩展名推断.
  const isFile = stat ? stat.isFile() : f.path.extname(target) !== ''
  const watchDir = isFile || watchParent ? f.path.dirname(target) : target
  const normalize = p => process.platform === 'win32' ? p.toLowerCase() : p
  const normalizedTarget = normalize(target)
  const targetPrefix = normalizedTarget.endsWith(f.path.sep) ? normalizedTarget : normalizedTarget + f.path.sep
  const pending = new Map()
  const watchedAt = Date.now()
  const mtimes = new Map()
  const readFile = () => {
    try {
      return fs.readFileSync(target)
    } catch(err) {
      if(err.code === 'ENOENT') return null
      throw err
    }
  }
  let fileContent = isFile ? readFile() : null
  let closed = false

  const onChange = (eventType, fileName) => {
    if(closed) return
    if(!fileName) {
      report(new Error('fs.watch 未提供文件名, 无法定位变化文件'))
      return
    }
    const p = f.path.resolve(watchDir, String(fileName).replace(/^\\\\\?\\/, ''))
    if(packageInstallEventBlocked(p)) {
      if(packageInstaller.held) deferredPackageWatchEvents.set(filePath+'\0'+p,()=>onChange(eventType,fileName))
      return
    }
    const normalizedPath = normalize(p)
    if(normalizedPath !== normalizedTarget && (isFile || !normalizedPath.startsWith(targetPrefix))) return
    // 对业务始终返回目标目录内的相对路径; 目标目录自身变化用 "." 表示.
    fileName = f.path.relative(isFile ? watchDir : target, p) || '.'
    if(/(^temp[\/\\]|~$)/i.test(fileName)) return
    const key = JSON.stringify([normalizedPath, eventType])
    let notify = pending.get(key)
    if(!notify) {
      notify = _.debounce(async event => {
        pending.delete(key)
        if(packageInstallEventBlocked(p)) {
          if(packageInstaller.held) deferredPackageWatchEvents.set(filePath+'\0'+p,()=>onChange(event.eventType,path.relative(watchDir,p)))
          return
        }
        try {
          if(isFile) {
            const nextContent = readFile()
            if(nextContent === fileContent || (nextContent && fileContent && nextContent.equals(fileContent))) return
            fileContent = nextContent
          } else if(event.eventType === 'change') {
            const fileStat = fs.statSync(normalizedPath, {throwIfNoEntry: false})
            if(!fileStat?.isFile()) return
            const mtime = fileStat.mtimeMs
            const hadMtime = mtimes.has(normalizedPath)
            const lastMtime = mtimes.get(normalizedPath)
            mtimes.set(normalizedPath, mtime)
            if(mtime === lastMtime || (!hadMtime && mtime <= watchedAt)) return
          }
        if(/\.(?:c?js|mjs)$|\.i18n\.yml$/.test(normalizedPath)) invalidateI18n(p)
        await withFeatureInvocation(filePath, async invocation => {
          // A watch event is a new invocation; never reuse its registration's source closure.
          const currentRun = isFeatureFile(filePath) ? (await loadFeatureModule(filePath)).run : run
          assertFeatureContinuation(filePath, invocation)

          await currentRun(event)
        }, featureSnapshot)
        if(/\.js$|\.i18n\.yml$/.test(normalizedPath)) f.i18nSync?.(p)
        } catch (err) {
          report(err)
        }
      }, 300, {maxWait: 2000})
      pending.set(key, notify)
    }
    if(isFeatureFile(filePath)) { try { assertFeatureEnabled(filePath, featureSnapshot) } catch { return } }
    notify({eventType, fileName, watchPath})
  }

  let watcher
  try {
    watcher = fs.watch(watchDir, {recursive: !isFile}, onChange)
    watcher.on('error', report)
  } catch (err) {
    report(err)
    return
  }
  return {
    close() {
      closed = true
      watcher.close()
      for(const notify of pending.values()) notify.cancel()
      pending.clear()
    }
  }
}


function watchPaths() {
  const sharedWatchDir = path.join(path.resolve(__dirname, 'watch/'))
  const sharedWatchFile = process.env.FASTJS_RUNTIME_ROOT
    ? path.join(moduleProjectRoot, 'utils/project-watch.js')
    : path.join(sharedWatchDir, 'fast-watch.js')
  const watchDirs = [sharedWatchDir, applicationProjectRoot && path.join(applicationProjectRoot, 'watch')].filter(Boolean)
  const watchHandles = new Map()
  const watchReloadTokens = new Map()

  const loadWatch = async filePath => {
    if(!fs.existsSync(filePath)) return []
    let featureSnapshot
    if(isFeatureFile(filePath)) { try { featureSnapshot = assertFeatureEnabled(filePath) } catch { return [] } }
    let definition
    try {
      definition = await withFeatureInvocation(filePath, async invocation => {
        const module = await loadFeatureModule(filePath)
        assertFeatureContinuation(filePath, invocation)

        return module
      }, featureSnapshot)
    } catch(error) { if(isAdmissionDenial(error)) return []; throw error }
    const {watchPath, run, watchParent = false} = definition
    packageWatchTargets.set(filePath,[watchPath && path.resolve(watchPath),applicationProjectRoot && filePath === sharedWatchFile && applicationProjectRoot].filter(Boolean))
    const isSharedFastWatch = filePath === sharedWatchFile
    const handles = []
    if(watchPath && (!isSharedFastWatch || process.env.FASTJS_RUNTIME_EDITABLE === '1')) {
      handles.push(watch(watchPath, run, filePath, watchParent === true, featureSnapshot))
    }
    if(applicationProjectRoot && isSharedFastWatch) {
      handles.push(watch(applicationProjectRoot, run, filePath, watchParent === true, featureSnapshot))
    }
    return handles.filter(Boolean)
  }

  f.hasPackageWatch = filePath => watchHandles.has(filePath)
  f.closePackageWatch = filePath => {
    watchReloadTokens.delete(filePath)
    const handles=watchHandles.get(filePath)
    handles?.forEach(handle=>handle.close())
    watchHandles.delete(filePath)
    return !!handles
  }
  f.reloadWatch = async filePath => {
    f.closePackageWatch(filePath)
    const token = {}
    watchReloadTokens.set(filePath, token)
    const handles = await loadWatch(filePath)
    if(watchReloadTokens.get(filePath) === token) watchHandles.set(filePath, handles)
    else handles.forEach(handle => handle.close())
  }

  setTimeout(async () => {
    traceStartupTiming('watcher-setup', 'begin')
    try {
      if(process.env.FASTJS_RUNTIME_ROOT) await f.reloadWatch(sharedWatchFile)
      for(const watchDir of watchDirs) {
        if(!f.fs.existsSync(watchDir)) continue
        await f.util.readDirAsync(watchDir, {
          fileCallback: async ({filePath}) => {
            if(!isModuleFile(filePath)) return
          if(isFeatureFile(filePath)) { try { assertFeatureEnabled(filePath) } catch { return } }
            await f.reloadWatch(filePath)
          },
        })
      }
      traceStartupTiming('watcher-setup', 'ok')
    } catch(error) {
      traceStartupTiming('watcher-setup', 'failed', error)
      throw error
    }
  }, 1000)
}

// endregion
