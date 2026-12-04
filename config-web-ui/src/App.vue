<script setup lang="ts">
import { createConfigI18n, provideConfigI18n, supportedLocales } from './i18n'
const i18n = provideConfigI18n(createConfigI18n())
const { t, ui, locale, elementPlusLocale } = i18n
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, triggerRef, watch } from 'vue'
import { ElConfigProvider, ElAlert, ElButton, ElDialog, ElTag, ElInput, ElSwitch, ElTooltip } from 'element-plus'
import type { ConfigurationOpenRequest, ConfigApi, ConfigSession, HostEvent, ScriptDetails, ScriptSummary, ScriptPackageStatus } from './api/contract'
import { ConfigApiError, isSecret } from './api/contract'
import { changeScalar, clearSecretDrafts, createDrafts, createSaveRequest, draftIsMissing, hasChanges, hasErrors, type Drafts } from './state/draft'
import ScriptList from './components/ScriptList.vue'
import ConnectionNotice from './components/ConnectionNotice.vue'
import StartupLoading from './components/StartupLoading.vue'
import { useConnectionNotice } from './state/connection-notice'
import fastgotoLogo from './assets/fastgoto.svg'
import FieldEditor from './components/FieldEditor.vue'
import type { ListPathPickerRequest } from './state/path-picker'
import BackupPanel from './components/BackupPanel.vue'
import {readLocator} from './state/locator'
import { mergePresentation } from './state/presentation'
import { fieldIsMissing } from './state/presence'
import ChildAliases from './components/ChildAliases.vue'
import { childAliasPatches, createChildAliasDrafts, hasChildAliasChanges, type ChildAliasDraft } from './state/child-aliases'
const props = defineProps<{ api: ConfigApi }>()
const session = shallowRef<ConfigSession | null>(null)
const editorPanel = ref<HTMLElement>()
const fieldEditors = ref<Array<InstanceType<typeof FieldEditor>>>([])
const scriptListRef = ref<InstanceType<typeof ScriptList>>()
let initialSearchFocusPending = true
let lastOpenRequest = '', queuedOpenRequest: ConfigurationOpenRequest | undefined
function openRequested(request?: ConfigurationOpenRequest) {
  if (!request || !alive || expired.value || request.requestId === lastOpenRequest) return
  if (saving.value || backupBusy.value) { queuedOpenRequest = request; return }
  if (request.nativeRecovery === true) { lastOpenRequest=request.requestId; requestBackupRestore(); return }
  if (request.id === selectedId.value) { lastOpenRequest=request.requestId; if (request.fieldKey) void focusField(request.fieldKey); return }
  if (!request.id && !request.reviewIds?.length) { lastOpenRequest=request.requestId; scriptListRef.value?.focusSearch(); return }
  const sequence = ++locatorSequence
  void (async () => {
      try {
        if (request.reviewIds?.length) await showPendingReview(request.reviewIds)
        if (!request.id || !alive || expired.value || sequence !== locatorSequence) return
        const located = await props.api.locate({id:request.id,...(request.fieldKey?{fieldKey:request.fieldKey}:{})})
        if (!alive || expired.value || sequence !== locatorSequence) return
        if (!items.value.some(item=>item.id===located.id)) items.value=[...items.value,located.script]
        lastOpenRequest = request.requestId
        // A draft may have been edited while the locator request was in flight.
        guard(() => { if (!alive || expired.value || sequence!==locatorSequence) return; void (async()=>{
          await loadDetails(located.id)
          if (alive && !expired.value && sequence===locatorSequence && selectedId.value===located.id && located.fieldKey) await focusField(located.fieldKey)
        })() })
      } catch (error) { if (alive && sequence===locatorSequence) operationError.value=message(error) }
  })()
}
const backupPanel = ref<InstanceType<typeof BackupPanel>>()
const backupBusy = ref(false)
let initialFieldFocus = ''
const initializing = ref(true); const expired = ref(false); const rootError = ref(''); const connectionLost = ref(false)
const reconnecting = ref(false), connectionError = ref('connection.eventsLost')
const showConnectionNotice = useConnectionNotice(() => connectionLost.value, () => expired.value)
let connectionEpoch = 0, eventEpoch = 0, alive = true
let connectionCheckTimer: ReturnType<typeof setTimeout> | undefined
let connectionRetryTimer: ReturnType<typeof setTimeout> | undefined, connectionRetryDelay = 1000
const savedDetails = new Map<string, ScriptDetails>()
function revisionNumber(value?: string) { const match = /^(?:r)?(\d+)/.exec(value ?? ''); return match ? Number(match[1]) : undefined }
function isOlder(incoming?: string, saved?: string) { const a = revisionNumber(incoming), b = revisionNumber(saved); return a !== undefined && b !== undefined && a < b }
function currentDetails(value: ScriptDetails) { const saved = savedDetails.get(value.id); const known = details.value?.id === value.id && (!saved || isOlder(saved.revision, details.value.revision)) ? details.value : saved; return known && isOlder(value.revision, known.revision) ? known : value }
function rememberDetails(value: ScriptDetails) { const verified = currentDetails(value); savedDetails.set(verified.id, verified); return verified }
function currentSummary(value: ScriptSummary): ScriptSummary { const saved = savedDetails.get(value.id); return saved && (!value.revision || isOlder(value.revision, saved.revision)) ? { ...value, state: saved.state, configurationState: saved.configurationState, missingRequiredFields: saved.missingRequiredFields, revision: saved.revision, mainCommand: saved.mainCommand } : value }
function acceptSaved(value: ScriptDetails, previousId = value.id) { savedDetails.set(value.id, value); ++listSequence; ++detailSequence; listLoading.value = false; items.value = items.value.map(item => item.id === value.id || item.id === previousId ? { ...item, ...value } : item) }
const items = shallowRef<ScriptSummary[]>([]); const query = ref(''); const listLoading = ref(false); const listError = ref(''); const cursor = ref<string | null>(null); const total = ref(0)
const details = shallowRef<ScriptDetails | null>(null); const drafts = ref<Drafts>({}); const selectedId = ref<string | null>(null); const detailLoading = ref(false); const detailError = ref('')
const displayedItems = computed(() => items.value.map(item => {
  const verified = details.value
  return verified && verified.id === selectedId.value && item.id === verified.id && item.state !== 'conflict'
    ? { ...item, state: verified.state }
    : item
}))
const childAliasDrafts = ref<ChildAliasDraft[]>([])
const mainAlias = ref(''); const authorization = ref('')
const requiresReload = ref(false); const commitUncertain = ref(false)
const reviewVisible = ref(false); const reviewLoading = ref(false); const reviewRecords = shallowRef<ScriptDetails[]>([]); const reviewSelected = ref<string[]>([]); const reviewError = ref(''); const reviewSaving = ref(false)
const reviewIdsSeen = new Set<string>()
const pickerOpening=ref(false)
let reviewSequence=0;let reviewQueue:string[]=[]
let locatorSequence=0;let activeLocatorHref=window.location.href
let localeEpoch = 0
const presentationConflict = ref(false)
const sourceOpening = ref(false), sourceError = ref('')
const saving = ref(false); const editorOpening = ref(false); const packageOpening = ref(false); const conflict = ref(false); const status = ref(''); const operationError = ref(''); const confirmDiscard = ref(false)
const packageNotice = ref<{type: 'info' | 'success' | 'error' | 'warning'; message: string} | null>(null)
const packageIssues = ref<ScriptPackageStatus['issues']>([])
let packageEpoch = 0, packageTimer: ReturnType<typeof setTimeout> | undefined, finishPackageWait: (() => void) | undefined
function resetPackage() { ++packageEpoch; clearTimeout(packageTimer); finishPackageWait?.(); finishPackageWait = undefined; packageOpening.value = false; packageNotice.value = null; packageIssues.value = [] }
watch([() => details.value?.id, () => session.value?.sessionId], resetPackage)
onBeforeUnmount(resetPackage)
const confirmedSaved = ref(false)
const secretSnapshotKnown = ref(false)
const dirty = computed(() => hasChanges(drafts.value, details.value ?? undefined) || hasChildAliasChanges(childAliasDrafts.value) || mainAlias.value !== (details.value?.mainAlias ?? '') || (!!authorization.value && authorization.value !== details.value?.state)); const invalid = computed(() => hasErrors(drafts.value))
const supportsAliases = computed(() => ['cmd', 'input'].includes(details.value?.relativePath?.split('/')[0] ?? details.value?.category ?? ''))
const missingRequired = computed(() => details.value?.fields.filter(field => field.required && draftIsMissing(field, drafts.value[field.key])) ?? [])
const savedMissingRequired = computed(() => details.value?.fields.filter(field => field.required && fieldIsMissing(field)) ?? [])
const savedNeedsConfiguration = computed(() => details.value?.configurationState === 'needs-configuration' || savedMissingRequired.value.length > 0)
const configurationActionDisabled = computed(() => expired.value || connectionLost.value || reconnecting.value || saving.value || backupBusy.value || requiresReload.value || !!session.value?.readOnly || !!details.value?.readOnlyReason)
const disabled = computed(() => configurationActionDisabled.value === true)
const saveDisabled = computed(() => !details.value || !dirty.value || invalid.value || disabled.value || conflict.value)
const saveDisabledReason = computed(() => {
  if (!saveDisabled.value) return ''
  if (saving.value) return t('正在保存…')
  if (expired.value) return t('会话已失效，请从 FastGoTo 主程序重新打开此页面。')
  if (connectionLost.value || reconnecting.value) return t(reconnecting.value ? 'connection.reconnecting' : connectionError.value)
  if (backupBusy.value) return t('正在备份或恢复，请稍后保存')
  if (requiresReload.value) return t(commitUncertain.value ? '保存结果尚未确认，请重新载入' : '配置已保存，需要重新载入')
  if (!details.value) return t('从左侧选择一个脚本，调整它的配置。')
  if (session.value?.readOnly || details.value.readOnlyReason) return details.value.readOnlyReason ? ui(details.value.readOnlyReason) : t('当前为只读模式')
  if (invalid.value) return t('请先修正无效内容')
  if (conflict.value) return t('配置版本已变化')
  if (operationError.value) return ui(operationError.value)
  return t(confirmedSaved.value ? '已保存，无需重复保存' : '没有未保存的修改')
})
const packageAvailable = computed(() => details.value?.sourceKind === 'private' && details.value.canExportScriptPackage === true && session.value?.capabilities?.scriptPackage === true && typeof props.api.openScriptPackage === 'function')
const packageDisabled = computed(() => disabled.value || packageOpening.value || details.value?.state === 'conflict')
let pendingSaveEvent: string | null = null
let listSequence = 0; let detailSequence = 0; let searchTimer: ReturnType<typeof setTimeout>; let unsubscribe: (() => void) | undefined; let pendingAction: (() => void) | undefined
function setTheme(theme: 'light' | 'dark') { document.documentElement.dataset.theme = theme; document.documentElement.classList.toggle('dark', theme === 'dark'); document.documentElement.style.colorScheme = theme }
function expire() { clearTimeout(connectionRetryTimer); clearTimeout(connectionCheckTimer); ++connectionEpoch; ++eventEpoch; reconnecting.value = false; ++reviewSequence;reviewQueue=[];reviewSelected.value=[];reviewRecords.value=[];reviewVisible.value=false;reviewLoading.value=false; expired.value = true; clearSecretDrafts(details.value, drafts.value); unsubscribe?.(); unsubscribe = undefined }
function subscribeEvents() {
  const epoch = ++eventEpoch
  unsubscribe?.()
  unsubscribe = props.api.subscribe(event => { if (alive && epoch === eventEpoch && !expired.value) onHostEvent(event) })
}
function retryConnectionCheck() {
  clearTimeout(connectionRetryTimer)
  connectionRetryTimer = setTimeout(() => { if (alive && connectionLost.value && !expired.value && !reconnecting.value) reconnect() }, connectionRetryDelay)
  connectionRetryDelay = Math.min(30000, connectionRetryDelay * 2)
}
async function checkReconnectedSession() {
  const epoch = ++connectionEpoch, selected = details.value, id = selectedId.value
  const current = () => alive && !expired.value && epoch === connectionEpoch
  reconnecting.value = true
  clearTimeout(connectionCheckTimer)
  connectionCheckTimer = setTimeout(() => {
    if (current()) { ++connectionEpoch; reconnecting.value = false; connectionLost.value = true; connectionError.value = 'connection.serviceUnavailable'; retryConnectionCheck() }
  }, 10000)
  try {
    const next = await props.api.getSession()
    if (!current()) return
    session.value = next; setTheme(next.effectiveTheme); i18n.setHostLocale(next.locale)
    if (selected && id) {
      const incoming = currentDetails(await props.api.getDetails(id))
      if (!current()) return
      // Check missed revisions without replacing either the saved baseline or any draft.
      if (details.value === selected && selectedId.value === id && incoming.revision !== selected.revision) {
        if (dirty.value) { conflict.value = true; presentationConflict.value = false }
        else { details.value = rememberDetails(incoming); secretSnapshotKnown.value = true; drafts.value = createDrafts(incoming); resetMetadata(incoming) }
      }
    }
    if (!current()) return
    connectionLost.value = false; connectionError.value = ''
    connectionRetryDelay = 1000; clearTimeout(connectionRetryTimer)
    void loadList(false)
    openRequested(next.openRequest)
  } catch (error) {
    if (!current()) return
    if (error instanceof ConfigApiError && error.code === 'SESSION_EXPIRED') expire()
    else { connectionLost.value = true; connectionError.value = 'connection.serviceUnavailable'; retryConnectionCheck() }
  } finally { if (current()) { clearTimeout(connectionCheckTimer); reconnecting.value = false } }
}
function reconnect() {
  if (reconnecting.value || expired.value || !alive) return
  clearTimeout(connectionRetryTimer)
  reconnecting.value = true
  if (props.api.reconnectEvents) props.api.reconnectEvents()
  else { subscribeEvents(); void checkReconnectedSession() }
}
function message(error: unknown): string {
  if (error instanceof ConfigApiError) {
    if (error.code === 'SESSION_EXPIRED') expire()
    if (error.code === 'OUTCOME_UNKNOWN') { commitUncertain.value = true; requiresReload.value = true; clearSecretDrafts(details.value, drafts.value) }
    if (error.code === 'VERSION_CONFLICT') { conflict.value = true; clearSecretDrafts(details.value, drafts.value) }
    return error.message
  }
  return '操作未完成，请稍后重试。'
}
async function initialize() {
  initializing.value = true; rootError.value = ''; expired.value = false
  try {
    const initialSession = await props.api.getSession(); if (!alive) return
    lastOpenRequest = initialSession.openRequest?.nativeRecovery ? '' : initialSession.openRequest?.requestId ?? ''
    session.value = initialSession; setTheme(session.value.effectiveTheme); i18n.setHostLocale(session.value.locale)
    subscribeEvents(); connectionLost.value = false
    await loadList(false)
    if (!selectedId.value) await applyLocator(true)
    if (session.value?.initialReviewIds?.length) await showPendingReview(session.value.initialReviewIds)
    if (initialSession.openRequest?.nativeRecovery) { await nextTick(); openRequested(initialSession.openRequest) }
  } catch (error) { rootError.value = message(error) }
  finally { initializing.value = false
    if (initialFieldFocus && alive && !expired.value) {
      const field = initialFieldFocus; initialFieldFocus = ''; initialSearchFocusPending = false
      await focusField(field)
    }
    if (!rootError.value && initialSearchFocusPending) {
      await nextTick()
      if (alive && initialSearchFocusPending && scriptListRef.value) {
        initialSearchFocusPending = false
        scriptListRef.value.focusSearch()
      }
    }
  }
}
async function loadList(append: boolean) {
  const sequence = ++listSequence; listLoading.value = true; listError.value = ''
  try {
    const page = await props.api.listScripts(query.value, append ? cursor.value ?? undefined : undefined, 60)
    if (sequence !== listSequence || expired.value) return
    const incoming = page.items.map(currentSummary)
    items.value = append ? [...items.value, ...incoming.filter(item => !items.value.some(existing => existing.id === item.id))] : incoming
    total.value = page.total; cursor.value = page.nextCursor
  } catch (error) { if (sequence === listSequence) listError.value = message(error) }
  finally { if (sequence === listSequence) listLoading.value = false }
}
function search(value: string) { query.value = value; clearTimeout(searchTimer); ++listSequence; listLoading.value = true; searchTimer = setTimeout(() => void loadList(false), 200) }
async function loadDetails(id: string) {
  confirmedSaved.value = false; secretSnapshotKnown.value = false
  const sequence = ++detailSequence; detailLoading.value = true; detailError.value = ''; operationError.value = ''; status.value = ''; conflict.value = false; presentationConflict.value = false; requiresReload.value = false; commitUncertain.value = false
  clearSecretDrafts(details.value, drafts.value); details.value = null; drafts.value = {}; childAliasDrafts.value = []; mainAlias.value = ''; authorization.value = ''; selectedId.value = id
  try { const value = currentDetails(await props.api.getDetails(id)); if (sequence !== detailSequence || expired.value) return; selectedId.value = value.id; if (value.id !== id) items.value = items.value.map(item => item.id === id ? { ...item, ...value } : item); details.value = rememberDetails(value); secretSnapshotKnown.value = true; drafts.value = createDrafts(value); resetMetadata(value); if (value.isNewConfiguration === false) confirmedSaved.value = true }
  catch (error) { if (sequence === detailSequence) detailError.value = message(error) }
  finally { if (sequence === detailSequence) detailLoading.value = false }
}
async function applyLocator(initial=false) {
  const sequence=++locatorSequence
  try {
    const locator=readLocator(window.location.href,initial?session.value?.initialScriptId:undefined,initial?session.value?.initialFieldKey:undefined)
    if(!locator)return
    const result=await props.api.locate(locator)
    if(sequence!==locatorSequence||expired.value)return
    if(!items.value.some(item=>item.id===result.id))items.value=[...items.value,result.script]
    await loadDetails(result.id)
    if(sequence!==locatorSequence||selectedId.value!==result.id||!details.value)return
    activeLocatorHref=window.location.href
    if (result.fieldKey && initializing.value) initialFieldFocus = result.fieldKey
    else if (result.fieldKey) await focusField(result.fieldKey)
  }catch(error){if(sequence!==locatorSequence)return;clearSecretDrafts(details.value,drafts.value);details.value=null;drafts.value={};selectedId.value=null;detailError.value=error instanceof ConfigApiError?message(error):'定位参数无效；请使用已登记脚本 ID 和配置项名称。'}
}
async function focusField(fieldKey: string) {
  await nextTick()
  const field = [...(editorPanel.value?.querySelectorAll<HTMLElement>('[data-field]') ?? [])].find(element => element.dataset.field === fieldKey)
  field?.scrollIntoView?.({ block: 'center' })
  ;(field?.querySelector<HTMLElement>('input:not(:disabled):not([aria-hidden="true"]),textarea:not(:disabled),select:not(:disabled)') ?? field?.querySelector<HTMLElement>('button:not(:disabled)') ?? field)?.focus({ preventScroll: true })
}
async function locateMissingField(fieldKey: string) {
  const selected = details.value
  if (!selected || expired.value || !selected.fields.some(field => field.key === fieldKey && field.required)) return
  const sequence = ++locatorSequence
  try {
    const result = await props.api.locate({ id: selected.id, fieldKey })
    if (sequence !== locatorSequence || expired.value || details.value !== selected || result.id !== selected.id || result.fieldKey !== fieldKey) return
    await focusField(fieldKey)
  } catch (error) { if (sequence === locatorSequence && details.value === selected) operationError.value = message(error) }
}
function locationChanged(){const next=window.location.href;if(dirty.value){window.history.replaceState(null,'',activeLocatorHref);guard(()=>{window.history.replaceState(null,'',next);void applyLocator()})}else void applyLocator()}
async function pickPath(fieldKey:string,listRequest?:ListPathPickerRequest){
  if(!details.value||disabled.value||pickerOpening.value||listRequest&&!listRequest.isCurrent())return
  const selected=details.value,id=selected.id,revision=selected.revision,draft=drafts.value[fieldKey],beforeValue=draft?.value,beforeMode=draft?.mode
  const field=selected.fields.find(item=>item.key===fieldKey)
  const kind=listRequest&&field?/^list<(dir|file)>$/.exec(field.declaredType??field.type)?.[1]:field?.type
  if(!field||!['dir','file'].includes(kind??''))return
  const current=()=>!expired.value&&!disabled.value&&!conflict.value&&details.value===selected&&details.value.revision===revision&&drafts.value[fieldKey]===draft&&draft?.value===beforeValue&&draft?.mode===beforeMode&&(!listRequest||listRequest.isCurrent())
  pickerOpening.value=true;operationError.value=''
  try{
    if(!current())return
    const result=await (listRequest ? props.api.pickPath(id,fieldKey,{revision,elementIndex:listRequest.elementIndex,listLength:listRequest.listLength}) : props.api.pickPath(id,fieldKey))
    if(result.cancelled||!current()||typeof result.path!=='string')return
    if(listRequest)listRequest.apply(result.path)
    else changeScalar(field,drafts.value[fieldKey],result.path)
  }catch(error){if(current())operationError.value=message(error)}finally{pickerOpening.value=false}
}

