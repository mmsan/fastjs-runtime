import { hasValidDevicePairingCode, type DeviceAuthorizationApi } from './device-authorization'
import type { BackupStatus } from './contract'
import { normalizeLocale } from '../i18n'
import { ConfigApiError, isSecret, normalizeFieldType, normalizeScriptState, type BackupConfirmResult, type BackupResolveResult, type ConfigApi, type ListPathPickerTarget, type ConfigField, type ConfigSession, type HostEvent, type ExportDocument, type ImportRequest, type ImportPreview, type SaveRequest, type ScriptDetails, type ScriptPage, type ScriptSummary } from './contract'
import { backupMessages, normalizeBackupPreview, normalizeBackupStatus } from './backup'
import { fieldIsMissing } from '../state/presence'
import type { ScriptPackageStatus } from './contract'

type RawObject = Record<string, any>
const knownCodes = new Set(['SESSION_EXPIRED','VERSION_CONFLICT','EDITOR_UNAVAILABLE','SCRIPT_PACKAGE_UNAVAILABLE','VALIDATION_ERROR','NETWORK_ERROR','FORBIDDEN'])
const packageErrorMessages: Record<string, string> = {
  'Script package status is unavailable.': 'package.unknown',
  'Script package preview is unavailable.': '当前主程序未开放打包预览。',
  'Script package preview was not confirmed.': '打包预览尚未确认打开。',
  'The host did not respond to the script package preview request.': '主程序未响应打包预览请求。',
  'The main application window is unavailable.': '主程序窗口不可用，未能打开打包预览。',
  'Script package preview could not be opened. Check the main application and try again.': '主程序未能打开打包预览，请检查主程序状态后重试。',
}
function summary(raw: RawObject): ScriptSummary {
  const sourceKind = raw.sourceKind === 'private' || raw.sourceKind === 'public' ? raw.sourceKind : 'unknown'
  return { sourceKind, canExportScriptPackage: sourceKind === 'private' && raw.canExportScriptPackage === true, identityState: raw.identityState === 'missing' ? 'missing' : undefined, id: String(raw.id), revision: typeof raw.revision === 'string' ? raw.revision : undefined, displayId: String(raw.displayId ?? raw.id), idEncoding: String(raw.idEncoding ?? 'host-provided'), mainCommand: String(raw.name ?? raw.mainCommand ?? ''), fileName: String(raw.fileName ?? ''), rootId: typeof raw.rootId === 'string' ? raw.rootId : undefined, rootLabel: typeof raw.rootLabel === 'string' ? raw.rootLabel : undefined, relativePath: typeof raw.relativePath === 'string' ? raw.relativePath : undefined, category: String(raw.group ?? raw.category ?? '其他'), state: normalizeScriptState(raw.state), configurationState: ['ready', 'needs-configuration', 'needs-adjustment'].includes(raw.configurationState) ? raw.configurationState : undefined, adjustmentFields: Array.isArray(raw.adjustmentFields) ? raw.adjustmentFields.filter((key: unknown) => typeof key === 'string') : undefined, missingRequiredFields: Array.isArray(raw.missingRequiredFields) ? raw.missingRequiredFields.filter((key: unknown) => typeof key === 'string') : undefined, fieldCount: Number(raw.fieldCount ?? 0) }
}
export function normalizeDetails(raw: RawObject): ScriptDetails {
  const script = raw.script ?? raw
  return {
    ...summary(script),  sourceRevision: typeof raw.sourceRevision === 'string' && /^[a-f0-9]{64}$/.test(raw.sourceRevision) ? raw.sourceRevision : undefined, description: String(script.description ?? raw.description ?? ''), isNewConfiguration: raw.isNewConfiguration === true,   revision: String(raw.revision), mainAlias: raw.mainAlias ?? null, childAliases: Array.isArray(raw.childAliases) ? raw.childAliases.map((item: RawObject) => ({ selector: String(item.selector), sourceName: String(item.sourceName), alias: typeof item.alias === 'string' ? item.alias : null })) : [], origin: raw.origin ?? null, developmentApprovalBypassed: raw.developmentApprovalBypassed === true,
    fields: (raw.fields ?? []).map((field: RawObject): ConfigField => {
      const type = normalizeFieldType(field.type)
      if (!type || field.declaredType !== undefined && !normalizeFieldType(field.declaredType)) throw new ConfigApiError('VALIDATION_ERROR', 'Unsupported configuration type.')
      const safe: ConfigField = { key: String(field.key), type, declaredType: field.declaredType, label: String(field.label ?? field.key), description: field.description, hasOverride: !!field.hasOverride, required: !!field.required, needsAdjustment: field.needsAdjustment === true }
      if (field.isSecret || isSecret(type)) { safe.hasValue = field.hasValue === true; safe.hasDefaultValue = field.hasDefaultValue === true; if (!isSecret(safe.type)) safe.type = 'password' }
      else { safe.value = field.value; safe.defaultValue = field.defaultValue; safe.yamlText = field.yamlText }
      safe.isMissing = typeof field.isMissing === 'boolean' ? field.isMissing : safe.required === true && fieldIsMissing(safe)
      return safe
    }),
    editor: raw.editor ?? script.editor ?? { available: false, label: '外部编辑器', reason: '主程序尚未提供编辑器能力' },
    yaml: raw.yaml ? { text: String(raw.yaml.text), revision: String(raw.yaml.revision ?? raw.revision), diagnostics: (raw.yaml.diagnostics ?? []).map(String) } : undefined,
    readOnlyReason: raw.readOnlyReason,
  }
}
/** Uses a host-issued HttpOnly same-origin session; no URL tokens, localStorage, or anonymous bootstrap. */
export class HttpConfigApi implements ConfigApi {
  readonly deviceAuthorization: DeviceAuthorizationApi = {
    list: () => this.boundedRequest('/devices'),
    dropToken: request => this.request('/devices/dropToken', 'POST', request),
    copyCertificate: async format => {
      if (!['cer', 'crt'].includes(format)) throw new RangeError('Invalid certificate format')
      const result = await this.request('/devices/certificate', 'POST', { format })
      if (!result || Object.keys(result).sort().join(',') !== 'copied,fileName' || result.copied !== true || result.fileName !== `FastGoTo-CA.${format}`) throw new RangeError('Invalid certificate copy outcome')
      return result
    },
    link: async request => {
      const epoch = request.action === 'open' ? ++this.linkEpoch : this.linkEpoch
      const result = await this.request('/devices/link', 'POST', request, false, AbortSignal.timeout(4000))
      if (epoch === this.linkEpoch && /^[a-f0-9]{32}$/.test(result?.id ?? '')) {
        if (request.action === 'open') this.activeLinkId = result.status === 'closed' ? '' : result.id
        else if (this.activeLinkId === request.id && ['closed','scanned'].includes(result.status)) this.activeLinkId = ''
      }
      const expectsProof = request.action === 'open' && request.scan === true && result?.status === 'pending'
      if (expectsProof ? typeof result.scanProof !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(result.scanProof) :
          result && Object.hasOwn(result, 'scanProof')) throw new RangeError('Invalid scan proof state')
      if (result?.status === 'scanned' && (request.action !== 'lease' || result.id !== request.id ||
          result.pairingCode !== '' || result.url !== '' || result.expiresAt !== 0)) throw new RangeError('Invalid scan outcome')
      if (!hasValidDevicePairingCode(result)) throw new RangeError('Invalid device pairing state')
      return result
    },
    reconcile: async operationId => {
      const result = await this.request('/devices/link', 'POST', { action: 'reconcile', operationId }, false, AbortSignal.timeout(4000))
      if (!result || Object.keys(result).sort().join(',') !== 'closed,operationId' || result.closed !== true || result.operationId !== operationId) throw new RangeError('Invalid reconciliation outcome')
      return result
    },
    setupTls: () => this.request('/devices/tls', 'POST', {}),
    pair: request => this.request('/devices/pair', 'POST', request),
    create: request => this.request('/devices/create', 'POST', request),
    rename: request => this.request('/devices/rename', 'POST', request),
    // Give the Host its existing 90-second approval window, but do not wait indefinitely for an HTTP reply.
    scopes: request => this.boundedRequest('/devices/scopes', 'POST', request, false, 95000),
    pause: request => this.boundedRequest('/devices/pause', 'POST', request, false, 95000),
    resume: request => this.boundedRequest('/devices/resume', 'POST', request, false, 95000),
    rotate: request => this.request('/devices/rotate', 'POST', request),
    revoke: async request => {
      if (request.inlineConfirmed !== true) {
        await this.request('/devices/revoke', 'POST', request)
        return
      }
      const result = await this.boundedRequest('/devices/revoke', 'POST', request, false, 8500)
      if (result?.committed !== true || result.replayed !== false)
        throw new ConfigApiError('OUTCOME_UNKNOWN','The deletion could not be verified.')
    },
  }
  private csrf = ''
  private windowManaged = false
  private leaseExpiresAt = 0
  private connectionLost = false
  private wake = () => { if (!this.disposed && this.windowManaged && document.visibilityState !== 'hidden' && (this.connectionLost || Date.now() >= this.leaseExpiresAt)) { this.reconnectEvents(); void this.continueSession().then(() => this.notify({type:'connection-restored'})).catch(error => this.recoveryFailed(error)) } }
  private activeLinkId = ''
  private linkEpoch = 0
  private pageHide = () => this.dispose()
  private recoveryFailed(error: unknown) {
    if (this.disposed) return
    if (error instanceof ConfigApiError && error.code === 'SESSION_EXPIRED') this.notify({type:'session-expired'})
    else { this.notify({type:'connection-lost',reason:'service'}); this.reconnectEvents() }
  }
  constructor(private readonly baseRoute: '/api/config' | '/api/device-authorization' = '/api/config') { window.addEventListener('pageshow',this.wake); window.addEventListener('focus',this.wake); document.addEventListener('visibilitychange',this.wake); window.addEventListener('pagehide',this.pageHide) }
  private continuable = false
  private continuation?: Promise<void>
  private renewalTimer?: ReturnType<typeof setTimeout>
  private renewalAbort?: AbortController
  private boundedRequests = new Set<AbortController>()
  private nativeBackupRequests = new Set<AbortController>()
  private lifecycle = new Set<(event: HostEvent) => void>()
  private noteConnection(event: HostEvent) { if (event.type==='connection-lost') this.connectionLost=true; if (event.type==='connection-restored') this.connectionLost=false }
  private notify(event: HostEvent) { this.noteConnection(event); if (!this.disposed) for (const listener of this.lifecycle) listener(event) }
  private scheduleRenewal(expiresAt: number) {
    clearTimeout(this.renewalTimer)
    if (!this.continuable || this.disposed || !Number.isFinite(expiresAt)) return
    this.renewalTimer = setTimeout(() => void this.continueSession().catch(error => {
      if (this.disposed) return
      this.recoveryFailed(error)
    }), this.windowManaged ? 30000 : Math.max(1000, expiresAt - Date.now() - 60000))
  }
  private continueSession(): Promise<void> {
    if (this.continuation) return this.continuation
    if (!this.continuable || !this.csrf || this.disposed) return Promise.reject(new ConfigApiError('SESSION_EXPIRED','SESSION_EXPIRED',401))
    if (Date.now() >= this.leaseExpiresAt) this.notify({type:'connection-lost',reason:'service'})
    const epoch = this.sessionEpoch, csrf = this.csrf, controller = new AbortController()
    this.renewalAbort = controller
    let timer: ReturnType<typeof setTimeout>
    const operation = (async () => {
      // Bound the complete reply, including a stalled body, and ignore late responses.
      const data = await Promise.race([
        (async () => {
          const response = await fetch(`${this.baseRoute}/session/continue`, {method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal,headers:{Accept:'application/json','Content-Type':'application/json','X-CSRF-Token':csrf},body:'{}'})
          if (controller.signal.aborted || this.disposed || epoch !== this.sessionEpoch) throw new ConfigApiError('NETWORK_ERROR','NETWORK_ERROR')
          if (response.status === 401 || response.status === 403) { this.continuable = false; clearTimeout(this.renewalTimer); throw new ConfigApiError('SESSION_EXPIRED','SESSION_EXPIRED',401) }
          if (!response.ok) throw new ConfigApiError('NETWORK_ERROR','NETWORK_ERROR')
          return response.json()
        })(),
        new Promise<never>((_,reject) => { timer = setTimeout(() => { controller.abort(); reject(new ConfigApiError('NETWORK_ERROR','NETWORK_ERROR')) },10000) }),
      ])
      if (this.disposed || epoch !== this.sessionEpoch) throw new ConfigApiError('NETWORK_ERROR','NETWORK_ERROR')
      if ((data.entry === 'apiDevices') !== (this.baseRoute === '/api/device-authorization') || data.authenticated !== true || data.csrfToken !== csrf || !Number.isFinite(data.expiresAt) || data.expiresAt <= Date.now()) throw new ConfigApiError('NETWORK_ERROR','NETWORK_ERROR')
      this.leaseExpiresAt = data.expiresAt
      this.scheduleRenewal(data.expiresAt)
    })().finally(() => { clearTimeout(timer); if (this.renewalAbort === controller) this.renewalAbort = undefined; if (this.continuation === operation) this.continuation = undefined })
    this.continuation = operation
    return operation
  }
  private disposed = false
  private sessionEpoch = 0
  private streamStops = new Set<() => void>()
  private reconnectors = new Set<() => void>()
  private async request(path: string, method = 'GET', body?: unknown, recovered = false, signal?: AbortSignal): Promise<any> {
    const owned = signal ? undefined : new AbortController()
    if (owned) { signal = owned.signal; this.boundedRequests.add(owned) }
    try {
    const epoch = this.sessionEpoch
    const assertCurrent = () => { if (this.disposed || epoch !== this.sessionEpoch) throw new ConfigApiError(method === 'GET' ? 'NETWORK_ERROR' : 'OUTCOME_UNKNOWN','Connection changed before the reply was verified.') }
    let response: Response
    try {
      response = await fetch(`${this.baseRoute}${path}`, { method, credentials: 'same-origin', mode: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', signal, headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(method === 'GET' ? {} : { 'X-CSRF-Token': this.csrf }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
    } catch { assertCurrent(); throw new ConfigApiError('NETWORK_ERROR', '暂时无法连接配置服务，请确认 FastGoTo 正在运行。') }
    assertCurrent()
    if (signal?.aborted) throw new ConfigApiError('NETWORK_ERROR', '配置服务暂时不可用。')
    if (response.status === 401 && this.continuable && !recovered) {
      this.notify({type:'connection-lost',reason:'service'})
      await this.continueSession()
      this.notify({type:'connection-restored'})
      if (method === 'GET') return this.request(path,method,body,true,signal)
      // The original write may have reached the server. Never submit it twice.
      throw new ConfigApiError('OUTCOME_UNKNOWN','操作结果尚未确认，请先核对结果。')
    }
    if (response.status === 401) throw new ConfigApiError('SESSION_EXPIRED', '会话已失效，请从 FastGoTo 主程序重新打开此页面。', 401)
    let data: RawObject
    try { data = await response.json() } catch { throw new ConfigApiError('NETWORK_ERROR', '配置服务未返回有效响应。', response.status) }
    assertCurrent()
    if (signal?.aborted) throw new ConfigApiError('NETWORK_ERROR', '配置服务暂时不可用。')
    if (!response.ok) {
      const receivedCode = data.error?.code ?? data.code
      const rawCode = path.endsWith('/package') && receivedCode === 'EDITOR_UNAVAILABLE' ? 'SCRIPT_PACKAGE_UNAVAILABLE' : receivedCode
      const code = rawCode === 'TRUST_REVIEW_EXPIRED' ? 'TRUST_REVIEW_EXPIRED' : Object.hasOwn(backupMessages, rawCode) ? rawCode : rawCode === 'HOST_SESSION_EXPIRED' ? 'SESSION_EXPIRED' : rawCode === 'REVISION_CONFLICT' ? 'VERSION_CONFLICT' : ['INSTALL_REVIEW_CHANGED','INSTALL_RECEIPT_CHANGED'].includes(data.error?.code??data.code)?'INSTALL_REVIEW_CHANGED':(data.error?.code ?? data.code) === 'COMMIT_OUTCOME_UNKNOWN' ? 'OUTCOME_UNKNOWN' : response.status === 401 ? 'SESSION_EXPIRED' : response.status === 404 ? 'NOT_FOUND' : response.status === 409 ? 'VERSION_CONFLICT' : knownCodes.has(data.error?.code ?? data.code) ? (data.error?.code ?? data.code) : response.status === 403 ? 'FORBIDDEN' : response.status === 422 ? 'VALIDATION_ERROR' : 'UNKNOWN'
      const messages: Record<string, string> = { ...backupMessages, TRUST_REVIEW_EXPIRED:'trust.expired', INSTALL_REVIEW_CHANGED:'安装内容或安装记录已变化。请重新确认安装包，不要直接重复启用。', NOT_FOUND: '没有找到这个已登记脚本或配置项；不会自动创建任意 ID 的配置。', OUTCOME_UNKNOWN: '保存结果暂时无法确认。请重新载入后再编辑，不要重复提交。', SESSION_EXPIRED: '会话已失效，请从 FastGoTo 主程序重新打开此页面。', VERSION_CONFLICT: '配置已在别处更新，请重新载入最新版本。', EDITOR_UNAVAILABLE: '主程序选定的外部编辑器不可用，请回到主程序设置。', VALIDATION_ERROR: '配置未通过主程序验证。请检查字段类型、格式及范围。', FORBIDDEN: '当前会话没有执行此操作的权限。', NETWORK_ERROR: '配置服务暂时不可用。', UNKNOWN: '操作未完成，请重试。' }
      const packageMessage = packageErrorMessages[data.error?.message ?? data.message] ?? '主程序未能打开打包预览，请检查主程序状态后重试。'
      throw new ConfigApiError(rawCode === 'SCRIPT_PACKAGE_UNAVAILABLE' ? 'SCRIPT_PACKAGE_UNAVAILABLE' : code, rawCode === 'SCRIPT_PACKAGE_UNAVAILABLE' ? packageMessage : messages[code], response.status)
    }
    return data
    } finally { if (owned) this.boundedRequests.delete(owned) }
  }
  async getSession(): Promise<ConfigSession> {
    const epoch = ++this.sessionEpoch
    const data = await this.boundedRequest('/session')
    if ((data.entry === 'apiDevices') !== (this.baseRoute === '/api/device-authorization')) throw new ConfigApiError('SESSION_EXPIRED','Invalid session entry.',401)
    if (!data.authenticated) throw new ConfigApiError('SESSION_EXPIRED', '请从 FastGoTo 主程序重新打开此页面。', 401)
    if (this.disposed || epoch !== this.sessionEpoch) throw new ConfigApiError('NETWORK_ERROR','Obsolete session reply.')
    this.csrf = data.csrfToken ?? ''; this.continuable = data.continuation === true; this.windowManaged = data.windowManaged === true; this.leaseExpiresAt = Number(data.expiresAt); this.scheduleRenewal(Number(data.expiresAt))
    this.deviceAuthorization.saveLocalScopes = this.baseRoute === '/api/device-authorization' &&
      data.entry === 'apiDevices' && data.capabilities?.apiDeviceSingleSave === true
      ? async request => {
        const result = await this.boundedRequest('/devices/scopes', 'POST', request, false, 8500)
        if (result?.committed === false && result.replayed === false)
          return {status:'not-saved',operationId:request.operationId,id:request.id,revision:request.revision,apis:[...request.apis]}
        if (result?.committed !== true || result.replayed !== false)
          throw new ConfigApiError('OUTCOME_UNKNOWN','The save could not be verified.')
        const current = await this.deviceAuthorization.list()
        const device = current.devices.find(item => item.id === request.id)
        if (!device) throw new ConfigApiError('OUTCOME_UNKNOWN','The save could not be verified.')
        // The panel also requires the exact next device revision and requested permission set.
        return {status:'saved',operationId:request.operationId,device}
      } : undefined
    return { entry: data.entry === 'apiDevices' ? 'apiDevices' : undefined, windowManaged:this.windowManaged, openRequest:data.openRequest, locale: normalizeLocale(data.locale), initialReviewIds: Array.isArray(data.initialReviewIds) ? data.initialReviewIds.filter((value: unknown) => typeof value === 'string') : undefined, initialScriptId: typeof data.initialScriptId === 'string' ? data.initialScriptId : undefined, initialFieldKey: typeof data.initialScriptId === 'string' && typeof data.initialFieldKey === 'string' ? data.initialFieldKey : undefined, effectiveTheme: data.theme === 'dark' ? 'dark' : 'light', sessionId: String(data.sessionId ?? ''), expiresAt: data.expiresAt ?? '', environment: data.hostMode === 'synthetic' ? 'synthetic' : 'host', readOnly: data.readOnly === true || (this.baseRoute === '/api/device-authorization' ? data.capabilities?.apiDevices !== true : data.capabilities?.save === false), readOnlyReason: data.readOnlyReason, capabilities: data.capabilities }
  }
  async listScripts(query: string, cursor?: string, limit = 60): Promise<ScriptPage> {
    const params = new URLSearchParams({ query, limit: String(Math.min(limit, 100)) }); if (cursor) params.set('cursor', cursor)
    const data = await this.boundedRequest(`/scripts?${params}`)
    return { items: data.items.map(summary), nextCursor: data.nextCursor ?? null, total: data.total ?? data.items.length }
  }
  async getDetails(id: string) { return normalizeDetails(await this.boundedRequest(`/scripts/${encodeURIComponent(id)}`)) }
  async save(id: string, request: SaveRequest) {
    const changes = Object.entries(request.changes).filter(([, mutation]) => mutation.action !== 'unchanged').map(([key, mutation]) => mutation.action === 'set' ? { key, op: 'set', value: mutation.value, ...(mutation.yamlText === undefined ? {} : { yamlText: mutation.yamlText }) } : { key, op: 'reset' })
    const result = await this.request(`/scripts/${encodeURIComponent(id)}`, 'PUT', { revision: request.revision, changes, ...(request.state === undefined ? {} : { state: request.state }), ...(request.mainAlias === undefined ? {} : { mainAlias: request.mainAlias }), ...(request.childAliases === undefined ? {} : { childAliases: request.childAliases }) })
    return result.committed && result.requiresReload ? { committed: true, requiresReload: true, warnings: result.warnings } : { details: normalizeDetails(result.details ?? result), warnings: result.warnings }
  }
  async parseYaml(id: string, text: string, fieldKey: string) { return this.request(`/scripts/${encodeURIComponent(id)}/parse`, 'POST', { text, key: fieldKey }) }
  async saveYaml(id: string, text: string, revision: string, fieldKey: string) {
    const result = await this.request(`/scripts/${encodeURIComponent(id)}/yaml`, 'PUT', { text, revision, key: fieldKey })
    return result.committed && result.requiresReload ? { committed: true, requiresReload: true, warnings: result.warnings } : { details: normalizeDetails(result.details ?? result), warnings: result.warnings }
  }
  async openScriptFile(id: string) { return this.request(`/scripts/${encodeURIComponent(id)}/open-source`, 'POST', {}) }
  async openEditor(id: string, fieldKey?: string) { return this.request(`/scripts/${encodeURIComponent(id)}/open-editor`, 'POST', fieldKey ? { key: fieldKey } : {}) }
  async locate(locator: {id:string;idEncoding?:'uuid'|'base62'|'legacy';fieldKey?:string}) { const params=new URLSearchParams({id:locator.id}); if(locator.idEncoding)params.set('idEncoding',locator.idEncoding);if(locator.fieldKey)params.set('fieldKey',locator.fieldKey);const result=await this.boundedRequest('/locate?'+params);return {...result,script:summary(result.script)} }
  async pickPath(id:string,fieldKey:string,target?:ListPathPickerTarget) { return this.request(`/scripts/${encodeURIComponent(id)}/pick-path`,'POST',{key:fieldKey,...(target?{revision:target.revision,elementIndex:target.elementIndex,listLength:target.listLength}:{})}) }
  async approveScripts(requests: Array<{id: string; revision: string}>): Promise<void> { await this.request('/batch', 'POST', { requests: requests.map(request => ({...request, state: 'enabled', changes: []})) }) }
  async exportConfiguration(): Promise<ExportDocument> { return this.request('/export') }
  async previewImport(document: ExportDocument): Promise<ImportPreview> { return this.request('/import/preview', 'POST', document) }
  async applyImport(requests: ImportRequest[]): Promise<unknown> { return this.request('/batch', 'POST', { requests }) }
  async openScriptPackage(id: string) {
    const result = await this.boundedRequest(`/scripts/${encodeURIComponent(id)}/package`, 'POST', {}, false, 10000)
    if (result?.opened !== true || result?.manualPreviewRequired !== false) throw new ConfigApiError('SCRIPT_PACKAGE_UNAVAILABLE', '打包保存请求未被接受。')
    if (result.requestId !== undefined && (typeof result.requestId !== 'string' || !/^[a-f0-9]{32}$/.test(result.requestId))) throw new ConfigApiError('SCRIPT_PACKAGE_UNAVAILABLE', 'package.unknown')
    return { opened: true, manualPreviewRequired: false, ...(result.requestId ? {requestId: result.requestId} : {}) }
  }
  async getScriptPackageStatus(id: string, requestId: string): Promise<ScriptPackageStatus> {
    const result = await this.boundedRequest(`/scripts/${encodeURIComponent(id)}/package`, 'POST', {requestId}, false, 10000)
    if (!['pending', 'saved', 'cancelled', 'failed'].includes(result?.status) || !Array.isArray(result.issues) || result.issues.length > 10 || result.issues.some((issue: any) => !issue || !['sensitive-content', 'privacy-scan-incomplete', 'dependency-unresolved'].includes(issue.kind) || typeof issue.path !== 'string' || issue.path.length > 240 || /[\\:\x00-\x1f\x7f]/.test(issue.path) || issue.path.split('/').some((part: string) => !part || part === '.' || part === '..') || !Number.isSafeInteger(issue.line) || issue.line < 0 || issue.line > 2000000)) throw new ConfigApiError('SCRIPT_PACKAGE_UNAVAILABLE', 'package.unknown')
    return {status: result.status, issues: result.issues.map(({kind, path, line}: ScriptPackageStatus['issues'][number]) => ({kind, path, line}))}
  }
  private async boundedRequest(path: string, method = 'GET', body?: unknown, native = false, timeout?: number): Promise<any> {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    this.boundedRequests.add(controller)
    if (native) this.nativeBackupRequests.add(controller)
    try {
      if (this.disposed) throw new ConfigApiError('NETWORK_ERROR', 'NETWORK_ERROR')
      return await Promise.race([
        this.request(path, method, body, false, controller.signal),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener('abort', () => reject(new ConfigApiError('NETWORK_ERROR', '配置服务暂时不可用。')), { once: true })
          // The native transport has a 45-second deadline. Allow its reply to arrive, but bound stalled response bodies too.
          timer = setTimeout(() => controller.abort(), timeout ?? (method === 'GET' ? 10000 : 50000))
        }),
      ])
    } catch (error) {
      if (native && error instanceof ConfigApiError && error.code === 'NETWORK_ERROR') throw new ConfigApiError('OUTCOME_UNKNOWN', '原生窗口操作结果尚未确认，请重新读取备份状态。')
      throw error
    } finally { clearTimeout(timer); this.boundedRequests.delete(controller); this.nativeBackupRequests.delete(controller) }
  }
  cancelBackupDialogRequest() { for (const controller of this.nativeBackupRequests) controller.abort() }
  async getBackupStatus() { return normalizeBackupStatus(await this.boundedRequest('/backup/status')) }
  async stageBackupDirectory(): Promise<{ cancelled: true } | { cancelled: false; directoryDraftId: string; directoryPath: string }> {
    const data = await this.boundedRequest('/backup/directory-draft', 'POST', {}, true)
    if (data.cancelled === true) return { cancelled: true }
    if (data.cancelled !== false || typeof data.directoryDraftId !== 'string' || !/^[0-9a-f-]{36}$/.test(data.directoryDraftId) || typeof data.directoryPath !== 'string' || !data.directoryPath || data.directoryPath.length > 32000 || /[\u0000-\u001f\u007f-\u009f]/.test(data.directoryPath)) throw new ConfigApiError('BACKUP_INVALID', '备份目录选择结果无效。')
    return { cancelled: false, directoryDraftId: data.directoryDraftId, directoryPath: data.directoryPath }
  }
  async saveBackupDirectory(directoryDraftId: string): Promise<{ saved: true; status: BackupStatus }> {
    const data = await this.boundedRequest('/backup/settings', 'POST', { directoryDraftId }, true)
    if (data.saved !== true) throw new ConfigApiError('OUTCOME_UNKNOWN', '备份目录是否保存尚未确认。请重新打开弹窗核对。')
    return { saved: true, status: normalizeBackupStatus(data.status) }
  }
  async pickBackupDirectory() { const data = await this.boundedRequest('/backup/directory', 'POST', {}, true); const status = normalizeBackupStatus(data.status); return { cancelled: data.cancelled === true, directorySelected: status.directorySelected, status } }
  async unlockBackup() { const data = await this.boundedRequest('/backup/unlock', 'POST', {}, true); const status = normalizeBackupStatus(data.status); return { cancelled: data.cancelled === true, state: status.state, status } }
  async manageBackupPassword() { const data = await this.boundedRequest('/backup/password', 'POST', {}, true); const status = normalizeBackupStatus(data.status); return { cancelled: data.cancelled === true, state: status.state, status } }
  async runBackup() { const data = await this.boundedRequest('/backup/run', 'POST', {}); return { ...normalizeBackupStatus(data), saved: data.saved === true } }
  async previewBackup() { return normalizeBackupPreview(await this.boundedRequest('/backup/preview', 'POST', {}, true)) }
  async confirmBackup(previewId: string): Promise<BackupConfirmResult> {
    let data: RawObject
    try { data = await this.boundedRequest('/backup/confirm', 'POST', { previewId, confirmed: true }) }
    catch (error) { if (error instanceof ConfigApiError && error.code === 'NETWORK_ERROR') throw new ConfigApiError('OUTCOME_UNKNOWN', '恢复结果尚未确认，请重新载入，不要重复提交。'); throw error }
    if (data.committed !== true || !Number.isSafeInteger(data.restored) || data.restored < 0 || !Number.isSafeInteger(data.retained) || data.retained < 0) throw new ConfigApiError('OUTCOME_UNKNOWN', '恢复结果尚未确认，请重新载入，不要重复提交。')
    return { committed: true, restored: Number(data.restored), retained: Number(data.retained), warnings: Array.isArray(data.warnings) ? data.warnings.filter((value: unknown) => typeof value === 'string') : [] }
  }
  async cancelBackup(previewId: string): Promise<{ cancelled: true }> { await this.boundedRequest('/backup/cancel', 'POST', { previewId }); return { cancelled: true } }
  async resolveBackup(previewId: string): Promise<BackupResolveResult> {
    const data = await this.boundedRequest('/backup/resolve', 'POST', { previewId })
    if (data.status === 'committed' && data.result?.committed === true && Number.isSafeInteger(data.result.restored) && data.result.restored >= 0 && Number.isSafeInteger(data.result.retained) && data.result.retained >= 0) return { status: 'committed', result: { committed: true, restored: data.result.restored, retained: data.result.retained, warnings: Array.isArray(data.result.warnings) ? data.result.warnings.filter((value: unknown) => typeof value === 'string') : [] } }
    return { status: data.status === 'not-committed' ? 'not-committed' : 'unknown' }
  }
  reconnectEvents() { for (const reconnect of this.reconnectors) reconnect() }
  subscribe(listener: (event: HostEvent) => void): () => void {
    this.lifecycle.add(listener)
    let active = true, terminal = false, connecting = false, failed = false, retryDelay = 1000
    let controller: AbortController | undefined, cancelReader: (() => void) | undefined
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      active = false; clearTimeout(retryTimer); controller?.abort(); cancelReader?.()
      this.lifecycle.delete(listener); this.streamStops.delete(stop); this.reconnectors.delete(reconnect)
    }
    const reconnect = () => {
      if (!active || terminal || this.disposed || connecting) return
      failed = true; clearTimeout(retryTimer); controller?.abort(); cancelReader?.(); void connect()
    }
    const connect = async () => {
      if (!active || terminal || this.disposed || connecting) return
      const owned = new AbortController(); controller = owned; connecting = true
      let connectTimer: ReturnType<typeof setTimeout> | undefined, rejectRead: (() => void) | undefined
      const aborted = () => { clearTimeout(connectTimer); rejectRead?.() }
      owned.signal.addEventListener('abort',aborted)
      const current = () => active && !this.disposed && controller === owned
      const deliver = (event: HostEvent) => { if (current()) { if (event.type === 'session-expired') terminal = true; this.noteConnection(event); listener(event) } }
      const recoverStream = async () => {
        if (!this.continuable) { deliver({type:'session-expired'}); return }
        deliver({type:'connection-lost',reason:'service'})
        try { await this.continueSession() } catch (error) { if (error instanceof ConfigApiError && error.code === 'SESSION_EXPIRED') deliver({type:'session-expired'}) }
      }
      if (failed) deliver({ type: 'connection-retrying' })
      let opened = false, reader: ReadableStreamDefaultReader<Uint8Array> | undefined
      connectTimer = setTimeout(() => owned.abort(), 10000)
      try {
        const response = await fetch(`${this.baseRoute}/events`, { credentials: 'same-origin', mode: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', headers: { Accept: 'text/event-stream' }, signal: owned.signal })
        clearTimeout(connectTimer)
        if (!current()) return
        if (owned.signal.aborted) throw new Error('events timeout')
        if (response.status === 401) {
          if (!this.continuable) { deliver({type:'session-expired'}); return }
          deliver({type:'connection-lost',reason:'service'})
          try { await this.continueSession() } catch (error) { if (error instanceof ConfigApiError && error.code === 'SESSION_EXPIRED') deliver({type:'session-expired'}) }
          return
        }
        if (!response.ok || !response.body) throw new Error('events unavailable')
        opened = true; connecting = false
        reader = response.body.getReader(); cancelReader = () => { void reader?.cancel().catch(() => {}) }
        if (failed) { failed = false; deliver({ type: 'connection-restored' }) }
        const decoder = new TextDecoder(); let pending = ''
        while (current()) {
          const { done, value } = await Promise.race([reader.read(),new Promise<never>((_,reject)=>{rejectRead=()=>reject(new Error('events aborted'));connectTimer=setTimeout(()=>{owned.abort();reject(new Error('events heartbeat timeout'))},45000)})]); clearTimeout(connectTimer);rejectRead=undefined
          if (!current()) return
          if (done) break
          retryDelay = 1000
          pending += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
          let boundary: number
          while ((boundary = pending.indexOf('\n\n')) >= 0) {
            if (!current()) return
            const frame = pending.slice(0, boundary); pending = pending.slice(boundary + 2)
            const eventName = frame.split('\n').find(line => line.startsWith('event:'))?.slice(6).trim()
            if (eventName === 'session-expired') { await recoverStream(); return }
            const data = frame.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')
            if (!data) continue
            let event: RawObject
            try { event = JSON.parse(data) } catch { continue }
            if (event.type === 'backup-status') { try { deliver({ type: 'backup-status', status: normalizeBackupStatus(event.status) }) } catch { /* Ignore malformed event; never expose its raw contents. */ } }
            if (event.type === 'open-request' && typeof event.requestId === 'string') deliver({type:'open-request',request:{requestId:event.requestId,...(event.entry==='apiDevices'?{entry:'apiDevices' as const}:{}),...(event.nativeRecovery===true?{nativeRecovery:true}:{}),...(typeof event.id==='string'?{id:event.id}:{}),...(typeof event.fieldKey==='string'?{fieldKey:event.fieldKey}:{}),...(Array.isArray(event.reviewIds)?{reviewIds:event.reviewIds.filter((id:unknown)=>typeof id==='string')}:{})}})
            if (event.type === 'locale') deliver({type:'locale',locale:normalizeLocale(event.locale)})
            if (event.type === 'theme' && ['dark', 'light'].includes(event.theme ?? event.effectiveTheme)) deliver({ type: 'theme', effectiveTheme: event.theme ?? event.effectiveTheme })
            if (event.type === 'editor-status' && typeof event.id==='string' && typeof event.key==='string') deliver({type:'editor-status',id:event.id,fieldKey:event.key,valid:event.valid===true,message:event.valid?'外部编辑器配置已保存。':'外部文件未保存生效，请检查格式或重新载入最新版本。'})
            if (event.type === 'pending-review' && Array.isArray(event.ids)) deliver({ type: 'pending-review', ids: event.ids.filter((id: unknown) => typeof id === 'string') })
            if (event.type === 'session-expired') { await recoverStream(); return }
            if (event.type === 'changed') deliver({ type: 'configuration-changed', ids: event.ids ?? [event.id], revision: event.revision })
          }
          if (pending.length > 65536) throw new Error('event frame too large')
        }
      } catch { /* HTTP failures, timeout, EOF and transport loss share the bounded retry path. */ }
      finally {
        clearTimeout(connectTimer);owned.signal.removeEventListener('abort',aborted)
        if (reader) { void reader.cancel().catch(() => {}) }
        if (current()) {
          clearTimeout(connectTimer); connecting = false; cancelReader = undefined
          if (!terminal) {
            failed = true; deliver({ type: 'connection-lost', reason: opened ? 'events' : 'service' })
            if (current()) { retryTimer = setTimeout(() => void connect(), retryDelay); retryDelay = Math.min(retryDelay * 2, 30000) }
          }
        }
      }
    }
    this.streamStops.add(stop); this.reconnectors.add(reconnect)
    if (!this.disposed) void connect()
    return stop
  }
  dispose() {
    if (this.disposed) return
    // Send the captured cancellation before disposal clears CSRF or aborts ordinary requests.
    const id = this.activeLinkId; this.activeLinkId = ''
    if (id && this.csrf && this.baseRoute === '/api/device-authorization') void fetch(`${this.baseRoute}/devices/link`, {
      method:'POST',keepalive:true,credentials:'same-origin',mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
      headers:{'Content-Type':'application/json','X-CSRF-Token':this.csrf},body:JSON.stringify({action:'cancel',id}),
    }).catch(() => {})
    window.removeEventListener('pageshow',this.wake);window.removeEventListener('focus',this.wake);document.removeEventListener('visibilitychange',this.wake);window.removeEventListener('pagehide',this.pageHide)
    this.disposed = true; clearTimeout(this.renewalTimer); this.renewalAbort?.abort(); for (const controller of [...this.boundedRequests,...this.nativeBackupRequests]) controller.abort(); this.lifecycle.clear(); this.csrf = ''; for (const stop of [...this.streamStops]) stop(); this.reconnectors.clear() }
}
