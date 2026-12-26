import {bindApiDeviceTlsConsumer} from '../api-channel-service.js'
import {createNativeDeviceProvider} from '../api-device-host-provider.js'
import {createHostIdentityWriter} from './host-identity-writer.js'
import {createUnidentifiedConfiguration} from './unidentified.js'
/**
 * Runtime-owned configuration controller. It runs in the existing admitted Node
 * process; it never opens a listener, launches scripts, initializes protection,
 * or places a credential/session capability in logs or browser responses.
 */
import {EventEmitter} from 'node:events'
import {createBrowserSessionAuthority} from './browser-session-authority.js'
import {normalizeHostLocale} from './locale.js'
import {createHash,randomUUID} from 'node:crypto'
import path from 'node:path'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import {ConfigError, invariant} from './errors.js'
import {BackupCoordinator} from './backup.js'
import {validateChoice,validateBackupMetadata,validateBackupDocument,sameIdentity,secretField} from './backup-policy.js'
import {ConfigService} from './service.js'
import {migrateLegacyHexoSettings, LEGACY_HEXO_ID} from './legacy-hexo-migration.js'
import {createIdentityRepairCoordinator} from './identity-repair.js'
import {discoverConfigInventory,readConfigSource,readConfigFeature,readConfigPackage,configSourceRevision,configModuleFormat,assertPrivateScriptPackageSource,applyConfigFeatureLocale} from './inventory.js'
import {mountConfigWeb, createRuntimeConfigurationProvider} from './integration.js'
import {createItemMobile} from './item-mobile.js'
import {parseConfigYaml} from './yaml.js'
import {validatePathPickerTarget} from './path-picker.js'

export const CONFIG_RUNTIME_PROTOCOL = 1
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const EMPTY_UUID = '00000000-0000-0000-0000-000000000000'
const validId = value => typeof value === 'string' && UUID.test(value) && value !== EMPTY_UUID
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const keys = (value, allowed) => object(value) && Object.keys(value).every(key => allowed.includes(key))
const editorWindow = value => keys(value, ['process','hwnd','title']) && ['idea64','clion64','devenv','code'].includes(value.process) &&
  typeof value.hwnd === 'string' && /^(?:[1-9][0-9]{0,19}|0x[0-9a-f]{1,16})$/i.test(value.hwnd) &&
  BigInt(value.hwnd) > 0n && BigInt(value.hwnd) <= 0xffffffffffffffffn &&
  (value.title === undefined || typeof value.title === 'string' && value.title.length <= 8192 && !value.title.includes('\0'))
const secretType = field => field.type === 'password'
const aliasSelector=value=>typeof value==='string'&&value.length>0&&Buffer.byteLength(value)<=2*1024*1024&&!value.includes('\0')&&!['__proto__','constructor','prototype'].includes(value)
const safeField = value => typeof value === 'string' && value.length > 0 && value.length <= 200 && !['__proto__', 'constructor', 'prototype'].includes(value)
const relativePath = value => typeof value === 'string' && value.length <= 4096 && value.length > 0 && !/[:\\\0]/.test(value) && !path.posix.isAbsolute(value) && !value.split('/').some(part => !part || part === '.' || part === '..')
const revision = value => typeof value === 'string' && /^(?:0|[1-9][0-9]{0,15})$/.test(value) && Number.isSafeInteger(Number(value))
const failStorage = ok => invariant(ok, 'STORAGE_INVALID', 'The host configuration snapshot requires recovery.', 503)
function checkStorage(value, depth = 0, counter = {nodes: 0}) {
  failStorage(depth <= 36 && ++counter.nodes <= 30000)
  if(typeof value === 'number') failStorage(Number.isFinite(value))
  if(typeof value === 'string') failStorage(!value.includes('\0'))
  if(value && typeof value === 'object') for(const [key, item] of Object.entries(value)) {
    failStorage(!['__proto__', 'constructor', 'prototype'].includes(key))
    checkStorage(item, depth + 1, counter)
  }
}
const copy = value => structuredClone(value)
const safeWarnings = values => Array.isArray(values) ? values.filter(value => typeof value === 'string' && value.length <= 300) : []

/** Host snapshot cache only: persistent ownership and atomic effects remain one host transaction. */
export class HostSnapshotRepository {
  constructor({call, host, inventory}) {
    this.call = call
    this.host = host
    this.inventory = inventory
    this.invalidate()
  }
  invalidate() {
    this.snapshot = undefined
    this.unverifiedView = false
    this.data = new Map()
    this.yamlData = new Map()
    this.presence = new Map()
    this.valuePresence = new Map()
    this.presenceEvidence = null
    this.retainedRecords=[]
    this.retainedSecretPresence=[]
  }
  useUnverifiedView() {
    this.invalidate()
    this.unverifiedView = true
    this.cachedGeneration = this.host.generation
  }
  assertCurrent() {
    invariant(this.host.connected && (this.snapshot || this.unverifiedView) && this.cachedGeneration === this.host.generation, 'PRODUCTION_BRIDGE_UNAVAILABLE', 'A current protected host snapshot is unavailable.', 503)
  }
  /** Waits only for the acknowledged save's snapshot read, without retrying its mutation. */
  async waitForCommitRefresh() {
    if(this.commitRefresh && this.commitRefreshGeneration === this.host.generation) await this.commitRefresh
    this.assertCurrent()
  }
  rows() { this.assertCurrent(); return [...this.data.values()].map(copy) }
  read(id) { this.assertCurrent(); const row = this.data.get(id); return row ? copy(row) : undefined }
  yaml(id, field) { this.assertCurrent(); return this.yamlData.get(id)?.get(field) }
  secretExists(id, field) { this.assertCurrent(); return this.presence.get(id)?.has(field) === true }
  secretValuePresent(id, field) { this.assertCurrent(); return this.valuePresence.get(id)?.has(field) === true }
  secretRequests() {
    return [...this.inventory().values()].filter(feature => !feature.conflict).map(feature => ({
      id: feature.id, libraryId: feature.libraryId, relativePath: feature.relativePath,
      fields: feature.fields.filter(secretType).map(field => field.key),
    })).filter(target => target.fields.length)
  }
  async refresh(options = {}) {
    const generation = this.host.generation
    const requests = this.secretRequests()
    const result = await this.call('snapshot', {secretRequests: requests}, options)
    failStorage(keys(result, ['snapshot', 'rows', 'yaml', 'secretPresence','retainedRecords','retainedSecretPresence']) && /^[a-f0-9]{64}$/.test(result.snapshot))
    failStorage(Array.isArray(result.rows) && result.rows.length <= 20000 && Array.isArray(result.yaml) && result.yaml.length <= 20000 * 128 && Array.isArray(result.secretPresence))
    const rows = new Map(), yaml = new Map(), presence = new Map()
    for(const row of result.rows) {
      failStorage(keys(row, ['id', 'libraryId', 'relativePath', 'state', 'values', 'aliases', 'revision', 'updatedAt','choice','backupMetadata']))
      failStorage(validId(row.id) && validId(row.libraryId) && relativePath(row.relativePath) && ['enabled', 'disabled'].includes(row.state) && revision(row.revision) && !rows.has(row.id))
      failStorage(object(row.values) && object(row.aliases) && Number.isSafeInteger(row.updatedAt) && row.updatedAt >= 0)
      failStorage(Buffer.byteLength(JSON.stringify({values: row.values, aliases: row.aliases})) <= 2 * 1024 * 1024)
      checkStorage({values: row.values, aliases: row.aliases})
      failStorage(Object.keys(row.aliases).length <= 512 && Object.entries(row.aliases).every(([key, value]) => (key === '' || aliasSelector(key)) && typeof value === 'string' && value.length <= 8192))
      if(row.choice!==undefined)validateChoice(row.choice)
      if(row.backupMetadata!==undefined)validateBackupMetadata(row.backupMetadata)
      rows.set(row.id, copy(row))
    }
    for(const item of result.yaml) {
      failStorage(keys(item, ['id', 'field', 'text']) && validId(item.id) && rows.has(item.id) && safeField(item.field) && typeof item.text === 'string' && Buffer.byteLength(item.text) <= 128 * 1024)
      if(!yaml.has(item.id)) yaml.set(item.id, new Map())
      failStorage(!yaml.get(item.id).has(item.field))
      yaml.get(item.id).set(item.field, item.text)
    }
    const requested = new Map(requests.map(target => [target.id, new Set(target.fields)]))
    failStorage(result.secretPresence.length <= requested.size)
    for(const item of result.secretPresence) {
      failStorage(keys(item, ['id', 'fields']) && requested.has(item.id) && !presence.has(item.id) && Array.isArray(item.fields) && item.fields.every(field => requested.get(item.id).has(field)) && new Set(item.fields).size === item.fields.length)
      presence.set(item.id, new Set(item.fields))
    }
    const valuePresence = new Map([...presence].map(([id,fields])=>[id,new Set(fields)]))
    const requiredTargets = requests.map(target=>({...target,fields:target.fields.filter(key=>presence.get(target.id)?.has(key)&&this.inventory().get(target.id)?.fields.find(field=>field.key===key)?.required===true)})).filter(target=>target.fields.length)
    const evidenceKey=JSON.stringify([generation,result.snapshot,requiredTargets])
    if(requiredTargets.length) {
      // Reuse only exact same verified aggregate snapshot + generation + registered field targets.
      const status = this.presenceEvidence?.key===evidenceKey ? this.presenceEvidence.status : options.credentialMetadataOnly === true ? null : await this.call('credentialStatus',{expectedSnapshot:result.snapshot,targets:requiredTargets},options)
      if (status) {
        failStorage(keys(status,['entries'])&&Array.isArray(status.entries)&&status.entries.length===requiredTargets.length)
        const seen = new Set()
        for(const entry of status.entries) {
          const target=requiredTargets.find(target=>target.id===entry?.id)
          failStorage(keys(entry,['id','fields'])&&target&&!seen.has(entry.id)&&object(entry.fields)&&Object.keys(entry.fields).length===target.fields.length&&target.fields.every(key=>typeof entry.fields[key]==='boolean'))
          seen.add(entry.id)
          for(const key of target.fields)if(!entry.fields[key])valuePresence.get(entry.id).delete(key)
        }
        this.presenceEvidence={key:evidenceKey,status:copy(status)}
      } else for(const target of requiredTargets)for(const key of target.fields)valuePresence.get(target.id).delete(key)
    } else this.presenceEvidence=null
    invariant(this.host.connected && generation === this.host.generation, 'HOST_SESSION_EXPIRED', 'The host session changed. Reopen configuration.', 401)
    this.retainedRecords=validateBackupDocument({format:1,records:result.retainedRecords||[]}).records
    const retainedPresence=result.retainedSecretPresence||[]
    failStorage(Array.isArray(retainedPresence)&&retainedPresence.length<=20000)
    const seenRetained=new Set()
    for(const item of retainedPresence){
      const row=rows.get(item?.id),record=this.retainedRecords.find(record=>sameIdentity(record,item)),types=sameIdentity(row,item)?row.backupMetadata?.types:record?.configuration.types,binding=JSON.stringify([item.id,item.libraryId,item.relativePath])
      failStorage(keys(item,['id','libraryId','relativePath','fields'])&&types&&!seenRetained.has(binding)&&Array.isArray(item.fields)&&item.fields.length<=128&&new Set(item.fields).size===item.fields.length&&item.fields.every(field=>safeField(field)&&secretField(types[field])))
      seenRetained.add(binding)
    }
    this.retainedSecretPresence=copy(retainedPresence)
    this.data = rows; this.yamlData = yaml; this.presence = presence; this.valuePresence = valuePresence
    this.snapshot = result.snapshot; this.unverifiedView = false; this.cachedGeneration = generation
    return result.snapshot
  }
  async commit(plans, context = {}) {
    const exactRestoreRetry=context.restoreRetry===true&&typeof context.restorePreviewId==='string'&&/^[a-f0-9]{64}$/.test(context.restoreExpectedSnapshot)
    if(!exactRestoreRetry)this.assertCurrent()
    const expectedSnapshot=exactRestoreRetry?context.restoreExpectedSnapshot:this.snapshot
    invariant((exactRestoreRetry||!this.unverifiedView&&this.snapshot) && this.host.productionReady === true && this.host.capabilities.save === true, 'PRODUCTION_BRIDGE_UNAVAILABLE', 'The current host does not support protected atomic configuration saves.', 503)
    context.assertAuthorized?.()
    const authorizationExpiresAt = context.authorizationExpiresAt
    invariant(authorizationExpiresAt === undefined || Number.isSafeInteger(authorizationExpiresAt) && authorizationExpiresAt > Date.now(), 'HOST_SESSION_EXPIRED', 'The browser session expired. Reopen configuration before saving.', 401)
    const expectedGeneration = this.host.generation
    invariant(Array.isArray(plans) && (plans.length > 0 || Array.isArray(context.retainedRecords)) && plans.length <= 20000, 'INVALID_BATCH', 'Invalid configuration batch.')
    const submitted = plans.map(plan => ({
      id: plan.id, libraryId: plan.libraryId, relativePath: plan.relativePath,
      expectedRevision: plan.expectedRevision, row: copy(plan.row), yamlChanges: copy(plan.yamlChanges || []),
      ...(plan.retiredSecretResets?.length?{retiredSecretResets:copy(plan.retiredSecretResets)}:{}),
      ...(plan.choice?{choice:validateChoice(plan.choice)}:{}),...(plan.backupMetadata?{backupMetadata:validateBackupMetadata(plan.backupMetadata)}:{}),
      ...(plan.expectedInstallReceipt ? {expectedInstallReceipt: copy(plan.expectedInstallReceipt)} : {}),
      ...(plan.expectedSourceSha256 ? {expectedSourceSha256: plan.expectedSourceSha256} : {}),
      secretChanges: (plan.secrets || []).map(change => ({key: change.key, description: this.inventory().get(plan.id)?.fields.find(field => field.key === change.key)?.label || change.key, value: change.op === 'reset' ? null : change.value,
        ...(context.nativeCredentialReplace === true ? {replaceOnly: true} : {})})),
    }))
    let result
    try { result = await this.call(context.restorePreviewId?'commitRestore':'commit', {expectedSnapshot, plans: submitted, ...(context.retainedRecords?{retainedRecords:validateBackupDocument({format:1,records:context.retainedRecords}).records}:{}),...(context.retainedSecretSelections?.length?{retainedSecretSelections:copy(context.retainedSecretSelections)}:{}),...(context.restorePreviewId?{previewId:context.restorePreviewId,secretSelections:context.secretSelections||[]}:{}), ...(authorizationExpiresAt === undefined ? {} : {authorizationExpiresAt})}) }
    catch(error) {
      this.invalidate()
      // An explicit host rejection is known not to have committed. A broken
      // transport or epoch change can lose an already committed reply.
      if(error.hostRejected === true) throw error
      throw new ConfigError('COMMIT_OUTCOME_UNKNOWN', 'The save result is unknown. Reload before making another change; do not retry this save automatically.', 503)
    }
    return this.acceptCommitReceipt(result,plans,expectedGeneration,context.nativeCredentialReplace === true)
  }
  async acceptCommitReceipt(result,plans,expectedGeneration=this.host.generation,nativeCredentialReplace=false){
    if(!keys(result, ['snapshot', 'revisions','contentChanged']) || result.contentChanged!==undefined&&typeof result.contentChanged!=='boolean' || !/^[a-f0-9]{64}$/.test(result.snapshot) || !Array.isArray(result.revisions) || result.revisions.length !== plans.length ||
      result.revisions.some((item, index) => !keys(item, ['id', 'revision']) || item.id !== plans[index].id || !revision(item.revision) || Number(item.revision) !== Number(plans[index].expectedRevision) + 1)) {
      this.invalidate()
      throw new ConfigError('COMMIT_OUTCOME_UNKNOWN', 'The save result is unknown. Reload before making another change; do not retry this save automatically.', 503)
    }
    this.invalidate()
    // Failure after an acknowledged commit must not be presented as a rollback.
    if(this.host.connected && this.host.generation === expectedGeneration) {
      const pending = this.refresh(nativeCredentialReplace ? {credentialMetadataOnly: true} : {})
      this.commitRefresh = pending
      this.commitRefreshGeneration = expectedGeneration
      try { await pending } catch { if(this.host.generation === expectedGeneration) this.invalidate() }
      finally { if(this.commitRefresh === pending) this.commitRefresh = undefined }
      if (nativeCredentialReplace && this.snapshot === result.snapshot) for(const plan of plans) for(const change of plan.secrets || []) {
        if(change.op !== 'set' || !this.presence.get(plan.id)?.has(change.key)) continue
        if(!this.valuePresence.has(plan.id))this.valuePresence.set(plan.id,new Set())
        if(typeof change.value === 'string' && change.value.trim())this.valuePresence.get(plan.id).add(change.key)
      }
    }
    this.lastCommitContentChanged=result.contentChanged!==false
    return result.revisions
  }
  close() { this.invalidate() }
}