function setAuthorization(value: string | number | boolean) { authorization.value = value === true ? 'enabled' : 'disabled' }
function resetMetadata(value: ScriptDetails) { childAliasDrafts.value = createChildAliasDrafts(value.childAliases ?? []); mainAlias.value = value.mainAlias ?? ''; authorization.value = ['enabled', 'disabled'].includes(value.state) ? value.state : '' }
function requestBackupRestore() { guard(() => { cancel(); void backupPanel.value?.previewBackup() }) }
function backupUncertain() { requiresReload.value = true; commitUncertain.value = true; clearSecretDrafts(details.value, drafts.value); operationError.value = '恢复结果尚未确认。请重新载入配置，不要重复提交恢复。' }
function backupRestored() { void loadList(false); if (selectedId.value && !dirty.value) void loadDetails(selectedId.value) }
function guard(action: () => void) { if (saving.value || backupBusy.value) return; if (!dirty.value) { action(); return }; pendingAction = action; confirmDiscard.value = true }
function select(id: string) { if (id === selectedId.value) return; guard(() => void loadDetails(id)) }
function discardAndContinue() { clearSecretDrafts(details.value, drafts.value); confirmDiscard.value = false; const action = pendingAction; pendingAction = undefined; action?.() }
function cancel() { if (!details.value || saving.value) return; clearSecretDrafts(details.value, drafts.value); drafts.value = createDrafts(details.value); resetMetadata(details.value); operationError.value = ''; status.value = '已取消本次修改。' }
async function save() {
  if (!details.value || disabled.value || conflict.value) return
  // Reconcile silent native autofill before inspecting dirty/invalid state.
  if (fieldEditors.value.some(editor => !editor.validateCredentialAccount())) return
  if (!dirty.value || invalid.value) return
  saving.value = true; pendingSaveEvent = null; operationError.value = ''; status.value = ''
  const original = details.value
  try {
    if (!authorization.value && !(original.configurationState === 'needs-adjustment' && !original.isNewConfiguration)) { operationError.value = '请先明确选择这个脚本的启用或停用状态。'; return }
    const request = createSaveRequest(original, drafts.value)
    // Editing fields is not a new manual enable/disable choice. Preserve preference provenance.
    if (authorization.value && authorization.value !== original.state) request.state = authorization.value as 'enabled' | 'disabled'
    if (supportsAliases.value && mainAlias.value !== (original.mainAlias ?? '')) request.mainAlias = mainAlias.value.trim() || null
    const aliasPatches = supportsAliases.value ? childAliasPatches(childAliasDrafts.value) : []
    if (aliasPatches.length) request.childAliases = aliasPatches
    const result = await props.api.save(original.id, request)
    if (expired.value) return
    secretSnapshotKnown.value = false
    clearSecretDrafts(original, drafts.value)
    if (result.committed && result.requiresReload) { requiresReload.value = true; drafts.value = createDrafts(original); resetMetadata(original); status.value = '配置已保存，但当前视图未能刷新。请重新载入后再编辑。'; return }
    if (!result.details || result.details.id !== original.id && !(original.identityState==='missing' && result.details.rootId===original.rootId && result.details.relativePath===original.relativePath)) throw new Error('Invalid save response')
    acceptSaved(result.details, original.id)
    if (selectedId.value !== original.id || details.value !== original) return
    selectedId.value=result.details.id; details.value = result.details; secretSnapshotKnown.value = true; drafts.value = createDrafts(result.details); resetMetadata(result.details); confirmedSaved.value = true
    void loadList(false)
    conflict.value = pendingSaveEvent !== null && pendingSaveEvent !== result.details.revision && !isOlder(pendingSaveEvent, result.details.revision)
    status.value = result.warnings?.length ? `配置已保存。${result.warnings.join(' ')}` : session.value?.environment === 'synthetic' ? '合成配置已保存，未修改真实配置。' : '配置已保存，主程序已接收更新。'
  } catch (error) { operationError.value = message(error); if (pendingSaveEvent !== null) conflict.value = true }
  finally { saving.value = false; pendingSaveEvent = null }
}
async function openScriptPackage() {
  if (!details.value || !packageAvailable.value || packageDisabled.value || typeof props.api.openScriptPackage !== 'function') return
  resetPackage()
  const id = details.value.id, sessionId = session.value?.sessionId
  const epoch = packageEpoch
  const current = () => alive && !expired.value && details.value?.id === id && session.value?.sessionId === sessionId && epoch === packageEpoch
  packageOpening.value = true; operationError.value = ''; status.value = ''
  try {
    const result = await props.api.openScriptPackage(id)
    if (!current()) return
    if (result.opened !== true || result.manualPreviewRequired !== false) throw new ConfigApiError('SCRIPT_PACKAGE_UNAVAILABLE', '打包保存请求未被接受。')
    packageNotice.value = {type: 'info', message: session.value?.environment === 'synthetic' ? '已模拟请求保存脚本包；未读取或生成真实文件。' : 'package.requested'}
    if (!result.requestId || !props.api.getScriptPackageStatus) return
    packageNotice.value = {type: 'info', message: 'package.pending'}
    const deadline = Date.now() + 10 * 60 * 1000
    while (current()) {
      if (connectionLost.value || Date.now() >= deadline) throw new ConfigApiError('OUTCOME_UNKNOWN', 'package.unknown')
      const progress = await props.api.getScriptPackageStatus(id, result.requestId)
      if (!current()) return
      if (connectionLost.value) throw new ConfigApiError('OUTCOME_UNKNOWN', 'package.unknown')
      if (progress.status !== 'pending') {
        packageIssues.value = progress.issues
        packageNotice.value = {type: progress.status === 'saved' ? 'success' : progress.status === 'cancelled' ? 'info' : 'error', message: `package.${progress.status}`}
        return
      }
      await new Promise<void>(resolve => { finishPackageWait = resolve; packageTimer = setTimeout(() => { finishPackageWait = undefined; resolve() }, 1000) })
    }
  } catch (error) {
    if (!current()) return
    if (error instanceof ConfigApiError && error.code === 'SESSION_EXPIRED') expire()
    packageNotice.value = {type: 'warning', message: error instanceof ConfigApiError && !['NETWORK_ERROR', 'OUTCOME_UNKNOWN'].includes(error.code) ? error.message : 'package.unknown'}
  } finally { if (epoch === packageEpoch) packageOpening.value = false }
}
async function openScriptFile(id: string) {
  if (!alive || expired.value || connectionLost.value || reconnecting.value || saving.value || backupBusy.value || sourceOpening.value || !items.value.some(item => item.id === id)) return
  sourceOpening.value = true; sourceError.value = ''
  try {
    if (!props.api.openScriptFile) throw new ConfigApiError('EDITOR_UNAVAILABLE', '当前配置服务不支持打开脚本，请更新运行库。')
    const result = await props.api.openScriptFile(id)
    if (alive && !result.opened) sourceError.value = '主程序未确认打开脚本，请检查编辑器设置。'
  } catch (error) {
    if (alive) {
      if (error instanceof ConfigApiError && error.code === 'SESSION_EXPIRED') expire()
      sourceError.value = error instanceof ConfigApiError ? error.message : '操作未完成，请稍后重试。'
    }
  }
  finally { sourceOpening.value = false }
}
async function openEditor(fieldKey?: string) {
  if (!details.value || disabled.value || editorOpening.value) return
  const selected = details.value, sessionId = session.value?.sessionId
  const current = () => alive && !expired.value && !connectionLost.value && details.value === selected && session.value?.sessionId === sessionId
  editorOpening.value = true; operationError.value = ''; status.value = ''
  try { const result = await props.api.openEditor(selected.id, fieldKey); if (!current()) return; status.value = session.value?.environment === 'synthetic' ? '已记录模拟打开请求，未启动真实外部编辑器。' : result.message ?? (result.opened ? '已交给主程序选定的编辑器打开。' : '主程序未打开编辑器。') }
  catch (error) { if (current()) operationError.value = message(error) }
  finally { editorOpening.value = false }
}
function reload() { if (selectedId.value) guard(() => void loadDetails(selectedId.value!)) }
async function showPendingReview(ids: string[]) {
  const fresh=ids.filter(id=>!reviewIdsSeen.has(id));fresh.forEach(id=>reviewIdsSeen.add(id));if(!fresh.length||expired.value)return
  reviewQueue.push(...fresh)
  if(!reviewVisible.value){++reviewSequence;reviewRecords.value=[];reviewSelected.value=[];reviewVisible.value=true}
  if(reviewLoading.value)return
  const sequence=reviewSequence;reviewLoading.value=true;reviewError.value=''
  try{while(reviewQueue.length&&sequence===reviewSequence&&!expired.value){const id=reviewQueue.shift()!;const value=await props.api.getDetails(id);if(sequence!==reviewSequence||expired.value)return;if(value.fields.length&&!reviewRecords.value.some(item=>item.id===id)){reviewRecords.value=[...reviewRecords.value,value];if(!reviewSelected.value.length)reviewSelected.value=[id]}}}
  catch(error){if(sequence===reviewSequence)reviewError.value=message(error)}finally{if(sequence===reviewSequence){reviewLoading.value=false;if(!reviewError.value&&!reviewRecords.value.length)reviewVisible.value=false}}
}