/**
 * request is the existing authenticated exe.emit closure, never HTTP input.
 * dispatchAuthenticated is registered ONLY behind requireOpenService in Js RPC.
 */
export function createRuntimeConfigController({roots, request, isConnected, subscribeGeneration, itemMobile,
  httpPort, staticRoot, scheduleValidator, onContentItemAction, refreshRuntime, invalidateRuntime, ensureRuntimeReady, openScriptPackage, openScriptFile,
  startupTiming, apiDeviceCatalog, apiDeviceGuide, caPairingFence, installApiTlsConsumer, onApiTlsChange, packageInstaller, packageData, recoverPackageData, createPolicyHooks, identityRepair = false, identityWriter, deferInitialDiscovery = false, isRuntimeReady, currentEditorFile, reconcileStorageIdentity, mode = 'production'} = {}) {
  invariant(typeof request === 'function' && typeof isConnected === 'function' && typeof subscribeGeneration === 'function', 'HOST_BRIDGE_UNAVAILABLE', 'The admitted Node transport is required.', 503)
  invariant(Number.isInteger(httpPort) && httpPort > 0 && httpPort <= 65535, 'HOST_BRIDGE_UNAVAILABLE', 'The existing HTTP endpoint is required.', 503)
  const origin = `http://127.0.0.2:${httpPort}`
  const legacyOrigins = [`http://127.0.0.1:${httpPort}`, `http://localhost:${httpPort}`]
  const host = new EventEmitter()
  Object.assign(host, {mode, generation: randomUUID(), connected: isConnected(), productionReady: false,
    capabilities: {save: false, production: false}, theme: () => theme, locale: () => locale,
    editorCapability: () => ({available: editorAvailable, label: 'External editor', ...(!editorAvailable ? {reason: 'The authenticated host editor bridge is unavailable.'} : {})})})
  let deviceProvider, apiTlsBinding, publicPairingIntent, pairingIntentRevision = 0
  let disposed = false, theme = 'light', locale = 'en', localeNotificationRevision = 0, editorAvailable = false, mount, inspectionGeneration
  let initialRefreshStarted = false
  let infrastructureReady = !deferInitialDiscovery
  let hexoMigrationWarning, identityPendingDiagnostic
  let bindingsTimingCount = 0, refreshTimingCount = 0
  let refreshActive, refreshAttempt, bindingsReady = false, hooks = {}, discoveryIssues = [], discoveredFeatures = [], discoveredDrafts = [], discoveredSourceEntries = [], inventorySeeded = false
  const sourceVersions = new Map()
  const boundedRefreshReads = new Set(['apiDeviceRead', 'itemInventoryState', 'itemMobileState', 'itemMobileProbe',
    'browserSessionEnroll', 'browserSessionContinue', 'browserSessionValidate', 'browserSessionRevoke', 'inspect', 'snapshot', 'credentialStatus', 'getObservations', 'theme'])
  const editors = new Map()
  const credentialEdits = new Map()
  const repository = new HostSnapshotRepository({call, host, inventory: () => service.inventory})
  host.assertMutationAllowed=()=>invariant(!packageInstaller?.held,'PACKAGE_INSTALL_BUSY','Installation is in progress. Retry this change after it completes.',409)
  const service = new ConfigService({repository, host, scheduleValidator})
  /** Require a fully verified snapshot before issuing an inventory ticket or using its lease. */
  function assertInventoryReady(generation, snapshot = repository.snapshot) {
    assertLive(generation)
    assertBindingsReady()
    invariant(host.productionReady && snapshot && repository.snapshot === snapshot && !repository.unverifiedView &&
      !service.backup.hasRestoreBarrier(), 'UNAVAILABLE', 'Item management is unavailable.', 503)
  }
  /** Run a single inventory request on the existing admitted channel with a separate window proof. */
  service.itemInventory = async (change, request, proof) => {
    const generation = host.generation, snapshot = repository.snapshot
    assertInventoryReady(generation, snapshot)
    const result = await call(change ? 'itemInventoryChange' : 'itemInventoryState', {
      origin: proof.origin, browserToken: proof.token, csrfToken: proof.csrfToken,
      authorizationExpiresAt: proof.expiresAt, request,
    }, {deadline: Math.min(proof.expiresAt, Date.now() + 10000)})
    assertInventoryReady(generation, snapshot)
    return result
  }
  if(itemMobile) service.itemMobile = createItemMobile({...itemMobile, port:httpPort,
    /** LAN actions never use a browser session, API grant, editor binding or script execution capability. */
    async invoke(operation, payload) {
      const generation = host.generation, snapshot = repository.snapshot
      assertInventoryReady(generation, snapshot)
      const result = await call(operation, payload, {deadline:Date.now() + 10000})
      assertInventoryReady(generation, snapshot)
      return result
    },
  })
  // Only the internal storage resolver can select identity-only reconciliation.
  const storageAssignmentContext=Symbol('storageIdentityAssignment')
  service.unidentified=createUnidentifiedConfiguration({service,roots,host,refresh:()=>refresh({inventoryPrepared:true}),assignIdentity:async ({feature,expected,offset,inserted,id,token,context})=>{
    host.assertMutationAllowed();context.assertAuthorized?.();assertLive()
    invariant(host.capabilities.sourceIdentityAssignment===true,'IDENTITY_REPAIR_WRITER_UNAVAILABLE','This Host cannot assign a missing script identity.',503)
    if(context[storageAssignmentContext]!==true)await invalidateRuntime?.([feature.file])
    const result=await call('assignMissingScriptIdentity',{target:{libraryId:feature.libraryId,relativePath:feature.relativePath,sourceSha256:expected.sha256,sourceBase64:expected.bytes.toString('base64'),sourceFileId:expected.object.split(':')[1]},edit:{offset,text:inserted.toString('utf8'),newId:id,newToken:token},authorizationExpiresAt:Math.min(context.authorizationExpiresAt||Date.now()+10000,Date.now()+10000)})
    const after=Buffer.concat([expected.bytes.subarray(0,offset),inserted,expected.bytes.subarray(offset)])
    invariant(result?.committed===true&&result.id===id&&result.libraryId===feature.libraryId&&result.relativePath===feature.relativePath&&result.sourceSha256===createHash('sha256').update(after).digest('hex'),'IDENTITY_WRITE_OUTCOME_UNKNOWN','The source identity write was not confirmed.',409)
    invariant(typeof result.sourceFileId==='string'&&/^[1-9][0-9]{0,19}$/.test(result.sourceFileId),'IDENTITY_WRITE_OUTCOME_UNKNOWN','The written source object was not confirmed.',409)
    context.assertAuthorized?.()
    return {sourceFileId:result.sourceFileId}
  }})
  const identityRepairCoordinator=identityRepair===true?createIdentityRepairCoordinator({roots,onRetry:()=>refreshRuntime?.(),guardedWriter:identityWriter??createHostIdentityWriter({host,call})}):undefined
  let repairReport={repaired:[],pending:0,issues:[]}
  async function prepareInventory(){invariant(!packageInstaller?.held || packageInstaller.policyRefreshActive,'PACKAGE_INSTALL_BUSY','Installation freezes identity discovery.',409);repairReport=await identityRepairCoordinator?.prepare()||{repaired:[],pending:0,issues:[]};return repairReport}

  service.backup=new BackupCoordinator({service,repository,host,call,refresh:()=>repository.refresh()})
  host.invalidateBackupRestore=()=>invalidateRuntime?.()
  host.notifyBackupRestored=async()=>{await invalidateRuntime?.();await refreshRuntime?.()}

  function getApiDeviceProvider() {
    assertLive()
    invariant(host.productionReady && host.capabilities.apiDevices === true && typeof apiDeviceCatalog === 'function', 'PRODUCTION_BRIDGE_UNAVAILABLE', 'Device authorization requires an updated, admitted Host.', 503)
    if(!deviceProvider) {
      const generation = host.generation
      deviceProvider = createNativeDeviceProvider({
        call,
        assertOwner() {assertLive(generation);invariant(host.productionReady && host.capabilities.apiDevices === true, 'PRODUCTION_BRIDGE_UNAVAILABLE', 'Device authorization is unavailable.', 503)},
        catalog: () => apiDeviceCatalog(),
        supportsPause: () => host.capabilities.apiDevicePause === true,
        supportsEffectOwner: () => host.capabilities.apiDeviceEffectOwner === true,
        supportsZeroScope: () => host.capabilities.apiDeviceZeroScope === true,supportsInlineName:()=>host.capabilities.apiDeviceInlineName===true,
        supportsInlineRevoke: () => host.capabilities.apiDeviceInlineRevoke === true,
        supportsLinkReconcile: () => host.capabilities.apiDeviceLinkReconcile === true,
        supportsTokens: () => host.capabilities.apiDeviceTokens === true,
        supportsLinkScan: () => host.capabilities.apiDeviceLinkScan === true,
        supportsZeroRegistration: () => host.capabilities.apiDeviceZeroRegistration === true,
        guide: async () => typeof apiDeviceGuide === 'function' ? await apiDeviceGuide() : {},
        async tlsStatus() {
          assertLive(generation)
          if (host.capabilities.apiTlsAutomatic !== true) return {state:'unavailable'}
          const status = await call('apiTlsStatus', {})
          assertLive(generation)
          return status
        },
      })
    }
    return deviceProvider
  }
  // Only sanitized list/change operations are exposed to authenticated configuration UI.
  // The grant verifier remains in the trusted controller closure.
  const deviceEffect = (effect, mutation) => caPairingFence ? caPairingFence.run(effect, mutation) : effect()
  service.apiDevices = Object.freeze({
    list: () => getApiDeviceProvider().list(),
    /** Manage the authenticated window's public intent without creating a device grant. */
    async link(request, context) {
      invariant(typeof context?.assertAuthorized === 'function', 'HOST_SESSION_EXPIRED', 'An authenticated configuration session is required.', 401)
      context.assertAuthorized();host.assertMutationAllowed()
      invariant(host.capabilities.apiDeviceInlineLink===true&&host.capabilities.apiDeviceCodePairing4===true,'PRODUCTION_BRIDGE_UNAVAILABLE','Inline public link pairing requires an updated Host.',503)
      const revision = ++pairingIntentRevision
      if(request.action==='open' || request.action==='cancel' && publicPairingIntent?.id===request.id) publicPairingIntent=undefined
      const result = await deviceEffect(() => getApiDeviceProvider().link(request, context), request.action!=='lease')
      context.assertAuthorized()
      if(revision===pairingIntentRevision) {
        if(result?.status==='closed'||result?.status==='scanned') {
          if(publicPairingIntent?.id===request.id) publicPairingIntent=undefined
        } else if(/^[a-f0-9]{32}$/.test(result?.id??'') && (request.action==='open'||result.id===request.id) &&
          ['pending','waiting','approving','reserved'].includes(result.status) && Number.isSafeInteger(result.expiresAt) &&
          result.expiresAt>Date.now() && result.expiresAt<=Date.now()+300000) {
          publicPairingIntent=Object.freeze({id:result.id,expiresAt:result.expiresAt})
        }
      }
      return result
    },
    /** Copy only a public CA file for an authenticated native device window. */
    async copyCertificate(request, context) {
      invariant(typeof context?.assertAuthorized === 'function', 'HOST_SESSION_EXPIRED', 'An authenticated configuration session is required.', 401)
      context.assertAuthorized();host.assertMutationAllowed()
      invariant(host.capabilities.apiDeviceCertificateFileCopy===true,'PRODUCTION_BRIDGE_UNAVAILABLE','Public certificate copying requires an updated Host.',503)
      const result = await getApiDeviceProvider().copyCertificate(request, context)
      context.assertAuthorized();return result
    },
    async setupTls(context) {
      invariant(false, 'NATIVE_ACTION_REQUIRED', 'Open device connections from the main application.', 403)
    },
    async change(action, request, context) {
      invariant(typeof context?.assertAuthorized === 'function', 'HOST_SESSION_EXPIRED', 'An authenticated configuration session is required.', 401)
      context.assertAuthorized();host.assertMutationAllowed()
      if(action==='pair')invariant(host.capabilities.apiDevicePair===true&&host.capabilities.apiDeviceCodePairing4===true,'PRODUCTION_BRIDGE_UNAVAILABLE','Device pairing requires an updated Host.',503)
      if(action==='scopes')invariant(host.capabilities.apiDeviceScopeEdit===true,'PRODUCTION_BRIDGE_UNAVAILABLE','Editing device APIs requires an updated Host.',503)
      if(action==='pause'||action==='resume')invariant(host.capabilities.apiDevicePause===true,'PRODUCTION_BRIDGE_UNAVAILABLE','Pausing device access requires an updated Host.',503)
      if(action==='pair'&&request.flow==='link')invariant(host.capabilities.apiDeviceLink===true,'PRODUCTION_BRIDGE_UNAVAILABLE','Public link pairing requires an updated Host.',503)
      const result = await deviceEffect(() => getApiDeviceProvider().change(action, request, context), true)
      context.assertAuthorized();return result
    },
  })

  if(typeof installApiTlsConsumer === 'function') apiTlsBinding = bindApiDeviceTlsConsumer(installApiTlsConsumer, getApiDeviceProvider, onApiTlsChange)

  function assertLive(expected = host.generation) {
    invariant(!disposed && host.connected && isConnected() && host.generation === expected, 'HOST_SESSION_EXPIRED', 'The host session changed. Reopen configuration.', 401)
  }
  const installationReads=new Set([...boundedRefreshReads,'packageDataRecovery','readPackageDataRecovery','verifyPackageDataRecovery','readExecutionSecrets','getInstallReceipt','backupStatus','openConfigurationPage','notifyConfigurationRequired','notifyCommitted','pickPath','openEditor','openBackupPreview','closeBackupPreview'])
  async function call(operation,payload={},options={}) {
    if(packageInstaller && !installationReads.has(operation)) return packageInstaller.withPolicyMutation(operation,()=>callHost(operation,payload,options))
    return callHost(operation,payload,options)
  }
  async function callHost(operation, payload = {}, options = {}) {
    assertLive()
    const generation = host.generation
    const envelope = {protocol: CONFIG_RUNTIME_PROTOCOL, generation, operation, ...payload}
    if(Buffer.byteLength(JSON.stringify(envelope)) > 8 * 1024 * 1024 - 1024) {
      const error = new ConfigError('STORAGE_LIMIT', 'The configuration operation exceeds the host transport limit.', 422)
      error.hostRejected = true
      throw error
    }
    // A refresh shares its existing 45-second read budget. Mutations retain their
    // own transport lifetime and receipt/unknown-outcome handling.
    const deadline = boundedRefreshReads.has(operation) && Number.isFinite(options.deadline) ? options.deadline : undefined
    if(deadline !== undefined && Date.now() >= deadline) throw new ConfigError('CONFIGURATION_NOT_READY', 'Configuration refresh has not completed.', 503)
    let reply
    try { reply = await request(envelope, deadline === undefined ? undefined : {deadline}) }
    catch(error) { assertLive(generation); throw error }
    assertLive(generation)
    invariant(reply?.protocol === CONFIG_RUNTIME_PROTOCOL && reply.generation === generation, 'HOST_SESSION_EXPIRED', 'The host session changed. Reopen configuration.', 401)
    if(reply.ok !== true) {
      const codes = new Set(['IDENTITY_SOURCE_READ_ONLY','IDENTITY_WRITE_OUTCOME_UNKNOWN','IDENTITY_REPAIR_REQUEST_INVALID','IDENTITY_REPAIR_EDIT_INVALID','REVISION_CONFLICT', 'TRUST_CONFLICT', 'IDENTITY_CONFLICT', 'HOST_SESSION_EXPIRED', 'PRODUCTION_BRIDGE_UNAVAILABLE', 'STORAGE_INVALID', 'PROTECTED_CONFIG_INVALID', 'EDITOR_UNAVAILABLE', 'INSTALL_REVIEW_CHANGED', 'INSTALL_RECEIPT_CHANGED', 'COMMIT_OUTCOME_UNKNOWN','BACKUP_DIRECTORY_DRAFT_EXPIRED','BACKUP_DIRECTORY_UNAVAILABLE','BACKUP_STATUS_READ_FAILED','BACKUP_DIRECTORY_INVALID','BACKUP_SETTINGS_EXPIRED','BACKUP_SETTINGS_CHANGED','BACKUP_INVALID','BACKUP_UNAVAILABLE','BACKUP_SETUP_REQUIRED','BACKUP_UNLOCK_REQUIRED','BACKUP_WRITE_FAILED','BACKUP_PREVIEW_EXPIRED','BACKUP_RESTORE_RETRYABLE','BACKUP_RESTORE_PENDING','TRUST_MODES_UNAVAILABLE','TRUST_STATE_INVALID','TRUST_INTENT_INVALID','TRUST_REVIEW_CHANGED','TRUST_REVIEW_EXPIRED','TRUST_OUTCOME_UNKNOWN','TRUST_RECOVERY_REQUIRED','TRUST_ADMISSION_INVALID','TRUST_ADMISSION_EXPIRED','TRUST_CLOCK_ROLLBACK','TRUST_FORMAT_UNSUPPORTED','IDENTITY_SCAN_INCOMPLETE','TRUST_ROOT_CHANGED','TRUST_INVENTORY_CHANGED','TRUST_SOURCE_CHANGED','TRUST_OLD_LOCATION_PRESENT','TRUST_IDENTITY_CHANGED','TRUST_IDENTITY_METADATA_CONFLICT','IDENTITY_REPAIR_OUTCOME_UNKNOWN','IDENTITY_REPAIR_BARRIER_PENDING','IDENTITY_REPAIR_SOURCE_CHANGED','IDENTITY_REPAIR_REJECTED','IDENTITY_REPAIR_FORMAT_UNSUPPORTED','IDENTITY_REPAIR_WRITER_UNAVAILABLE'])
      codes.add('IDENTITY_REPAIR_INVENTORY_CHANGED')
      const contentCodes = new Set(['CONTENT_CATALOG_CHANGED', 'CONTENT_REGISTRATION_NOT_READY', 'CONTENT_REGISTRATION_CANCELLED', 'CONTENT_REGISTRATION_TIMEOUT', 'CONTENT_REGISTRATION_UNAVAILABLE', 'CONTENT_CORE_FAILED', 'CONTENT_REGISTRATION_INVALID', 'CONTENT_REGISTRATION_IO_FAILED', 'CONTENT_REGISTRATION_FAILED'])
      const code = ['GENERATION_CHANGED', 'SESSION_UNAVAILABLE'].includes(reply.error?.code) ? 'HOST_SESSION_EXPIRED' :
        codes.has(reply.error?.code) || operation === 'registerContentItems' && contentCodes.has(reply.error?.code) ? reply.error.code : 'PRODUCTION_BRIDGE_UNAVAILABLE'
      if(code==='PROTECTED_CONFIG_INVALID') {
        bindingsReady=false;repository.invalidate();sourceVersions.clear()
        await invalidateRuntime?.()
      }
      const error = new ConfigError(code, code === 'REVISION_CONFLICT' ? 'Configuration changed. Reload before saving.' : 'The protected host operation was rejected.', code === 'HOST_SESSION_EXPIRED' ? 401 : (code.endsWith('CONFLICT')||code.startsWith('INSTALL_')) ? 409 : 503)
      if(operation === 'registerContentItems' && ['content-admission', 'content-build', 'content-publish', 'content-ack'].includes(reply.error?.phase)) error.phase = reply.error.phase
      error.hostRejected = code !== 'COMMIT_OUTCOME_UNKNOWN'
      throw error
    }
    return reply.result
  }
  async function inspect(options = {}) {
    const localeRevision = localeNotificationRevision
    const includeCredentials = [...service.inventory.values()].some(feature => feature.fields.some(secretType))
    const result = await call('inspect', includeCredentials ? {includeCredentials: true} : {}, options)
    invariant(result?.atomicCommitSupported === true && result.exactRetrySupported === true && result.storageContract === 'config-json-v1', 'PRODUCTION_BRIDGE_UNAVAILABLE', 'The existing protection contract is unavailable.', 503)
    // Readiness follows a real authenticated read-only Core inspection, never
    // a browser field, environment flag, or a claim that Windows QA has run.
    host.productionReady = result.capabilities?.commit === true
    host.capabilities = {apiDeviceTokens: result.capabilities?.apiDeviceTokens === true,apiDeviceLinkScan: result.capabilities?.apiDeviceLinkScan === true,apiDeviceLinkReconcile: result.capabilities?.apiDeviceLinkReconcile === true,apiDeviceCertificateFileCopy: result.capabilities?.apiDeviceCertificateFileCopy === true, apiDevicePause: result.capabilities?.apiDevicePause === true, apiDeviceScopeEdit: result.capabilities?.apiDeviceScopeEdit === true, apiDeviceSingleSave: result.capabilities?.apiDeviceSingleSave === true,apiDeviceInlineName:result.capabilities?.apiDeviceInlineName===true, apiDeviceInlineRevoke: result.capabilities?.apiDeviceInlineRevoke === true, apiDeviceSingleState: result.capabilities?.apiDeviceSingleState === true, apiDeviceEffectOwner: result.capabilities?.apiDeviceEffectOwner === true, apiDeviceZeroScope: result.capabilities?.apiDeviceZeroScope === true, apiDeviceZeroRegistration: result.capabilities?.apiDeviceZeroScope === true && result.capabilities?.apiDeviceZeroRegistration === true, apiTlsAutomatic: result.capabilities?.apiTlsAutomatic === true, apiDevicePair: result.capabilities?.apiDevicePair === true, apiDeviceLink: result.capabilities?.apiDeviceLink === true, apiDeviceInlineLink: result.capabilities?.apiDeviceInlineLink === true, apiDeviceCodePairing4:result.capabilities?.apiDeviceCodePairing4===true, apiTlsSetup: result.capabilities?.apiTlsSetup === true, apiDevices: result.capabilities?.apiDevices === true, save: host.productionReady, production: host.productionReady, contentEncryptionV1:result.capabilities?.contentEncryptionV1===true, pickPath:result.capabilities?.pickPath===true,backup:result.capabilities?.backup===true,backupUnified:result.capabilities?.backupUnified===true,backupPasswordManagement:result.capabilities?.backupPasswordManagement===true,backupDirectoryDraft:result.capabilities?.backupDirectoryDraft===true, scriptPackage:result.capabilities?.scriptPackage===true && typeof openScriptPackage==='function', identityReconciliation:result.capabilities?.identityReconciliation===true, sourceIdentityRepair:result.capabilities?.sourceIdentityRepair===true, sourceIdentityRepairOwners:result.capabilities?.sourceIdentityRepairOwners===true, sourceIdentityAssignment:result.capabilities?.sourceIdentityAssignment===true, secretWrite: host.productionReady && result.capabilities?.secretWrite === true}
    editorAvailable = result.capabilities?.editor === true
    if(['light', 'dark'].includes(result.theme)) { theme = result.theme; host.emit('theme', theme) }
    if(localeRevision === localeNotificationRevision) setLocale(result.locale)
    inspectionGeneration = host.generation
    if(apiTlsBinding) {
      if(host.productionReady && host.capabilities.apiDevices === true) queueMicrotask(() => {Promise.resolve().then(() => apiTlsBinding.refresh()).catch(() => {})})
      else apiTlsBinding.revoke()
    }
    return result.identityRecoveryPending === true
  }
  function setLocale(value) {
    const next = normalizeHostLocale(value)
    if(next === locale) return
    locale = next
    for(const feature of discoveredFeatures) {
      const current=service.inventory.get(feature.id)
      if(current?.file===feature.file&&current.sourceRevision===feature.sourceRevision)applyConfigFeatureLocale(feature,next,current)
      applyConfigFeatureLocale(feature,next)
    }
    for(const feature of discoveredDrafts)applyConfigFeatureLocale(feature,next)
    host.emit('locale', locale)
  }
  function discover() {
    sourceVersions.clear()
    const result = discoverConfigInventory({roots, locale,onSource:(file,version)=>sourceVersions.set(file,version)})
    discoveredFeatures=result.features
    discoveredDrafts=result.drafts
    discoveredSourceEntries=result.entries
    service.setInventory(result.features)
    service.unidentified.setInventory(result.drafts)
    discoveryIssues = [...result.issues,...repairReport.issues]
    service.inventoryObservation={confirmed:true,issues:result.issues,libraries:result.libraries}
    return result
  }
  /** Reuses verified settings only for a known physical source with unchanged identity/schema. */
  function refreshSource(file,descriptor) {
    assertLive()
    if(!bindingsReady||refreshActive||!repository.snapshot||service.unidentified.mutationActive||service.backup.hasRestoreBarrier())return
    repository.assertCurrent()
    const previous=[...discoveredFeatures,...discoveredDrafts].find(feature=>feature.file===file)
    if(!previous||previous.conflict||previous.id!==descriptor.id||previous.libraryId!==descriptor.rootKey||previous.relativePath!==descriptor.relativePath)return
    if(previous.id&&discoveredFeatures.filter(feature=>feature.id===previous.id).length!==1)return
    const root=roots.find(configured=>fsSync.realpathSync(path.resolve(configured.path))===previous.root)
    if(!root)return
    let pkg
    try {pkg=readConfigPackage(previous.root)} catch {return}
    if(pkg.fastgoto?.libraryId!==previous.libraryId||configModuleFormat(file,previous.root,pkg)!==previous.moduleFormat)return
    const stat=fsSync.lstatSync(file,{bigint:true}),version=sourceVersions.get(file)
    if(!stat.isFile()||stat.nlink!==1n||!version||previous.id===null&&version.object!==`${stat.dev}:${stat.ino}`)return
    const revision=configSourceRevision(stat)
    if(revision===version.revision)return version.invalid?{invalid:true}:{unchanged:true}
    const read=readConfigFeature({file,root:previous.root,libraryId:previous.libraryId,runtime:root.runtime,roots,locale,moduleFormat:previous.moduleFormat})
    if(read.sourceRead.object!==`${stat.dev}:${stat.ino}`)throw new ConfigError('SOURCE_CHANGED','The source object changed during its local refresh.',409)
    if(read.metadata.id!==previous.id||read.metadata.sourceId!==descriptor.sourceId)return
    if(read.metadata.diagnostics.length) {
      sourceVersions.set(file,{revision:read.sourceRead.revision,object:read.sourceRead.object,invalid:true})
      return {invalid:true}
    }
    const shape=feature=>JSON.stringify([feature.id,feature.libraryId,feature.relativePath,feature.moduleFormat,feature.sourceCron,feature.cronField,
      feature.fields.map(({label,description,...field})=>field)])
    if(read.feature.conflict||shape(previous)!==shape(read.feature))return
    if(previous.id) {
      service.inventory.set(previous.id,read.feature)
      discoveredFeatures=discoveredFeatures.map(feature=>feature.file===file?read.feature:feature)
    } else {
      discoveredDrafts=discoveredDrafts.map(feature=>feature.file===file?read.feature:feature)
      service.unidentified.setInventory(discoveredDrafts)
    }
    discoveredSourceEntries=discoveredSourceEntries.map(entry=>entry.libraryId===previous.libraryId&&entry.relativePath===previous.relativePath?{...entry,sourceSha256:read.sourceRead.sha256}:entry)
    sourceVersions.set(file,{revision:read.sourceRead.revision,object:read.sourceRead.object,sha256:read.sourceRead.sha256})
    service.emit('change',{type:'changed',...(previous.id?{id:previous.id}:{})})
    return {descriptor:{...read.metadata,sourceRevision:read.sourceRead.sha256},unchanged:read.sourceRead.sha256===descriptor.sourceRevision}
  }
  async function refreshObservations(options = {}) {
    const features = [...service.inventory.values()].filter(feature => !feature.conflict)
    const origins=[]
    // Bounded batches prevent a large library from creating thousands of RPCs.
    // The host supplies identity-bound arrival records; runtime owns configuration state.
    for(let offset = 0; offset < features.length; offset += 128) {
      const targets = features.slice(offset, offset + 128).map(feature => ({id: feature.id, libraryId: feature.libraryId, relativePath: feature.relativePath}))
      await call('observeIdentities', {targets})
      const result = await call('getObservations', {targets, includeDevelopment: false}, options)
      invariant(keys(result, ['entries']) && Array.isArray(result.entries) && result.entries.length === targets.length, 'HOST_RESPONSE_INVALID', 'Invalid host observations.', 503)
      const expected = new Map(targets.map(target => [target.id, target])), seen = new Set()
      for(const entry of result.entries) {
        const target = expected.get(entry?.id)
        invariant(keys(entry, ['id', 'libraryId', 'relativePath', 'origin', 'development', 'installationReview']) && target && !seen.has(entry.id) && entry.libraryId === target.libraryId && entry.relativePath === target.relativePath && (entry.origin === null || object(entry.origin)), 'HOST_RESPONSE_INVALID', 'Invalid identity-bound host observation.', 503)
        seen.add(entry.id)
        origins.push({...target, origin: entry.origin})
      }
    }
    service.setOrigins?.(origins)

  }

  async function reconcileIdentities() {
    if(!host.capabilities.identityReconciliation)return
    invariant(service.inventoryObservation.issues.every(issue=>['I18N_INVALID','CRON_INVALID','METADATA_CONFLICT'].includes(issue.code)),'IDENTITY_SCAN_INCOMPLETE','Script locations are waiting for a complete library scan.',503)
    const counts=new Map()
    for(const feature of discoveredFeatures)counts.set(feature.id,(counts.get(feature.id)||0)+1)
    // Keep duplicate sources in the complete scan, without binding either copy's identity.
    const uniqueFeatures=discoveredFeatures.filter(feature=>counts.get(feature.id)===1)
    invariant(uniqueFeatures.every(feature=>!feature.conflict&&/^[a-f0-9]{64}$/.test(feature.sourceRevision||'')),'IDENTITY_CONFLICT','Resolve ambiguous script identities before reconciliation.',409)
    const targets=uniqueFeatures.map(feature=>({id:feature.id,libraryId:feature.libraryId,relativePath:feature.relativePath,sourceSha256:feature.sourceRevision}))
    const result=await call('reconcileScriptIdentities',{targets,sourceEntries:discoveredSourceEntries})
    const pending=result?.pending??[]
    invariant(result&&Array.isArray(result.reconciled)&&result.reconciled.length<=targets.length&&result.observed===targets.length&&
      Array.isArray(pending)&&pending.length<=targets.length,'HOST_RESPONSE_INVALID','Invalid identity reconciliation receipt.',503)
    const seen=new Set()
    const pendingCounts={'legacy-location-unobserved':0,'legacy-root-unobserved':0,'previous-root-unscanned':0}
    for(const item of result.reconciled) {
      const feature=service.inventory.get(item.id)
      invariant(feature&&!seen.has(item.id)&&item.libraryId===feature.libraryId&&item.relativePath===feature.relativePath&&relativePath(item.previousRelativePath)&&
        (item.previousLibraryId===undefined||validId(item.previousLibraryId)),'HOST_RESPONSE_INVALID','Invalid relocated identity receipt.',503)
      seen.add(item.id)
    }
    for(const item of pending) {
      const feature=service.inventory.get(item?.id)
      invariant(keys(item,['id','libraryId','relativePath','reason'])&&feature&&!seen.has(item.id)&&item.libraryId===feature.libraryId&&item.relativePath===feature.relativePath&&
        ['legacy-location-unobserved','legacy-root-unobserved','previous-root-unscanned'].includes(item.reason),'HOST_RESPONSE_INVALID','Invalid unresolved identity receipt.',503)
      seen.add(item.id)
      pendingCounts[item.reason]++
      feature.protectedIdentityPending=true
      feature.conflict=true
      service.inventoryObservation.issues.push({libraryId:feature.libraryId,relativePath:feature.relativePath,code:'IDENTITY_SCAN_INCOMPLETE'})
    }
    if(pending.length) {
      const unresolved=new Set(pending.map(item=>item.id))
      for(const feature of discoveredFeatures)if(unresolved.has(feature.id)) {
        feature.protectedIdentityPending=true
        feature.conflict=true
      }
      const diagnostic=`CONFIG-IDENTITY-PENDING status=BLOCKED;pending=${pending.length};pendingLegacyLocation=${pendingCounts['legacy-location-unobserved']};pendingLegacyRoot=${pendingCounts['legacy-root-unobserved']};pendingPreviousRoot=${pendingCounts['previous-root-unscanned']}`
      if(identityPendingDiagnostic!==diagnostic) {
        identityPendingDiagnostic=diagnostic
        try { console.warn(diagnostic) } catch { /* Diagnostics must not change admission. */ }
      }
    } else identityPendingDiagnostic=undefined
    if(result.reconciled.length)service.emit('change',{type:'changed'})
    return pending.length>0
  }
  function refresh({inventoryPrepared = false, credentialMetadataOnly = false} = {}) {
    if(packageInstaller?.held && !packageInstaller.policyRefreshActive) return Promise.reject(new ConfigError('PACKAGE_INSTALL_BUSY','Installation freezes configuration discovery.',409))
    if(!infrastructureReady)return Promise.reject(new ConfigError('CONFIGURATION_NOT_READY','The authenticated Node listener is still starting.',503))
    if(service.backup.hasRestoreBarrier())return Promise.reject(new ConfigError('BACKUP_RESTORE_PENDING','Resolve the pending restoration before refreshing configuration.',503))
    if(refreshActive) return refreshActive
    const timingAttempt = refreshTimingCount < 2 ? (++refreshTimingCount === 1 ? 'first' : 'second') : undefined
    /** Observes bounded startup phases without changing operation failures. */
    async function timed(stage, operation) {
      const phase = timingAttempt && `controller-${timingAttempt}-${stage}`
      const report = status => { try { if(phase) startupTiming?.(phase, status) } catch {} }
      report('begin')
      try {
        const result = await operation()
        report('ok')
        return result
      } catch(error) {
        report('failed')
        throw error
      }
    }
    const initialRefresh = !initialRefreshStarted
    initialRefreshStarted = true
    if(initialRefresh) startupTiming?.('initial-refresh', 'begin')
    const attempt = {generation: host.generation, deadline: Date.now() + 45000}
    const readOptions = {deadline: attempt.deadline, credentialMetadataOnly}
    refreshAttempt = attempt
    bindingsReady = false
    refreshActive = (async () => {
        assertLive(attempt.generation)
        try {
          if(!inventoryPrepared) await prepareInventory()
          const credentialsInspected = [...service.inventory.values()].some(feature => feature.fields.some(secretType))
          let identityRecoveryPending = await timed('inspect', () => inspect(readOptions))
          // Inspect supplies the authoritative locale before the one full inventory scan.
          await timed('inventory', () => discover())
          if(!credentialsInspected && [...service.inventory.values()].some(feature => feature.fields.some(secretType)))
            identityRecoveryPending = await inspect(readOptions) || identityRecoveryPending
          const identitiesPending=await timed('identities', async () => {
            const pending = await reconcileIdentities()
            if(identityRecoveryPending) {
              invariant(!(await inspect(readOptions)), 'TRUST_RECOVERY_REQUIRED', 'Script location recovery has not completed.', 503)
            }
            return pending
          })
          if(identitiesPending) {
            host.capabilities.backup=false
            host.capabilities.backupPasswordManagement=false
          }
          await timed('snapshot', () => repository.refresh(readOptions))
          await timed('backup', async () => {
            try { await service.backup.reconcile(service.inventoryObservation) }
            catch { service.backup.lastError='BACKUP_RECONCILE_FAILED'; if(!repository.snapshot)await repository.refresh(readOptions) }
            await service.backup.resume()
          })
        } catch(error) { throw error }
        await timed('observations', () => refreshObservations(readOptions))
        hexoMigrationWarning = undefined
        try { await migrateLegacyHexoSettings({service, repository, call, readOptions, applicationRoots: roots.filter(root => !root.runtime).map(root => root.path)}) }
        catch (error) {
          if (!['HEXO_MIGRATION_IDENTITY', 'HEXO_MIGRATION_VALUES'].includes(error?.code)) throw error
          // Isolate this adapter, never the shared protected-snapshot or unknown-commit failures.
          const hexo = service.inventory.get(LEGACY_HEXO_ID)
          if (hexo) hexo.conflict = true
          hexoMigrationWarning = 'Hexo settings migration is unavailable. The Hexo adapter is paused; retained legacy settings were not changed.'
          discoveryIssues.push({code: error.code, id: LEGACY_HEXO_ID, message: hexoMigrationWarning})
        }
        if(inspectionGeneration===host.generation&&!repository.unverifiedView)await identityRepairCoordinator?.observeInventory(discoveredFeatures)
        await hooks.onInventory?.([...service.inventory.values()], {initial: !inventorySeeded})
        inventorySeeded = true
        assertLive(attempt.generation)
        invariant(refreshAttempt === attempt, 'CONFIGURATION_NOT_READY', 'Configuration refresh has changed.', 503)
        bindingsReady = true
        if(initialRefresh) startupTiming?.('initial-refresh', 'ok')
    })().catch(error => { if(initialRefresh) startupTiming?.('initial-refresh', 'failed', error); bindingsReady = false; repository.invalidate(); service.backup.previews.clear(); throw error }).finally(() => { if(refreshAttempt === attempt) refreshAttempt = undefined; refreshActive = undefined })
    return refreshActive
  }
  async function executionSecrets({id, fields, generation}) {
    assertLive(generation)
    repository.assertCurrent()
    const feature = service.feature(id)
    invariant(service.details(id).script.state === 'enabled', 'IDENTITY_CONFLICT', 'This feature is not enabled.', 409)
    const result = await call('readExecutionSecrets', {expectedSnapshot: repository.snapshot, targets: [{id, libraryId: feature.libraryId, relativePath: feature.relativePath, fields}]})
    invariant(keys(result, ['entries']) && Array.isArray(result.entries) && result.entries.length === 1 && keys(result.entries[0], ['id', 'values']) && result.entries[0].id === id && object(result.entries[0].values) && Object.keys(result.entries[0].values).every(field => fields.includes(field)), 'VAULT_RESPONSE_INVALID', 'Invalid existing-vault response.', 503)
    assertLive(generation)
    return result.entries[0].values
  }
  const innerProvider = createRuntimeConfigurationProvider({service, readExecutionSecrets: executionSecrets, openById: async (scriptId,fieldKey) => {
    const result = issueLaunch(scriptId,undefined,fieldKey,true)
    await call('openConfigurationPage', result)
  }})
  const missingNotices = new Map()
  async function notifyConfigurationRequired(file) {
    const feature=[...service.inventory.values()].find(item=>item.file===file)
    if(!feature)return
    const detail=service.details(feature.id),missing=detail.script.missingRequiredFields
    if(detail.script.state==='disabled'||!missing.length)return
    const fingerprint=JSON.stringify([feature.libraryId,[...missing].sort()])
    if(missingNotices.get(feature.id)===fingerprint)return
    missingNotices.set(feature.id,fingerprint)
    try{await call('notifyConfigurationRequired',{id:feature.id,name:feature.name||'',missingRequiredFields:missing})}catch{}
  }
  const provider = async (payload, {inventoryPrepared = false} = {}) => {
    invariant(!service.unidentified.mutationActive,'CONFIGURATION_NOT_READY','Configuration is being saved. Retry after this operation.',503)
    invariant(keys(payload, ['operation', 'features', 'file', 'id', 'fieldKey']), 'INVALID_OPERATION', 'Invalid runtime configuration operation.')
    await refresh({inventoryPrepared})
    const snapshot = repository.snapshot, inventory = service.inventory
    let result
    try { result = await innerProvider(payload) }
    catch(error) {
      // An invalid configuration target does not invalidate the inventory just refreshed.
      if(payload.operation !== 'open' || error.code !== 'IDENTITY_INVALID') bindingsReady = false
      throw error
    }
    invariant(repository.snapshot === snapshot && service.inventory === inventory, 'REVISION_CONFLICT', 'Configuration changed during runtime refresh. Refresh again before executing.', 409)
    for(const item of result.features||[])if(item.state!=='enabled'||item.configurationState!=='needs-configuration')missingNotices.delete(item.id)
    return result
  }
  // Keep local source edits on the existing trusted in-process provider seam.
  provider.refreshSource=refreshSource
  const configurationRefreshes = new Map()
  host.configurationRefreshWarnings = id => [...(configurationRefreshes.get(id)?.warnings || []), ...(id === LEGACY_HEXO_ID && hexoMigrationWarning ? [hexoMigrationWarning] : [])]
  host.notifyCommitted = async ({id, revision}) => {
    const generation = host.generation
    const feature = service.feature(id)
    const numericRevision = String(revision ?? repository.read(id)?.revision ?? '').split(':')[0]
    invariant(/^(?:0|[1-9][0-9]{0,15})$/.test(numericRevision), 'REVISION_REQUIRED', 'A committed revision is required.', 409)
    bindingsReady = false
    const work = {warnings: []}
    configurationRefreshes.set(id, work)
    // Revoke the changed entry before replying; full discovery and Host rebinding are follow-up work.
    try {
      Promise.resolve(invalidateRuntime?.([feature.file])).then(()=>service.unidentified.whenIdle()).then(()=>refreshRuntime?.()).then(async refreshed=>{
        if(host.generation !== generation || !host.connected) return
        const result = await call('notifyCommitted', {affected: [{id, file: feature.file, revision: numericRevision}]})
        if(configurationRefreshes.get(id) !== work) return
        work.warnings = [...new Set([...safeWarnings(refreshed?.warnings), ...safeWarnings(result?.warnings)])]
        service.emit('change', {type:'changed', id, revision})
      }).catch(()=>{
        globalThis.console?.info?.(JSON.stringify({operation:'configurationRefresh',status:'UNAVAILABLE'}))
        if(host.generation !== generation || configurationRefreshes.get(id) !== work) return
        work.warnings = ['Configuration was saved; runtime refresh failed and must be retried.']
        service.emit('change', {type:'changed', id, revision})
      })
    } catch {
      return {warnings:['Configuration was saved; runtime refresh failed and must be retried.']}
    }
    return {warnings: []}
  }
  service.locateWithRefresh = async locator => {
    try { return service.locate(locator) }
    catch(error) {
      if(error?.code !== 'NOT_FOUND') throw error
      await refreshRuntime?.()
      return service.locate(locator)
    }
  }
  const scriptPackageError = (cause, fallback) => {
    const code = cause?.code ?? cause?.error?.code ?? cause?.reason ?? (typeof cause?.error === 'string' ? cause.error : cause?.message)
    const messages = {
      NO_MAIN_WINDOW: 'The main application window is unavailable.',
      HOST_WINDOW_UNAVAILABLE: 'The main application window is unavailable.',
      ScriptPackagePreviewUnavailable: 'Script package preview could not be opened. Check the main application and try again.',
      REQUEST_TIMEOUT: 'The host did not respond to the script package preview request.',
      HOST_TIMEOUT: 'The host did not respond to the script package preview request.',
    }
    const error = new ConfigError('SCRIPT_PACKAGE_UNAVAILABLE', typeof code === 'string' && Object.hasOwn(messages, code) ? messages[code] : fallback, 503)
    error.cause = cause
    return error
  }
  service.openScriptPackage = async (id, context = {}, requestId) => {
    context.assertAuthorized?.(); assertLive()
    invariant(requestId === undefined || typeof requestId === 'string' && /^[a-f0-9]{32}$/.test(requestId), 'INVALID_REQUEST', 'Invalid package request reference.')
    invariant(host.capabilities.scriptPackage === true && typeof openScriptPackage === 'function', 'SCRIPT_PACKAGE_UNAVAILABLE', 'Script package preview is unavailable.', 503)
    const generation = host.generation, draft=service.unidentified.has(id), feature = draft?service.unidentified.validate(id):service.feature(id)
    invariant(!feature.conflict && typeof feature.file === 'string' && typeof feature.root === 'string', 'IDENTITY_CONFLICT', 'Choose a script with a unique registered identity.', 409)
    assertPrivateScriptPackageSource(feature,roots)
    let resolvedFile
    const assertAuthorized = async () => {
      context.assertAuthorized?.(); assertLive(generation)
      const current = draft?service.unidentified.validate(id):service.feature(id)
      invariant(!current.conflict && current.file === feature.file && current.root === feature.root && current.libraryId === feature.libraryId && current.relativePath === feature.relativePath, 'IDENTITY_CONFLICT', 'The script location changed. Refresh before opening the preview.', 409)
      const file=assertPrivateScriptPackageSource(current,roots)
      invariant(!resolvedFile || resolvedFile === file, 'IDENTITY_INVALID', 'The script location changed. Refresh before opening the preview.')
      resolvedFile = file
      context.assertAuthorized?.(); assertLive(generation)
    }
    try {
      await assertAuthorized()
      const result = await openScriptPackage(resolvedFile, {assertAuthorized, ...(requestId ? {operation: 'status', requestId} : {})})
      context.assertAuthorized?.(); assertLive(generation)
      if (requestId) {
        invariant(result && ['pending', 'saved', 'cancelled', 'failed'].includes(result.status) && Array.isArray(result.issues) && result.issues.length <= 10, 'SCRIPT_PACKAGE_UNAVAILABLE', 'Script package status is unavailable.', 503)
        const issues = result.issues.map(issue => {
          invariant(issue && ['sensitive-content', 'privacy-scan-incomplete', 'dependency-unresolved'].includes(issue.kind) && typeof issue.path === 'string' && issue.path.length <= 240 && !/[\\:\x00-\x1f\x7f]/.test(issue.path) && issue.path.split('/').every(part => part && part !== '.' && part !== '..') && Number.isSafeInteger(issue.line) && issue.line >= 0 && issue.line <= 2000000, 'SCRIPT_PACKAGE_UNAVAILABLE', 'Script package status is unavailable.', 503)
          return {kind: issue.kind, path: issue.path, line: issue.line}
        })
        return {status: result.status, issues}
      }
      if (result?.opened !== true) throw scriptPackageError(result, result == null ? 'The host did not respond to the script package preview request.' : 'Script package preview was not confirmed.')
      if (result.directSave !== true) throw scriptPackageError(result, 'Script package direct save is unavailable. Update the main application.')
      invariant(result.requestId === undefined || typeof result.requestId === 'string' && /^[a-f0-9]{32}$/.test(result.requestId), 'SCRIPT_PACKAGE_UNAVAILABLE', 'Script package status is unavailable.', 503)
      return {opened: true, manualPreviewRequired: false, ...(result.requestId ? {requestId: result.requestId} : {})}
    } catch (error) {
      if (error instanceof ConfigError && error.code !== 'EDITOR_UNAVAILABLE' || error?.status === 401 || error?.status === 403) throw error
      if (requestId) { const failure = new ConfigError('SCRIPT_PACKAGE_UNAVAILABLE', 'Script package status is unavailable.', 503); failure.cause = error; throw failure }
      throw scriptPackageError(error, 'Script package preview could not be opened. Check the main application and try again.')
    }
  }
  service.openScriptFile = async (id, context = {}) => {
    context.assertAuthorized?.(); assertLive()
    invariant(typeof openScriptFile === 'function', 'EDITOR_UNAVAILABLE', 'The host file editor is unavailable.', 503)
    const generation = host.generation, draft = service.unidentified.has(id)
    const feature = {...(draft ? service.unidentified.validate(id) : service.feature(id))}
    const assertAuthorized = () => {
      context.assertAuthorized?.(); assertLive(generation)
      const current = draft ? service.unidentified.validate(id) : service.feature(id)
      invariant(!current.conflict && current.file === feature.file && current.root === feature.root && current.libraryId === feature.libraryId && current.relativePath === feature.relativePath, 'IDENTITY_CONFLICT', 'The registered script location changed.', 409)
      invariant(typeof current.file === 'string' && typeof current.root === 'string' && path.relative(current.root, current.file).split(path.sep).join('/') === current.relativePath && readConfigPackage(current.root).fastgoto?.libraryId === current.libraryId, 'IDENTITY_INVALID', 'The registered script library changed.', 409)
      // Reuse discovery's physical-path/link checks; the fingerprint only detects a stale inventory.
      const source = readConfigSource(current.file, current.root)
      invariant(source.sha256 === current.sourceRevision, 'SOURCE_CHANGED', 'The script changed. Reload before opening it.', 409)
      context.assertAuthorized?.(); assertLive(generation)
    }
    assertAuthorized()
    let result
    try { result = await openScriptFile(feature.file, {assertAuthorized}) }
    catch (error) {
      if (error instanceof ConfigError || error?.status === 401 || error?.status === 403) throw error
      throw new ConfigError('EDITOR_UNAVAILABLE', 'The host file editor is unavailable.', 503)
    }
    context.assertAuthorized?.(); assertLive(generation)
    invariant(result?.opened === true, 'EDITOR_UNAVAILABLE', 'The host file editor did not confirm the request.', 503)
    return {opened: true}
  }
  service.pickPath = async (id, key, context = {}, target = {}) => {
    context.assertAuthorized?.(); assertLive()
    const generation = host.generation
    const pickerTarget = copy(target)
    const kind = validatePathPickerTarget(service,id,key,pickerTarget)
    invariant(host.capabilities.pickPath===true,'EDITOR_UNAVAILABLE','The host path picker is unavailable.',503)
    invariant(Number.isSafeInteger(context.authorizationExpiresAt)&&context.authorizationExpiresAt>Date.now(),'HOST_SESSION_EXPIRED','The configuration session expired.',401)
    const result = await call('pickPath', {kind,authorizationExpiresAt:context.authorizationExpiresAt})
    assertLive(generation); context.assertAuthorized?.()
    invariant(Number.isSafeInteger(context.authorizationExpiresAt)&&context.authorizationExpiresAt>Date.now(),'HOST_SESSION_EXPIRED','The configuration session expired.',401)
    invariant(validatePathPickerTarget(service,id,key,pickerTarget)===kind,'INVALID_FIELD','The path-picker field type changed.')
    invariant(keys(result, ['cancelled', 'path']) && typeof result.cancelled === 'boolean' && (result.cancelled ? result.path === undefined : typeof result.path === 'string' && result.path.length <= 32768 && !result.path.includes('\0')), 'HOST_RESPONSE_INVALID', 'Invalid path-picker response.', 503)
    return result
  }
  service.editorSessions = {
    async open(id, key, context = {}) {
      context.assertAuthorized?.(); assertLive()
      invariant(editorAvailable, 'EDITOR_UNAVAILABLE', 'The host editor bridge is unavailable.', 503)
      const detail = service.details(id), field = detail.fields.find(field => field.key === key)
      invariant(field && !field.isSecret && typeof field.yamlText === 'string', 'INVALID_FIELD', 'Choose a declared YAML field.')
      const existing = [...editors.values()].find(item => item.id === id && item.key === key)
      if(existing) { await call('openEditor', {editorId: existing.editorId, text: existing.text}); return {opened: true, editor: 'External editor', reused: true} }
      invariant(editors.size < 16, 'EDITOR_UNAVAILABLE', 'Too many editor documents are open.', 503)
      const editorId = randomUUID()
      editors.set(editorId, {editorId, id, key, context, revision: detail.revision, generation: host.generation, text: field.yamlText, operation: Promise.resolve(), receivedSequence: 0})
      try { await call('openEditor', {editorId, text: field.yamlText}) }
      catch(error) { editors.delete(editorId); throw error }
      return {opened: true, editor: 'External editor'}
    },
    dispose() { editors.clear() },
  }
  function issueLaunch(scriptId, reviewIds, fieldKey, windowManaged=true, nativeRecovery=false, entry) {
    assertLive()
    invariant(mount, 'PRODUCTION_BRIDGE_UNAVAILABLE', 'The configuration page is still starting.', 503)
    if(scriptId !== undefined) service.details(scriptId)
    return mount.issueHostLaunch(origin, scriptId, reviewIds, fieldKey, windowManaged, nativeRecovery, entry)
  }
  function selectedFeature(payload, reportConflict = false) {
    if(payload.scriptId !== undefined) return service.unidentified.has(payload.scriptId)?{id:payload.scriptId}:service.feature(payload.scriptId)
    invariant(typeof payload.file === 'string' && payload.file.length <= 4096, 'IDENTITY_INVALID', 'A registered script is required.')
    const matches = [...service.inventory.values()].filter(feature => path.resolve(feature.file).toLowerCase() === path.resolve(payload.file).toLowerCase())
    if(matches.length===0){const ref=service.unidentified.byFile(payload.file);if(ref)return {id:ref}}
    invariant(matches.length === 1 && (!matches[0].conflict || reportConflict && matches[0].protectedIdentityPending === true), 'IDENTITY_INVALID', 'Select one uniquely registered script.')
    return matches[0]
  }
  function assertBindingsReady() {
    invariant(bindingsReady && !refreshActive && (isRuntimeReady === undefined || isRuntimeReady()), 'CONFIGURATION_NOT_READY', 'Configuration is still warming up. Retry after the current refresh.', 503)
    repository.assertCurrent()
  }
  function assertCredentialEdit(edit) {
    assertLive(edit.generation)
    invariant(credentialEdits.get(edit.editId) === edit && Date.now() < edit.expiresAt, 'HOST_SESSION_EXPIRED', 'The native credential edit expired.', 401)
    invariant(host.capabilities.secretWrite === true && !repository.unverifiedView, 'PRODUCTION_BRIDGE_UNAVAILABLE', 'The existing vault is locked or unavailable.', 503)
    const feature = service.feature(edit.id)
    invariant(!feature.conflict && feature.libraryId === edit.libraryId && feature.relativePath === edit.relativePath &&
      feature.fields.some(field => field.key === edit.key && field.type === 'password'), 'IDENTITY_CONFLICT', 'The original password field changed.', 409)
    invariant(repository.snapshot === edit.snapshot && service.details(edit.id).revision === edit.revision &&
      repository.secretExists(edit.id, edit.key), 'REVISION_CONFLICT', 'The saved credential or configuration changed. Begin a new edit.', 409)
  }
  /** Internal storage entry only; never register this mutation as a browser route. */
  async function ensureScriptIdentityForStorage(identity) {
    host.assertMutationAllowed();assertLive();assertBindingsReady()
    invariant(!repository.unverifiedView&&typeof reconcileStorageIdentity==='function','IDENTITY_REPAIR_WRITER_UNAVAILABLE','Identity-only runtime reconciliation is unavailable.',503)
    invariant(!service.unidentified.mutationActive,'CONFIGURATION_NOT_READY','Configuration is being saved. Retry after this operation.',503)
    const generation=host.generation,authorizationExpiresAt=Date.now()+10000
    const assertAuthorized=()=>{
      assertLive(generation)
      invariant(Date.now()<authorizationExpiresAt,'HOST_SESSION_EXPIRED','The storage identity authorization expired.',401)
    }
    const receipt=await service.unidentified.ensureForStorage(identity,{assertAuthorized,authorizationExpiresAt,[storageAssignmentContext]:true})
    assertAuthorized()
    const reconciled=await reconcileStorageIdentity(Object.freeze({...receipt,sourceEdit:Object.freeze({...receipt.sourceEdit})}))
    assertAuthorized()
    invariant(reconciled?.reconciled===true&&reconciled.scriptId===receipt.scriptId&&reconciled.sourceId===receipt.sourceId,'IDENTITY_CONFLICT','The promoted runtime identity was not reconciled.',409)
    return {scriptId:receipt.scriptId,sourceId:receipt.sourceId}
  }
  function binding(feature, payload = {}) {
    const detail = service.details(feature.id), row = repository.read(feature.id)
    const result = {id: feature.id, file: feature.file, libraryId: feature.libraryId, relativePath: feature.relativePath,
      state: detail.script.state, availableForDisplay:detail.script.state!=='disabled', configurationState:detail.script.configurationState, missingRequiredFields:copy(detail.script.missingRequiredFields), allowed: detail.script.state === 'enabled' && detail.script.configurationState === 'ready', aliases: detail.script.state === 'conflict' ? {} : copy(row?.aliases || {}), name: feature.name || '', subcommands: copy(feature.subcommands || [])}
    if(payload.sourceCron !== undefined) {
      invariant(typeof payload.sourceCron === 'string' && payload.sourceCron.length <= 32768, 'CRON_INVALID', 'Invalid schedule source.', 422)
      result.cron = detail.script.configurationState === 'needs-configuration' ? null : hooks.resolveSchedule?.({file: feature.file, sourceCron: payload.sourceCron}) ?? payload.sourceCron
    }
    return result
  }
  async function dispatchAuthenticated(payload) {
    assertLive()
    invariant(object(payload) && payload.protocol === CONFIG_RUNTIME_PROTOCOL && typeof payload.operation === 'string', 'INVALID_OPERATION', 'Invalid host configuration request.')
    const generation = host.generation
    let nativeCommitAcknowledged = false
    // The initial open is already authenticated by the transport. It alone may
    // omit an epoch; no anonymous HTTP route can reach this function.
    if(payload.operation !== 'open' || payload.generation !== undefined) invariant(payload.generation === generation, 'HOST_SESSION_EXPIRED', 'The host session changed. Reopen configuration.', 401)
    invariant(infrastructureReady || payload.operation === 'themeChanged', 'CONFIGURATION_NOT_READY', 'The authenticated Node listener is still starting.', 503)
    let result
    switch(payload.operation) {
      case 'nativeApiScopeCatalog': {
        invariant(keys(payload, ['protocol', 'operation', 'generation']) &&
          host.productionReady && host.capabilities.apiDeviceScopeEdit === true && host.capabilities.apiDeviceEffectOwner === true &&
          typeof apiDeviceCatalog === 'function', 'PRODUCTION_BRIDGE_UNAVAILABLE', 'Device API inventory is unavailable.', 503)
        assertBindingsReady()
        const apis = apiDeviceCatalog()
        invariant(Array.isArray(apis) && apis.length <= 2048 && apis.every(api =>
          api && typeof api.id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(api.id) &&
          typeof api.label === 'string' && api.label.length > 0 && api.label.length <= 200),
          'PRODUCTION_BRIDGE_UNAVAILABLE', 'Device API inventory is unavailable.', 503)
        result = {apis: apis.map(({id,label}) => ({id,label}))}
        break
      }
      case 'packageData': {
        invariant(packageData,'PRODUCTION_BRIDGE_UNAVAILABLE','Redis data packaging is unavailable.',503)
        await recoverPackageData?.()
        const {protocol,operation,generation,...action}=payload
        result=packageData.handle(action)
        break
      }
      case 'contentItemAction':
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'scriptId', 'sourceId', 'version', 'id', 'action', 'target', 'requestId', 'actionSequence']) && typeof onContentItemAction === 'function', 'INVALID_OPERATION', 'Invalid content action.')
        result = await onContentItemAction(payload)
        break
      case 'themeChanged':
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'theme', 'locale']) && ['dark', 'light'].includes(payload.theme) && (payload.locale === undefined || typeof payload.locale === 'string' && payload.locale.length <= 64), 'INVALID_OPERATION', 'Invalid theme notification.')
        theme = payload.theme; host.emit('theme', theme)
        if(payload.locale !== undefined) {localeNotificationRevision++;setLocale(payload.locale)}
        result = {updated: true}
        break
      case 'open': {
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'scriptId', 'file', 'fieldKey','sourceWindow','windowManaged','nativeRecovery','entry']) &&
          (payload.entry===undefined||payload.entry==='apiDevices'||payload.entry==='items'&&payload.windowManaged===true) &&
          (payload.entry===undefined||payload.scriptId===undefined&&payload.file===undefined&&payload.fieldKey===undefined) &&
          (payload.nativeRecovery===undefined||payload.nativeRecovery===true) &&
          (payload.windowManaged===undefined||payload.windowManaged===true) &&
          (payload.sourceWindow === undefined || payload.sourceWindow === null || editorWindow(payload.sourceWindow)), 'INVALID_OPERATION', 'Invalid configuration launch request.')
        // Capture this invocation's recorded source before readiness waits or launcher focus changes.
        let hint, timer
        if(payload.entry===undefined&&payload.scriptId===undefined&&!payload.file&&payload.sourceWindow!==null&&typeof currentEditorFile==='function') {
          try { hint=Promise.race([Promise.resolve(currentEditorFile(payload.sourceWindow)),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1300)})]).catch(()=>null).finally(()=>clearTimeout(timer)) }
          catch { hint=Promise.resolve(null) }
        }
        await (ensureRuntimeReady ? ensureRuntimeReady() : refreshRuntime?.())
        let feature
        if(payload.scriptId!==undefined||payload.file)feature=selectedFeature(payload,true)
        else if(hint) {
          try {
            const file=await hint
            if(typeof file==='string') {
              const physical=await fs.realpath(file)
              if(physical.toLowerCase()===path.resolve(file).toLowerCase())feature=selectedFeature({file:physical},true)
            }
          } catch { /* An editor hint never blocks the ordinary list entry. */ }
        }
        if(payload.fieldKey!==undefined)service.locate({id:feature?.id,idEncoding:'uuid',fieldKey:payload.fieldKey})
        if(payload.entry==='items') assertInventoryReady(generation)
        result = issueLaunch(feature?.id,undefined,payload.fieldKey,payload.windowManaged===true,payload.nativeRecovery===true,payload.entry)
        break
      }
      case 'ensureScriptIdentityForExport': {
        invariant(keys(payload,['protocol','operation','generation','file','sourceSha256']),'INVALID_OPERATION','Invalid export identity request.')
        const assertExportSource=()=>{
          assertLive(generation)
          const selected=selectedFeature(payload)
          const feature=service.unidentified.has(selected.id)?service.unidentified.validate(selected.id):selected
          assertPrivateScriptPackageSource(feature,roots)
          return feature
        }
        // Refresh discovers newly created private scripts; authorization still precedes every identity write.
        await refresh({inventoryPrepared:true})
        const selected=selectedFeature(payload)
        assertExportSource()
        if(service.unidentified.has(selected.id)){
          const candidate=service.unidentified.validate(selected.id)
          invariant(candidate.sourceRevision===payload.sourceSha256,'SOURCE_CHANGED','The package preview changed. Refresh it before exporting.',409)
          result={id:await service.unidentified.ensureForExport(selected.id,{assertAuthorized:()=>assertExportSource(),authorizationExpiresAt:Date.now()+10000})}
        }else {
          invariant(selected.sourceRevision===payload.sourceSha256,'SOURCE_CHANGED','The package preview changed. Refresh it before exporting.',409)
          result={id:selected.id}
        }
        const confirmed=service.feature(result.id)
        assertPrivateScriptPackageSource(confirmed,roots)
        result.sourceSha256=confirmed.sourceRevision
        await refreshRuntime?.()
        break
      }
      case 'classifyCredentialNamespace': {
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'appId']) && validId(payload.appId), 'INVALID_OPERATION', 'Invalid credential namespace query.')
        repository.assertCurrent()
        invariant(!repository.unverifiedView, 'PRODUCTION_BRIDGE_UNAVAILABLE', 'Credential namespace classification requires a verified configuration snapshot.', 503)
        const feature = service.inventory.get(payload.appId)
        const knownFeature = !!feature || repository.rows().some(row => row.id === payload.appId)
        result = {knownFeature, allowed: !!feature && service.details(feature.id).script.state === 'enabled'}
        break
      }
      case 'beginCredentialEdit': {
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'scriptId', 'fieldKey']) && validId(payload.scriptId) && safeField(payload.fieldKey), 'INVALID_OPERATION', 'Choose one saved script password.')
        invariant(!service.mutationActive && !service.unidentified.mutationActive, 'CONFIGURATION_NOT_READY', 'Configuration is being saved. Retry after it completes.', 503)
        await refresh({credentialMetadataOnly: true})
        const feature = service.feature(payload.scriptId), detail = service.details(feature.id)
        invariant(!feature.conflict && detail.script.state !== 'conflict' && feature.fields.some(field => field.key === payload.fieldKey && field.type === 'password') &&
          repository.secretExists(feature.id, payload.fieldKey), 'IDENTITY_CONFLICT', 'The original saved password field is unavailable.', 409)
        invariant(host.capabilities.secretWrite === true && !repository.unverifiedView, 'PRODUCTION_BRIDGE_UNAVAILABLE', 'The existing vault is locked or unavailable.', 503)
        for(const [id, edit] of credentialEdits) if(Date.now() >= edit.expiresAt) credentialEdits.delete(id)
        invariant(credentialEdits.size < 32, 'CONFIGURATION_NOT_READY', 'Too many native password edits are open.', 503)
        const edit = {editId: randomUUID(), generation, id: feature.id, key: payload.fieldKey, libraryId: feature.libraryId,
          relativePath: feature.relativePath, revision: detail.revision, snapshot: repository.snapshot, expiresAt: Date.now() + 10 * 60 * 1000, busy: false}
        credentialEdits.set(edit.editId, edit)
        result = {editId: edit.editId, scriptId: edit.id, fieldKey: edit.key}
        break
      }
      case 'cancelCredentialEdit': {
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'editId']) && validId(payload.editId), 'INVALID_OPERATION', 'Invalid native password edit.')
        const edit = credentialEdits.get(payload.editId)
        invariant(!edit?.busy, 'CONFIGURATION_NOT_READY', 'The save is already in progress.', 503)
        credentialEdits.delete(payload.editId)
        result = {cancelled: true}
        break
      }
      case 'saveCredentialEdit': {
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'editId', 'value', 'authorizationExpiresAt']) && validId(payload.editId) &&
          typeof payload.value === 'string' && payload.value.trim() && payload.value.length <= 32768 && !payload.value.includes('\0') &&
          Number.isSafeInteger(payload.authorizationExpiresAt) && payload.authorizationExpiresAt > Date.now() && payload.authorizationExpiresAt <= Date.now() + 30000,
          'INVALID_OPERATION', 'Enter one replacement value for a current native password edit.')
        const edit = credentialEdits.get(payload.editId)
        invariant(edit && !edit.busy && edit.generation === generation, 'HOST_SESSION_EXPIRED', 'The native password edit is unavailable.', 401)
        edit.busy = true
        try {
          await refresh({credentialMetadataOnly: true})
          const assertAuthorized = () => {
            assertCredentialEdit(edit)
            invariant(Date.now() < payload.authorizationExpiresAt, 'HOST_SESSION_EXPIRED', 'The save authorization expired.', 401)
          }
          assertAuthorized()
          const saved = await service.save(edit.id, {revision: edit.revision, changes: [{key: edit.key, op: 'set', value: payload.value}]},
            {assertAuthorized, authorizationExpiresAt: Math.min(edit.expiresAt, payload.authorizationExpiresAt), nativeCredentialReplace: true})
          nativeCommitAcknowledged = true
          result = {saved: true, scriptId: edit.id, fieldKey: edit.key, requiresReload: saved.requiresReload === true, refreshWarning: safeWarnings(saved.warnings).length > 0}
        } finally { credentialEdits.delete(edit.editId); payload.value = '' }
        break
      }
      case 'prepareBindings': {
        invariant(keys(payload, ['protocol', 'operation', 'generation']), 'INVALID_OPERATION', 'Invalid bindings request.')
        const phases = bindingsTimingCount < 2
          ? (++bindingsTimingCount === 1 ? ['bindings-first-wait', 'bindings-first-build'] : ['bindings-second-wait', 'bindings-second-build'])
          : undefined
        if(phases) startupTiming?.(phases[0], 'begin')
        try {
          // Catalog loading joins current discovery; execution queries still fail closed while warming up.
          if(ensureRuntimeReady) await ensureRuntimeReady()
          else if(!bindingsReady && !deferInitialDiscovery && !refreshActive) await refreshRuntime?.()
          if(phases) startupTiming?.(phases[0], 'ok')
        } catch(error) {
          if(phases) startupTiming?.(phases[0], 'failed')
          throw error
        }
        if(phases) startupTiming?.(phases[1], 'begin')
        try {
          assertBindingsReady()
          result = {features: [...service.inventory.values()].map(feature => binding(feature))}
          if(phases) startupTiming?.(phases[1], 'ok')
        } catch(error) {
          if(phases) startupTiming?.(phases[1], 'failed')
          throw error
        }
        break
      }
      case 'queryExecution':
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'scriptId', 'file', 'sourceCron', 'child', 'sourceName']), 'INVALID_OPERATION', 'Invalid execution query.')
        assertBindingsReady()
        // Read-only decisions must report a blocked identity, never turn it into an unknown script.
        result = binding(selectedFeature(payload, true), payload)
        break
      case 'fileChanged':
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'file']), 'INVALID_OPERATION', 'Invalid file change request.')
        invariant(typeof payload.file === 'string' && roots.some(root => {const relative = path.relative(path.resolve(root.path), path.resolve(payload.file)); return relative && !relative.startsWith('..') && !path.isAbsolute(relative)}), 'IDENTITY_INVALID', 'The changed source is outside the active roots.')
        result = await refreshRuntime?.(payload.file) || {refreshed: true}
        break
      case 'editorSaved': {
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'editorId', 'text', 'sequence']) && validId(payload.editorId) && typeof payload.text === 'string' && Buffer.byteLength(payload.text) <= 128 * 1024 && Number.isSafeInteger(payload.sequence) && payload.sequence > 0, 'INVALID_OPERATION', 'Invalid editor document update.')
        const document = editors.get(payload.editorId)
        invariant(document && document.generation === generation, 'EDITOR_UNAVAILABLE', 'The editor session has expired.', 503)
        if(payload.sequence <= document.receivedSequence) { result = {saved: false, ignored: true}; break }
        document.receivedSequence = payload.sequence
        const save = async () => {
          assertLive(document.generation)
          document.context.assertAuthorized?.()
          if(payload.text === document.text) return {saved: true, unchanged: true, revision: document.revision}
          try {
            const value = parseConfigYaml(payload.text)
            const saved = await service.save(document.id, {revision: document.revision, changes: [{key: document.key, op: 'set', value, yamlText: payload.text}]}, document.context)
            if(saved.revision && !saved.requiresReload) { document.revision = saved.revision; document.text = payload.text }
            service.emit('change', {type: 'editor-status', id: document.id, key: document.key, valid: true, revision: saved.revision})
            return {saved: true, revision: saved.revision, warnings: safeWarnings(saved.warnings)}
          } catch(error) {
            const codes = new Set(['REVISION_CONFLICT', 'HOST_SESSION_EXPIRED', 'YAML_PARSE', 'YAML_VALUE_MISMATCH', 'YAML_STORAGE_LIMIT', 'COMMIT_OUTCOME_UNKNOWN','BACKUP_INVALID','BACKUP_UNAVAILABLE','BACKUP_SETUP_REQUIRED','BACKUP_UNLOCK_REQUIRED','BACKUP_WRITE_FAILED','BACKUP_PREVIEW_EXPIRED','BACKUP_RESTORE_RETRYABLE','BACKUP_RESTORE_PENDING','TRUST_MODES_UNAVAILABLE','TRUST_STATE_INVALID','TRUST_INTENT_INVALID','TRUST_REVIEW_CHANGED','TRUST_REVIEW_EXPIRED','TRUST_OUTCOME_UNKNOWN','TRUST_RECOVERY_REQUIRED','TRUST_ADMISSION_INVALID','TRUST_ADMISSION_EXPIRED','TRUST_CLOCK_ROLLBACK','TRUST_FORMAT_UNSUPPORTED','IDENTITY_SCAN_INCOMPLETE','TRUST_ROOT_CHANGED','TRUST_INVENTORY_CHANGED','TRUST_SOURCE_CHANGED','TRUST_OLD_LOCATION_PRESENT','TRUST_IDENTITY_CHANGED','TRUST_IDENTITY_METADATA_CONFLICT','IDENTITY_REPAIR_OUTCOME_UNKNOWN','IDENTITY_REPAIR_BARRIER_PENDING','IDENTITY_REPAIR_SOURCE_CHANGED','IDENTITY_REPAIR_REJECTED','IDENTITY_REPAIR_FORMAT_UNSUPPORTED','IDENTITY_REPAIR_WRITER_UNAVAILABLE'])
            service.emit('change', {type: 'editor-status', id: document.id, key: document.key, valid: false,
              code: codes.has(error?.code) ? error.code : 'EDITOR_SAVE_FAILED',
              message: error?.code === 'COMMIT_OUTCOME_UNKNOWN' ? 'The save result is unknown. Reload before editing again.' : 'The editor change was not applied. Correct the document or reload its current revision.'})
            throw error
          }
        }
        const pending = document.operation.then(save, save)
        document.operation = pending.catch(() => {})
        result = await pending
        break
      }
      case 'packageInstallCapabilities':
        invariant(keys(payload,['protocol','operation','generation']) && packageInstaller,'PRODUCTION_BRIDGE_UNAVAILABLE','Package installation coordination is unavailable.',503)
        result = {...packageInstaller.capabilities(), packageUtilities: 1}
        break
      case 'beginPackageInstall':
        invariant(keys(payload,['protocol','operation','generation','installationId','libraryId','destinationRoot','files','receiptSha256','beforeHashes','dataToken','dataDigest','overwriteData']) && packageInstaller, 'INVALID_PACKAGE','Invalid package installation request.')
        await recoverPackageData?.()
        invariant(packageInstaller.held || !refreshActive && !service.mutationActive && !service.unidentified.mutationActive && !service.backup.hasRestoreBarrier() && !!repository.snapshot,'PACKAGE_INSTALL_BUSY','Configuration or identity state is changing. Retry installation after it settles.',409)
        result = await packageInstaller.begin(payload)
        break
      case 'validatePackageInstall':
        invariant(keys(payload,['protocol','operation','generation','installationId','token']) && packageInstaller,'INVALID_PACKAGE','Invalid package validation request.')
        result = packageInstaller.validate(payload)
        break
      case 'completePackageInstall':
        invariant(keys(payload,['protocol','operation','generation','installationId','token','committed']) && packageInstaller,'INVALID_PACKAGE','Invalid package completion request.')
        result = await packageInstaller.complete(payload)
        break
      case 'packageIdentityBlockers':
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'libraryId', 'scripts']) && validId(payload.libraryId), 'INVALID_PACKAGE', 'Invalid package identity request.')
        result = {blockers: await hooks.packageIdentityBlockers?.(payload)}
        invariant(Array.isArray(result.blockers), 'PRODUCTION_BRIDGE_UNAVAILABLE', 'Package policy is unavailable.', 503)
        break
      case 'disableForPackageOverwrite':
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'files']) && typeof hooks.disableForPackageOverwrite === 'function', 'INVALID_PACKAGE', 'Invalid package overwrite request.')
        result = await hooks.disableForPackageOverwrite(payload)
        // Do not allow filesystem overwrite until current execution grants and
        // lifecycle controllers have observed the disable transaction.
        try {
          const refreshed = await refreshRuntime?.()
          invariant(!safeWarnings(refreshed?.warnings).length, 'PRODUCTION_BRIDGE_UNAVAILABLE', 'A running feature requires a restart before overwrite.', 503)
        } catch { await invalidateRuntime?.(); throw new ConfigError('PRODUCTION_BRIDGE_UNAVAILABLE', 'Existing runtime work could not be stopped safely before overwrite.', 503) }
        // Disposable startup/watch cleanup does not prove ordinary in-flight
        // commands or unmanaged effects have quiesced. Legacy installation
        // remains explicitly blocked; no production bypass is provided.
        result = {...result, quiescenceAcknowledged: false, installationBlocked: true}
        break
      case 'reviewInstalled':
        invariant(keys(payload, ['protocol', 'operation', 'generation', 'files', 'receipts']) && typeof hooks.reviewInstalled === 'function', 'INVALID_PACKAGE', 'Invalid installed-script review request.')
        await refreshRuntime?.()
        invariant(Array.isArray(payload.receipts) && payload.receipts.length > 0 && payload.receipts.length <= 1024, 'INVALID_PACKAGE', 'Invalid installation receipts.')
        {
          const files = [], seen = new Set()
          for(const receipt of payload.receipts) {
            invariant(keys(receipt, ['id', 'libraryId', 'relativePath', 'installId', 'packageSha256', 'installedAt']) && validId(receipt.id) && !seen.has(receipt.id), 'INVALID_PACKAGE', 'Invalid installation receipt.')
            const feature = service.feature(receipt.id)
            invariant(!feature.conflict && feature.libraryId === receipt.libraryId && feature.relativePath === receipt.relativePath, 'IDENTITY_CONFLICT', 'The installed identity no longer matches the current inventory.', 409)
            const saved = (await call('getInstallReceipt', {id: receipt.id, libraryId: receipt.libraryId, relativePath: receipt.relativePath}))?.receipt
            invariant(saved && ['id', 'libraryId', 'relativePath', 'installId', 'packageSha256', 'installedAt'].every(key => saved[key] === receipt[key]), 'INSTALL_RECEIPT_CHANGED', 'The installation receipt changed. Review the installation again.', 409)
            seen.add(receipt.id); files.push(feature.file)
          }
          if(payload.files !== undefined) invariant(Array.isArray(payload.files) && payload.files.length === files.length && payload.files.every((file, index) => file === files[index]), 'IDENTITY_CONFLICT', 'The selected installed files changed.', 409)
          result = await hooks.reviewInstalled({files, receipts: payload.receipts})
          if(result.openConfigurationId) await call('openConfigurationPage', issueLaunch(result.openConfigurationId))
        }
        break
      default:
        throw new ConfigError('INVALID_OPERATION', 'Unknown host configuration operation.')
    }
    try { assertLive(generation) }
    catch(error) {
      if(nativeCommitAcknowledged) throw new ConfigError('COMMIT_OUTCOME_UNKNOWN', 'The save was acknowledged before the session changed. Reload before editing again.', 503)
      throw error
    }
    return {protocol: CONFIG_RUNTIME_PROTOCOL, generation, ok: true, result}
  }
  /** Join a fresh inventory after transient reconnect failures, never replay the interrupted command. */
  async function restoreSessionBindings(generation) {
    const delays = [300, 1200]
    for(let attempt = 0; ; attempt++) {
      if(disposed || host.generation !== generation || !host.connected || !isConnected()) return
      try {
        if(attempt && ensureRuntimeReady) await ensureRuntimeReady()
        else await refreshRuntime?.()
        return
      } catch(error) {
        if(!['HOST_SESSION_EXPIRED', 'CONFIGURATION_NOT_READY', 'IDENTITY_REPAIR_SOURCE_CHANGED'].includes(error?.code)) throw error
        if(attempt >= delays.length) throw error
        await new Promise(resolve => setTimeout(resolve, delays[attempt]))
      }
    }
  }
  function expire() {
    service.itemMobile?.revoke()
    publicPairingIntent=undefined;pairingIntentRevision++
    apiTlsBinding?.revoke()
    deviceProvider?.invalidate();deviceProvider = undefined
    packageInstaller?.expire()
    sourceVersions.clear()
    credentialEdits.clear()
    configurationRefreshes.clear()
    bindingsReady = false
    host.generation = randomUUID()
    host.connected = !disposed && isConnected()
    host.productionReady = false; host.capabilities = {save: false, production: false}
    inspectionGeneration = undefined; editorAvailable = false
    identityPendingDiagnostic = undefined
    repository.invalidate(); service.unidentified.clear(); service.backup.previews.clear(); editors.clear(); missingNotices.clear()
    host.emit('generation', host.generation)
    // invalidateRuntime synchronously revokes grants before its first await.
    const generation = host.generation
    const revoked = Promise.resolve(invalidateRuntime?.()).catch(() => {})
    packageInstaller?.trackInvalidation?.(revoked)
    if(host.connected && infrastructureReady) revoked.then(() => restoreSessionBindings(generation)).catch(error => {
      if(!disposed && host.generation === generation && host.connected) {
        console.warn('Configuration reconnect failed', error instanceof ConfigError ? error.code : 'UNAVAILABLE')
      }
    })
  }
  const detach = subscribeGeneration(expire)
  hooks = createPolicyHooks?.({service, refresh, refreshRuntime, repository, host, call,
    openConfiguration:async ids=>{await call('openConfigurationPage',issueLaunch(ids[0],ids))},
    getGeneration: () => host.generation,
    getInstallReceipt: async target => (await call('getInstallReceipt', target))?.receipt || null,
  }) || {}
  if(!deferInitialDiscovery) discover()
  return Object.freeze({service, host, repository, provider, getApiDeviceProvider, refresh, dispatchAuthenticated,prepareInventory,notifyConfigurationRequired,ensureScriptIdentityForStorage,
    /** Read only the current generation's public association, never its code or authority. */
    currentPairingIntent() {
      if(disposed || !host.connected || !isConnected() || host.capabilities.apiDeviceInlineLink!==true ||
        host.capabilities.apiDeviceCodePairing4!==true || !publicPairingIntent || publicPairingIntent.expiresAt<=Date.now()) return undefined
      return {...publicPairingIntent}
    },
    registerContentItems: payload => call('registerContentItems', payload),
    markTransportReady() { invariant(!disposed, 'HOST_SESSION_EXPIRED', 'The host session changed. Reopen configuration.', 401); infrastructureReady = true },
    get origin() { return origin }, get generation() { return host.generation },
    get discoveryIssues() { return copy(discoveryIssues) },
    mount(app) { invariant(!mount, 'CONFIG_MOUNT_ORDER', 'Configuration routes are already mounted.', 503); mount = mountConfigWeb(app, {service, host, origins: [origin], legacyOrigins, staticRoot, sessionAuthority: createBrowserSessionAuthority(call)}); return mount },
    async dispose() {
      if(disposed) return
      disposed = true; apiTlsBinding?.dispose(); detach?.(); expire(); mount?.dispose(); hooks.dispose?.(); service.editorSessions.dispose()
      identityRepairCoordinator?.dispose();service.backup.dispose(); repository.close(); host.removeAllListeners(); service.removeAllListeners()
      await invalidateRuntime?.()
    },
  })
}