async function approveReviewed() {
  const id=reviewSelected.value[0]
  if(!id||reviewLoading.value)return
  cancelReview()
  guard(()=>void loadDetails(id))
}
function cancelReview() { if (reviewSaving.value) return; ++reviewSequence;reviewQueue=[];reviewLoading.value=false;reviewVisible.value = false; reviewSelected.value = []; reviewRecords.value = [] }
async function refreshPresentation() {
  const epoch = ++localeEpoch, selected = details.value, id = selectedId.value
  if (!selected || !id || expired.value) return
  try {
    const incoming = currentDetails(await props.api.getDetails(id))
    if (epoch !== localeEpoch || selectedId.value !== id || details.value !== selected || expired.value) return
    const result = mergePresentation(selected, incoming)
    if (result === 'applied') triggerRef(details)
    else if (result === 'changed') { conflict.value = true; presentationConflict.value = true }
  } catch { /* Appearance still follows Host; retain the last verified metadata and every draft. */ }
}
function onHostEvent(event: HostEvent) {
  if (event.type === 'open-request') { openRequested(event.request); return }
  if (event.type === 'locale') { const changed = locale.value !== event.locale; i18n.setHostLocale(event.locale); if (session.value) session.value = { ...session.value, locale: locale.value }; if (changed) { clearTimeout(searchTimer); void loadList(false); void refreshPresentation() } return }
  backupPanel.value?.handleHostEvent(event)
  if(event.type==='editor-status'&&event.id===selectedId.value){if(event.valid){confirmedSaved.value=true;operationError.value='';status.value='外部编辑器配置已保存。'}else{status.value='';operationError.value='外部修改未生效，仍保留上次有效值。请检查格式或重新打开编辑器。'}}
  if (event.type === 'pending-review') void showPendingReview(event.ids)
  if (event.type === 'theme') { setTheme(event.effectiveTheme); if (session.value) session.value = { ...session.value, effectiveTheme: event.effectiveTheme } }
  if (event.type === 'session-expired') expire()
  if (event.type === 'connection-lost') { clearSecretDrafts(details.value, drafts.value); clearTimeout(connectionRetryTimer); clearTimeout(connectionCheckTimer); ++connectionEpoch; ++localeEpoch; connectionLost.value = true; reconnecting.value = false; connectionError.value = event.reason === 'service' ? 'connection.serviceUnavailable' : 'connection.eventsLost'; return }
  if (event.type === 'connection-retrying') { reconnecting.value = true; return }
  if (event.type === 'connection-restored') { void checkReconnectedSession(); return }
  if (event.type === 'configuration-changed') {
    if (event.revision && event.ids.every(id => { const saved = savedDetails.get(id); return saved && (saved.revision === event.revision || isOlder(event.revision, saved.revision)) })) return
    if (!saving.value) void loadList(false)
  }
  if (event.type === 'configuration-changed' && selectedId.value && event.ids.includes(selectedId.value)) {
    if (saving.value) { pendingSaveEvent = event.revision ?? ''; return }
    if (dirty.value) { conflict.value = true; presentationConflict.value = false; clearSecretDrafts(details.value, drafts.value) }
    else void loadDetails(selectedId.value)
  }
}
async function saveShortcut(event: KeyboardEvent) {
  if (!event.ctrlKey || event.altKey || event.metaKey || (event.key.toLowerCase() !== 's' && event.code !== 'KeyS')) return
  const alreadyHandled = event.defaultPrevented
  event.preventDefault()
  if (alreadyHandled || event.repeat || event.isComposing || event.keyCode === 229) return
  if ((event.target instanceof Element && event.target.closest('[role=dialog]')) || [...document.querySelectorAll<HTMLElement>('.el-overlay')].some(overlay => getComputedStyle(overlay).display !== 'none' && getComputedStyle(overlay).visibility !== 'hidden')) return
  const focused = document.activeElement
  const editor = focused instanceof HTMLElement && focused.matches('input,textarea') && editorPanel.value?.contains(focused) ? focused : null
  // Blur commits number/picker input exactly as clicking Save does.
  editor?.blur()
  await nextTick()
  if (!alive) return
  await save()
  if (editor?.isConnected && document.activeElement === document.body && !editor.matches(':disabled')) editor.focus({ preventScroll: true })
}
watch([saving,backupBusy],()=>{ if (alive && !saving.value && !backupBusy.value && queuedOpenRequest) { const request=queuedOpenRequest;queuedOpenRequest=undefined;openRequested(request) } })
function beforeUnload(event: BeforeUnloadEvent) { if (dirty.value) { event.preventDefault(); event.returnValue = '' } }
watch(locale, value => { document.documentElement.lang = value; document.title = `${t('脚本配置')}` }, { immediate: true })
onMounted(() => { void initialize(); window.addEventListener('beforeunload', beforeUnload);window.addEventListener('popstate',locationChanged);window.addEventListener('keydown',saveShortcut) })
onBeforeUnmount(() => { clearTimeout(connectionRetryTimer); clearTimeout(connectionCheckTimer); alive = false; ++connectionEpoch; ++eventEpoch; ++localeEpoch; ++reviewSequence;reviewQueue=[];reviewSelected.value=[];reviewRecords.value=[];++listSequence; ++detailSequence; clearTimeout(searchTimer); clearSecretDrafts(details.value, drafts.value); unsubscribe?.(); props.api.dispose(); window.removeEventListener('beforeunload', beforeUnload);window.removeEventListener('popstate',locationChanged);window.removeEventListener('keydown',saveShortcut);++locatorSequence })
</script>
<template>
  <ElConfigProvider :locale="elementPlusLocale">
  <StartupLoading v-if="initializing && !expired" class="fg-startup-document" :label="t('正在载入配置')" />
  <div v-show="!initializing || expired" class="app-shell">
    <main class="workspace">
      <ScriptList ref="scriptListRef" :items="displayedItems" :selected-id="selectedId" :query="query" :loading="listLoading" :has-more="!!cursor" :total="total" :error="listError" @query="search" @select="select" @open-script="openScriptFile" @more="loadList(true)" @retry="loadList(false)" />
    <div class="right-pane">
    <header class="right-toolbar">
      <div class="toolbar-feedback" data-test="toolbar-feedback">
        <div v-if="requiresReload && commitUncertain && !details" class="global-notice" role="alert">{{ t("恢复结果尚未确认。请选择脚本重新载入最新配置，或从主程序重新打开页面；不要重复提交恢复。") }}</div>
        <div v-if="session?.readOnly && !expired" class="global-notice"><strong>{{ t("当前为只读模式") }}</strong><span>{{ (session.readOnlyReason ? ui(session.readOnlyReason) : '') || t('生产主程序桥接尚未就绪。') }}</span></div>
        <div v-if="sourceError" data-test="script-source-error" class="global-notice" role="alert">{{ ui(sourceError) }}</div>
        <template v-if="details && !detailLoading && !detailError">
          <div v-if="invalid" class="form-state" role="status">{{ t('请先修正无效内容') }}</div>
          <ElAlert v-if="requiresReload" class="operation-notice" :title="commitUncertain ? t('保存结果尚未确认，请重新载入') : t('配置已保存，需要重新载入')" :type="commitUncertain ? 'warning' : 'success'" :closable="false"><template #default><ElButton text @click="reload">{{ t("重新载入配置") }}</ElButton></template></ElAlert>
          <ElAlert v-if="details.configurationState === 'needs-adjustment'" :title="t('恢复的配置需要在本机调整')" :description="t('以下标记的字段需检查并重新保存；调整完成前，主程序会阻止运行。原有启用偏好不会因此被重新授权。')" type="warning" :closable="false" /><ElAlert v-if="details.readOnlyReason" :title="ui(details.readOnlyReason)" type="warning" :closable="false" show-icon />
          <ElAlert v-if="conflict" class="operation-notice" :title="t('配置版本已变化')" :description="presentationConflict ? t('配置已在别处更新，请重新载入最新版本。') : t('当前普通草稿已保留，凭据输入已清空。重新载入最新版本后再修改，避免覆盖其他更改。')" type="warning" :closable="false" show-icon><template #default><span>{{ presentationConflict ? t("配置已在别处更新，请重新载入最新版本。") : t("当前普通草稿已保留，凭据输入已清空。") }}</span><ElButton text type="warning" @click="reload">{{ t("重新载入最新版本") }}</ElButton></template></ElAlert>
          <ElAlert v-if="operationError" class="operation-notice" :title="ui(operationError)" type="error" :closable="false" show-icon />
          <ElAlert v-if="status" class="operation-notice" :title="ui(status)" type="success" :closable="false" show-icon />
          <ElAlert v-if="packageNotice" data-test="package-status" class="operation-notice" :title="ui(packageNotice.message)" :type="packageNotice.type" :closable="false" show-icon><ul v-if="packageIssues.length"><li v-for="(issue, index) in packageIssues" :key="index">{{ t(`package.${issue.kind}`) }} · {{ issue.path }}{{ issue.line ? `:${issue.line}` : '' }}</li></ul></ElAlert>
          <ElAlert v-if="missingRequired.length" class="operation-notice required-summary" :title="ui(`还需填写 ${missingRequired.length} 个必填项`)" type="warning" :closable="false" show-icon>
            <p>{{ t("可以保存当前进度；必填项补齐并保存后才能运行。已有有效默认值可直接满足必填要求；填写配置不会自动授予运行权限。") }}</p>
            <ul class="missing-fields"><li v-for="field in missingRequired" :key="field.key"><ElButton text :disabled="expired" :data-missing-field="field.key" @click="locateMissingField(field.key)">{{ field.label }} · {{ field.key }} →</ElButton></li></ul>
          </ElAlert>
          <ElAlert v-else-if="dirty && savedNeedsConfiguration && !invalid" class="operation-notice required-ready" :title="t('必填项已补齐，保存后生效')" :description="t('运行权限仍以你明确选择的启用或停用状态为准。')" type="info" :closable="false" />
        </template>
      </div>
      <div class="right-actions"><BackupPanel ref="backupPanel" :api="api" :available="session?.capabilities?.backup === true" :unified="session?.capabilities?.backupUnified === true" :disabled="expired || connectionLost || saving || requiresReload || !!session?.readOnly" :expired="expired" :synthetic="session?.environment === 'synthetic'" :session-key="session?.sessionId ?? ''" @request-restore="requestBackupRestore" @restored="backupRestored" @uncertain="backupUncertain" @expired="expire" @busy="backupBusy = $event" /><ElTooltip :trigger="['hover', 'focus']" :content="saveDisabledReason" :disabled="!saveDisabledReason" placement="bottom" :show-after="200"><span class="save-configuration-control" role="group" :aria-label="t('保存配置')" :tabindex="saveDisabled ? 0 : undefined" :aria-describedby="saveDisabledReason ? 'save-configuration-reason' : undefined"><ElButton class="save-configuration" data-test="save-configuration" type="primary" title="Ctrl+S" aria-keyshortcuts="Control+s" :loading="saving" :disabled="saveDisabled" :aria-describedby="saveDisabledReason ? 'save-configuration-reason' : undefined" @click="save">{{ t("保存配置") }}</ElButton><span v-if="dirty" class="save-pending-dot" data-test="save-pending" role="status"><span class="visually-hidden">{{ t('有未保存的修改') }}</span></span></span></ElTooltip><span v-if="saveDisabledReason" id="save-configuration-reason" class="visually-hidden">{{ saveDisabledReason }}</span></div>
      <ConnectionNotice :title="expired ? t('会话已失效') : showConnectionNotice ? t(connectionError || 'connection.eventsLost') : undefined" :description="expired ? t('请从 FastGoTo 主程序重新打开配置页面。普通草稿仍保留，凭据输入已清空。') : t('connection.draftsKept')" :urgent="expired" :data-test="showConnectionNotice ? 'connection-notice' : undefined">
        <template v-if="showConnectionNotice && !expired" #action><ElButton data-test="reconnect" size="small" :disabled="reconnecting" :loading="reconnecting" @click="reconnect">{{ t(reconnecting ? 'connection.reconnecting' : '重新连接') }}</ElButton></template>
      </ConnectionNotice>
    </header>
    <section v-if="rootError && !session" class="initial-state"><span class="empty-symbol">!</span><h1>{{ t("暂时无法打开脚本配置") }}</h1><p>{{ ui(rootError) }}</p><ElButton @click="initialize">{{ t("重试连接") }}</ElButton></section>
      <section v-else ref="editorPanel" class="editor-panel" :aria-label="t('配置详情')" :aria-busy="detailLoading || saving">
        <div v-if="detailLoading" class="editor-empty" role="status"><span class="spinner"></span><h2>{{ t("正在载入配置") }}</h2><p>{{ t("只读取当前选中的脚本。") }}</p></div>
        <div v-else-if="detailError" class="editor-empty"><span class="empty-symbol">!</span><h2>{{ t("未能读取配置") }}</h2><p>{{ ui(detailError) }}</p><ElButton @click="selectedId && loadDetails(selectedId)">{{ t("重新加载") }}</ElButton></div>
        <div v-else-if="!details" class="editor-empty"><div class="welcome-icon"><img :src="fastgotoLogo" alt="" aria-hidden="true" width="36" height="36"></div><div class="eyebrow">{{ t("随你的习惯运行") }}</div><h1>{{ t("让脚本，更合你的习惯。") }}</h1><p>{{ t("从左侧选择脚本进行配置，点击“{save}”后生效。", { save: t("保存配置") }) }}</p></div>
        <template v-else>
          <div class="editor-scroll">
            <div class="editor-content" :data-config-script-id="details?.id" :data-config-loading="detailLoading">
            <div class="detail-heading"><div class="detail-title"><h1>{{ details.mainCommand }}</h1><ElTag data-test="saved-state" effect="plain" :type="details.state === 'enabled' ? 'success' : details.state === 'conflict' ? 'danger' : 'info'">{{ ({ enabled: t('已启用'), disabled: t('已停用'), pending: t('已启用'), conflict: details.configurationState === 'needs-adjustment' ? t('配置待调整') : t('身份冲突') })[details.state] }}</ElTag><ElTooltip v-if="packageAvailable" :trigger="['hover', 'focus']" :content="t('package.tooltip')" placement="bottom" :show-after="200"><ElButton data-test="package-script" size="small" text :loading="packageOpening" :disabled="packageDisabled" @click="openScriptPackage"><svg class="package-export-icon" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false"><path transform="translate(0 14)" d="M14.297,-4.797C14.13,-4.797 13.99,-4.74 13.875,-4.625 13.76,-4.51 13.703,-4.37 13.703,-4.203L13.703,-1.203C13.703,-1.036 13.643,-0.893 13.523,-0.773 13.404,-0.654 13.26,-0.594 13.094,-0.594L2.906,-0.594C2.74,-0.594 2.596,-0.654 2.477,-0.773 2.357,-0.893 2.297,-1.036 2.297,-1.203L2.297,-4.203C2.297,-4.37 2.24,-4.51 2.125,-4.625 2.01,-4.74 1.87,-4.797 1.703,-4.797 1.536,-4.797 1.393,-4.74 1.273,-4.625 1.154,-4.51 1.094,-4.37 1.094,-4.203L1.094,-1.203C1.094,-0.88 1.174,-0.581 1.336,-0.305 1.497,-0.029 1.716,0.19 1.992,0.352 2.268,0.513 2.568,0.594 2.891,0.594L13.094,0.594C13.427,0.594 13.729,0.513 14,0.352 14.271,0.19 14.487,-0.029 14.648,-0.305 14.81,-0.581 14.891,-0.88 14.891,-1.203L14.891,-4.203C14.901,-4.37 14.846,-4.51 14.727,-4.625 14.607,-4.74 14.464,-4.797 14.297,-4.797z M5.031,-8.188L7.406,-10.547 7.406,-3C7.406,-2.833 7.464,-2.693 7.578,-2.578 7.693,-2.464 7.833,-2.406 8,-2.406 8.167,-2.406 8.307,-2.464 8.422,-2.578 8.536,-2.693 8.594,-2.833 8.594,-3L8.594,-10.547 10.969,-8.188C11.083,-8.073 11.224,-8.016 11.391,-8.016 11.557,-8.016 11.698,-8.073 11.812,-8.188 11.927,-8.302 11.984,-8.443 11.984,-8.609 11.984,-8.776 11.927,-8.917 11.812,-9.031L8.422,-12.422C8.339,-12.505,8.24,-12.557,8.125,-12.578L8.125,-12.594C8.083,-12.594 8.042,-12.594 8,-12.594 7.958,-12.594 7.922,-12.594 7.891,-12.594L7.875,-12.578C7.76,-12.557,7.661,-12.505,7.578,-12.422L4.188,-9.031C4.073,-8.917 4.016,-8.776 4.016,-8.609 4.016,-8.443 4.073,-8.302 4.188,-8.188 4.302,-8.073 4.443,-8.016 4.609,-8.016 4.776,-8.016 4.917,-8.073 5.031,-8.188z"/></svg>{{ t('打包分享') }}</ElButton></ElTooltip><ElTag v-if="details.configurationState === 'needs-adjustment'" class="configuration-state" effect="plain" type="warning">{{ t("待调整") }}</ElTag><ElTag v-if="savedNeedsConfiguration" class="configuration-state" effect="plain" type="warning">{{ t("待配置") }}</ElTag></div><p>{{ details.description }}</p><div class="identity-line"><span>{{ details.relativePath || details.fileName }}</span><span v-if="details.displayId" class="identity-id">ID · {{ details.displayId }}</span></div></div>
            <section class="script-preferences"><div class="preference-row authorization-row"><label for="script-authorization">{{ t("state.label") }}</label><div class="authorization-control"><div class="switch-control"><ElSwitch id="script-authorization" :model-value="authorization === 'enabled'" :disabled="disabled" :aria-label="t('允许运行此脚本')" @change="setAuthorization"/><span>{{ !authorization ? t('尚未设置') : authorization === 'enabled' ? t('开启') : t('关闭') }}</span></div><ElTag v-if="authorization && authorization !== details.state" data-test="state-draft" type="warning" effect="plain">{{ t(authorization === 'enabled' ? 'state.enablePending' : 'state.disablePending') }}</ElTag><span v-if="!authorization" class="authorization-unselected">{{ details.configurationState === 'needs-adjustment' && !details.isNewConfiguration ? t('保留现有启用偏好；仅在需要更改时切换') : t('尚未选择，请明确切换后保存') }}</span></div></div><div v-if="supportsAliases" class="preference-row alias-row"><div><label for="main-alias">{{ t("主命令别名") }}</label><p>{{ t("留空使用原主命令名称。") }}</p></div><ElInput id="main-alias" v-model="mainAlias" :disabled="disabled" :placeholder="t('使用原主命令名称')" clearable /></div></section>
            <div class="section-heading"><h2>{{ t("配置项") }}</h2></div>
            <div class="configuration-fields settings-group">
            <div v-if="!details.fields.length" class="no-fields"><h3>{{ t("这个脚本暂无配置项") }}</h3><p>{{ t("脚本声明的配置会显示在这里。") }}</p></div>
            <FieldEditor ref="fieldEditors" v-for="field in details.fields" :key="`${details.id}:${field.key}`" :field="field" :draft="drafts[field.key]" :script-id="details.identityState === 'missing' ? undefined : details.displayId" :saved-revision="details.revision" :secret-snapshot-known="secretSnapshotKnown && !expired && !connectionLost && !reconnecting && !conflict && !requiresReload && !commitUncertain" :disabled="disabled || (isSecret(field.type) && session?.capabilities?.secretWrite === false)" :disabled-reason="isSecret(field.type) && session?.capabilities?.secretWrite === false ? t('当前主程序未开放凭据写入。') : undefined" :editor-available="details.editor.available && !editorOpening" :picker-available="session?.capabilities?.pickPath === true" :picker-opening="pickerOpening" :synthetic="false" @save="save" @pick-path="pickPath" @open-editor="openEditor" />
            </div>
            <ChildAliases v-if="supportsAliases" :key="details.id" :drafts="childAliasDrafts" :disabled="disabled" />
            <p v-if="!details.editor.available" class="editor-unavailable">{{ t("外部编辑器不可用：{reason}", {reason: ui(details.editor.reason ?? t('请在主程序中选择可用的编辑器。'))}) }}</p>
            </div>
          </div>

        </template>
      </section>
    </div>
    </main>
    <ElDialog v-model="reviewVisible" :title="t('discovery.title')" width="560px" align-center :close-on-click-modal="true" @close="cancelReview"><p>{{ t('discovery.description') }}</p><p v-if="reviewLoading">{{ t("正在读取脚本快照。") }}</p><ElAlert v-if="reviewError" :title="ui(reviewError)" type="error" :closable="false"/><div class="pending-review-list"><label v-for="record in reviewRecords" :key="record.id"><input type="radio" name="new-script-config" :value="record.id" :checked="reviewSelected[0]===record.id" @change="reviewSelected=[record.id]"><span><strong>{{ record.mainCommand }}</strong><small>{{ record.relativePath }}</small><span v-if="record.missingRequiredFields?.length" class="review-missing">{{ t('discovery.missing') }}</span></span></label></div><template #footer><ElButton data-test="keep-new-script-defaults" @click="cancelReview">{{ t('discovery.keep') }}</ElButton><ElButton data-test="configure-new-script" type="primary" :disabled="!reviewSelected.length || reviewLoading" @click="approveReviewed">{{ t('discovery.configure') }}</ElButton></template></ElDialog>

    <ElDialog v-model="confirmDiscard" :title="t('放弃未保存的修改？')" width="420px" align-center :close-on-click-modal="false" @closed="pendingAction = undefined"><p>{{ t("当前草稿尚未保存。继续后，这些修改会被丢弃。") }}</p><template #footer><ElButton @click="confirmDiscard = false">{{ t("继续编辑") }}</ElButton><ElButton type="primary" data-test="discard-draft" @click="discardAndContinue">{{ t("放弃修改并继续") }}</ElButton></template></ElDialog>
  </div>
  </ElConfigProvider>
</template>

<style scoped>
.right-toolbar { position:relative; }
.save-configuration-control { position:relative; display:inline-flex; flex:0 1 auto; min-width:0; max-width:50%; }
.save-pending-dot { position:absolute; top:-3px; right:-3px; width:8px; height:8px; border-radius:50%; background:var(--el-color-danger); box-shadow:0 0 0 2px var(--surface); pointer-events:none; }
.save-configuration-control > .el-button { min-width:0; max-width:100%; }
.save-configuration-control:focus-visible { outline:2px solid var(--accent); outline-offset:3px; border-radius:var(--el-border-radius-base); }
</style>
