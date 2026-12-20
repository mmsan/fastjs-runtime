<script setup lang="ts">
import StartupLoading from './StartupLoading.vue'
import DeviceToolbarIcon from './DeviceToolbarIcon.vue'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { ElAlert, ElButton, ElDialog, ElInput, ElMessage, ElOption, ElSelect, ElTabPane, ElTabs, ElTag, ElTooltip } from 'element-plus'
import 'element-plus/theme-chalk/el-message.css'
import 'element-plus/theme-chalk/el-tabs.css'
import QRCode from 'qrcode'
import { useConfigI18n } from '../i18n'
import { deviceCatalogs } from '../i18n/device-catalogs'
import { hasValidDevicePairingCode, safeDeviceLinkUrl, safeGuideUrl, safeDevicePairingQrUrl, safeDeviceScanQrUrl, type DeviceAuthorizationApi, type DeviceAuthorizationSnapshot, type DeviceGrant, type DeviceLinkState, type DeviceScopeSaveRequest } from '../api/device-authorization'
const props = defineProps<{ api: DeviceAuthorizationApi; disabled?: boolean; suspended?: boolean; canPair?: boolean; canInlineLink?: boolean; canCodePairing4?: boolean; canCopyCertificate?: boolean; canEditScopes?: boolean; canZeroScope?: boolean; canRegisterOnly?: boolean; canReconcileLink?: boolean; canScanLink?: boolean; canManageTokens?: boolean; canPause?: boolean; canDirectState?: boolean; canEditName?: boolean; canInlineRevoke?: boolean }>()
const { locale } = useConfigI18n()
const t = (key: string) => (deviceCatalogs[locale.value] ?? deviceCatalogs.en)[key]
function connectionTime(value?: number, seconds = false) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0 || value > 253402300799999) return undefined
  const date = new Date(value)
  const pad = (part: number) => String(part).padStart(2, '0')
  const calendar = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
  const display = `${calendar} ${pad(date.getHours())}:${pad(date.getMinutes())}`
  return { iso: date.toISOString(), display: seconds ? `${display}:${pad(date.getSeconds())}` : display }
}
const deviceTypeLabel = (category?: string) => t(`category.${category && ['iphone','ipad','android','windows','macos','linux'].includes(category) ? category : 'unknown'}`)
const deviceCountLabel = computed(() => {
  const count = data.value?.devices.length
  if (count === undefined) return ''
  const key = new Intl.PluralRules(locale.value).select(count) === 'one' ? 'deviceCountOne' : 'deviceCountOther'
  return t(key).replace('{count}', new Intl.NumberFormat(locale.value).format(count))
})
const connectionTimes = computed(() => new Map(data.value?.devices.map(device => [device.id, connectionTime(device.connectedAt)])))
// The ledger appends each committed device change; reverse only this display projection.
const newestDevices = computed(() => [...(data.value?.devices ?? [])].reverse())
const selectedId = ref(''), adding = ref(false), renaming = ref(false)
const showingGuide = ref(true), showingConnection = ref(false), renameName = ref('')
const trustPlatforms = ['ios', 'android', 'windows'] as const
const trustPlatform = ref<(typeof trustPlatforms)[number]>('ios')
const selected = computed(() => data.value?.devices.find(item => item.id === selectedId.value))
const tokenTarget = shallowRef<DeviceGrant>()
const cancelAttention = ref(false)
let cancelAttentionTimer: ReturnType<typeof setTimeout> | undefined
const selectedTokens = computed(() => [...(selected.value?.tokens ?? [])].reverse().map(token => ({
  id: token.id, time: connectionTime(token.createdAt, true)
})))
const deleteTarget = shallowRef<Pick<DeviceGrant, 'id' | 'revision' | 'name' | 'category'>>()
const deleteOpen = computed({
  get: () => !!deleteTarget.value,
  set: (open: boolean) => { if (!open) deleteTarget.value = undefined },
})
const canConfirmDeletion = computed(() => !!deleteTarget.value && props.canInlineRevoke === true && !blocked.value &&
  selected.value?.id === deleteTarget.value.id && selected.value.revision === deleteTarget.value.revision)
watch([selectedId, () => props.canInlineRevoke, () => props.disabled], ([id, allowed, disabled]) => {
  if (id !== deleteTarget.value?.id || allowed !== true || disabled) deleteTarget.value = undefined
})
const busy = ref(false), uncertain = ref(false), error = ref('')
const data = shallowRef<DeviceAuthorizationSnapshot>(), name = ref(''), apis = ref<string[]>([])
const scopeWaiting = ref(false)
const awaitingDeviceRead = shallowRef<{ id: string; revision: string; listRevision: string; action: 'scopes' | 'pause' | 'resume' }>()
const connectionStateWaiting = computed(() => busy.value && awaitingDeviceRead.value !== undefined && awaitingDeviceRead.value.action !== 'scopes')
const newerRevision = (next: string, previous: string) => /^[0-9]{1,16}$/.test(next) &&
  /^[0-9]{1,16}$/.test(previous) && BigInt(next) > BigInt(previous)
const isMutationOutcome = (result: unknown): result is { committed: boolean; replayed: boolean } => {
  if (!result || typeof result !== 'object' || Object.keys(result).sort().join(',') !== 'committed,replayed') return false
  const { committed, replayed } = result as Record<string, unknown>
  return typeof committed === 'boolean' && typeof replayed === 'boolean' && (committed || !replayed)
}
const scopeEdit = shallowRef<{ id: string; revision: string; apis: readonly string[]; name: string }>(), scopeDraft = ref<string[]>([]), scopeStatus = ref(''), connectionNameDraft = ref('')
const editedDevice = computed(() => data.value?.devices.find(item => item.id === scopeEdit.value?.id))
const registrationOnlyAvailable = computed(() => props.canRegisterOnly === true && props.canZeroScope === true)
const localScopeMode = computed(() => !!props.api.saveLocalScopes)
const nameEditable = computed(() => props.canEditName === true && localScopeMode.value)
const scopesAvailable = computed(() => props.canEditScopes && (localScopeMode.value || !!props.api.scopes))
type LocalScopeFence = DeviceScopeSaveRequest & { listRevision: string; confirmed?: true }
const localScopeFences = shallowRef(new Map<string, LocalScopeFence>())
const localScopeLocked = computed(() => localScopeFences.value.has(selectedId.value))
const sameScopes = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && new Set(left).size === left.length && left.every(id => right.includes(id))
function replaceLocalFence(id: string, request?: LocalScopeFence) {
  const next = new Map(localScopeFences.value)
  if (request) next.set(id, request)
  else next.delete(id)
  localScopeFences.value = next
}
const pauseAvailable = computed(() => props.canPause && !!props.api.pause && !!props.api.resume)
const scopeStale = computed(() => !!scopeEdit.value && (!editedDevice.value || editedDevice.value.revision !== scopeEdit.value.revision || scopeDraft.value.some(id => !data.value?.apis.some(api => api.id === id))))
const scopeChanged = computed(() => !!scopeEdit.value && (scopeDraft.value.length !== scopeEdit.value.apis.length || scopeDraft.value.some(id => !scopeEdit.value!.apis.includes(id))))
const cleanConnectionName = computed(() => connectionNameDraft.value.trim())
const nameChanged = computed(() => !!scopeEdit.value && nameEditable.value && cleanConnectionName.value !== scopeEdit.value.name)
const nameInvalid = computed(() => nameEditable.value && (!cleanConnectionName.value || cleanConnectionName.value.length > 80 || /\p{Cc}/u.test(connectionNameDraft.value)))
const deviceEditChanged = computed(() => scopeChanged.value || nameChanged.value)
const saveDraftDisabled = computed(() => blocked.value || localScopeLocked.value || scopeStale.value || !deviceEditChanged.value ||
  nameInvalid.value || (localScopeMode.value && scopeDraft.value.length > 100) ||
  (!props.canZeroScope && !scopeDraft.value.length) || new Set(scopeDraft.value).size !== scopeDraft.value.length)

const link = shallowRef<DeviceLinkState>(), linkBusy = ref(false), linkUnknown = ref(false), linkStopped = ref(false), linkExpired = ref(false)
const scanIntentId = ref(''), scanProof = ref('')
const scanAvailable = computed(() => props.canScanLink === true && (registrationOnlyAvailable.value || !!tokenTarget.value))
const qrCanvas = ref<HTMLCanvasElement>(), qrReady = ref(false)
const preparationTimedOut = ref(false), certificateBusy = ref(false), certificateError = ref(false)
const certificateAvailable = computed(() => props.canCopyCertificate === true && !!props.api.copyCertificate)
let epoch = 0, alive = true, qrEpoch = 0, pollCount = 0, reading: number | undefined, linkEpoch = 0
let linkOperationId = '', recoveringLink = false
let linkAttemptUntil = 0, linkRecoveryAfter = 0, linkCancelled = false, linkVersion = 0, linkReading: number | undefined, linkReadSequence = 0, linkRevision = ''
let copyToast: ReturnType<typeof ElMessage> | undefined
let copyToastHost: HTMLDivElement | undefined
const linkReadFailed = ref(false)
let pollTimer: ReturnType<typeof setTimeout> | undefined, updateTimer: ReturnType<typeof setTimeout> | undefined
let refreshTimer: ReturnType<typeof setInterval> | undefined, leaseTimer: ReturnType<typeof setInterval> | undefined, expiryTimer: ReturnType<typeof setTimeout> | undefined
const guide = computed(() => safeGuideUrl(data.value?.guideUrl))
const pairEntry = computed(() => safeDevicePairingQrUrl(guide.value, data.value?.httpsPreparation))
const hasPendingPair = computed(() => inlineAvailable.value && adding.value && !props.disabled && !props.suspended &&
  !linkUnknown.value && !linkExpired.value && link.value?.status === 'pending' && link.value.expiresAt > Date.now())
const linkUrl = computed(() => {
  const entry = pairEntry.value, current = link.value
  if (!hasPendingPair.value || !entry || !current) return
  if (!tokenTarget.value) return entry
  const address = new URL(entry)
  address.searchParams.set('link', current.id)
  return address.href
})
// Only the owner-only canvas sees the scan proof. Copy, address text and the public guide use clean URLs.
const pairingQrUrl = computed(() => {
  const entry = pairEntry.value, current = link.value
  if (!hasPendingPair.value || !entry || !current) return
  return scanAvailable.value ? safeDeviceScanQrUrl(entry, current.id, scanIntentId.value === current.id ? scanProof.value : '') : linkUrl.value
})
const pairingCode = computed(() => hasPendingPair.value ? link.value?.pairingCode ?? '' : '')
const scanned = computed(() => link.value?.status === 'scanned')
const hasEnded = (value?: DeviceLinkState) => value?.status === 'closed' || value?.status === 'scanned'
const preparationKey = computed(() => {
  const state = data.value?.httpsPreparation
  if (preparationTimedOut.value && (state === 'preparing' || (state === 'ready' && !guide.value))) return 'preparation.unavailable'
  if (state === 'ready') return guide.value ? undefined : 'preparation.preparing'
  return state ? `preparation.${state}` : undefined
})
const blocked = computed(() => busy.value || uncertain.value || linkUnknown.value || props.disabled)
const connectionDisabled = computed(() => blocked.value || linkBusy.value || !data.value)
const showingDevice = computed(() => !!selected.value && !showingGuide.value && !showingConnection.value)
const overviewAddresses = computed(() => !showingDevice.value && !showingConnection.value ? data.value?.lanAddresses ?? [] : [])
// An unresolved or in-flight request is not a completed connection.
const connectionInProgress = computed(() => adding.value && (linkBusy.value || linkUnknown.value || !hasEnded(link.value)))
const showNewConnection = computed(() => showingDevice.value || !showingConnection.value || !connectionInProgress.value)
const inlineAvailable = computed(() => props.canInlineLink && props.canCodePairing4 && !!props.api.link)
const frozen = computed(() => blocked.value || !inlineAvailable.value || linkBusy.value || linkStopped.value || !!link.value && !['pending', 'waiting'].includes(link.value.status))
const pairPrerequisite = computed(() => !props.canPair ? 'pairUnavailable' :
  (!guide.value || !pairEntry.value)
    ? (preparationKey.value ?? 'pairRequiresHttps') : undefined)
// Scope editing is inline for the selected device. Refresh a clean draft, but
// do not replace an edited revision underneath a pending or unsaved change.
watch([selected, scopesAvailable, showingDevice, busy, uncertain], ([device, available, visible]) => {
  if (busy.value || uncertain.value) return
  if (!available || !device || !visible) { cancelScopes(); return }
  if (scopeEdit.value?.id !== device.id) { resetScopes(device); return }
  if (!localScopeFences.value.has(device.id) && !deviceEditChanged.value && scopeEdit.value.revision !== device.revision) resetScopes(device)
})
watch([pairingQrUrl, qrCanvas], async ([value, canvas]) => {
  const current = ++qrEpoch; qrReady.value = false
  if (!canvas) return
  canvas.width = 0; canvas.height = 0
  if (!value) return
  try {
    // Canvas keeps the existing self-only image CSP; data-URL images are blocked.
    await QRCode.toCanvas(canvas, value, { width: 192, margin: 2, errorCorrectionLevel: 'M' })
    if (alive && current === qrEpoch) qrReady.value = true
  } catch { /* Copyable address remains available. */ }
}, { flush: 'post' })
watch([name, apis, linkBusy, () => data.value?.revision], () => {
  clearTimeout(updateTimer)
  if (adding.value && inlineAvailable.value && link.value && ['pending', 'waiting'].includes(link.value.status) && !frozen.value && draftChanged()) updateTimer = setTimeout(() => void updateLink(), 250)
}, { deep: true })
// Recovery reads only the existing ID; it never reopens an intent or replays a write.
watch(() => [props.disabled, props.suspended], ([disabled]) => {
  if (!disabled) { void refresh(); void renewLink(); return }
  clearTimeout(pollTimer); clearTimeout(updateTimer); ++epoch; scopeWaiting.value = false
  if (props.suspended) {
    if (linkBusy.value) failLink()
    ++linkEpoch; ++linkVersion; linkReading = undefined; busy.value = false; linkBusy.value = false
    return
  }
  abandonLink(); busy.value = false; data.value = undefined
  adding.value = false; tokenTarget.value = undefined; showingConnection.value = false; renaming.value = false; renameName.value = ''; selectedId.value = ''; name.value = ''; apis.value = []
  awaitingDeviceRead.value = undefined; localScopeFences.value = new Map(); cancelScopes()
})
onBeforeUnmount(() => {
  clearCancelAttention()
  abandonLink(); copyToast?.close(); copyToastHost?.remove(); alive = false; clearTimeout(pollTimer); clearInterval(refreshTimer)
  document.removeEventListener('visibilitychange', refreshWhenVisible); window.removeEventListener('pagehide', abandonLink); ++epoch; ++qrEpoch
})
watch(tokenTarget, clearCancelAttention)
/** Clear the temporary cancel hint when leaving the current pairing. */
function clearCancelAttention() {
  clearTimeout(cancelAttentionTimer)
  cancelAttention.value = false
}
/** Keep the active pairing selected and point to Cancel on a blocked switch. */
function selectDevice(id: string) {
  if (tokenTarget.value) {
    if (id !== tokenTarget.value.id) {
      clearTimeout(cancelAttentionTimer)
      cancelAttention.value = true
      cancelAttentionTimer = setTimeout(clearCancelAttention, 850)
    }
    return
  }
  selectedId.value = id
  showingGuide.value = false
  showingConnection.value = false
}
/** Stop this intent's read polling, draft updates and absolute-expiry callback. */
function stopLinkTimers() {
  clearTimeout(updateTimer); clearInterval(leaseTimer); clearTimeout(expiryTimer)
}
/** Cancel only the captured intent, without retrying or creating another one. */
function abandonLink() {
  const id = hasEnded(link.value) ? undefined : link.value?.id
  scanProof.value = ''; scanIntentId.value = ''
  stopLinkTimers(); ++linkEpoch; ++linkVersion; linkBusy.value = false
  if (adding.value) linkStopped.value = true
  if (link.value) link.value = { ...link.value, status: 'closed', url: '', pairingCode: '' }
  if (id && props.api.link) void props.api.link({ action: 'cancel', id }).catch(() => {})
}
/** Validate the owner reply and retain the original ID, code and absolute deadline. */
function acceptLink(next: DeviceLinkState, previous?: DeviceLinkState, syncDraft = true) {
  if (!next || !/^[a-f0-9]{32}$/.test(next.id) || previous && next.id !== previous.id ||
      !hasValidDevicePairingCode(next) || !previous && !['pending', 'closed'].includes(next.status) ||
      next.status === 'pending' && previous && next.pairingCode !== previous.pairingCode) throw new RangeError('Invalid link state')
  if (next.status === 'scanned' && (!previous || scanIntentId.value !== next.id ||
      next.expiresAt !== 0 || next.url !== '' || next.pairingCode !== '' || Object.hasOwn(next, 'scanProof'))) throw new RangeError('Invalid scan outcome')
  if (hasEnded(next)) {
    scanProof.value = ''
    linkExpired.value = next.status !== 'scanned' && !!previous && Date.now() >= previous.expiresAt
    link.value = { id: next.id, status: next.status, url: '', pairingCode: '', expiresAt: previous?.expiresAt ?? 0, apis: [...(previous?.apis ?? [])], name: previous?.name ?? '', autoName: previous?.autoName ?? false }
    syncLinkDraft(link.value)
    stopLinkTimers(); return
  }
  if (!safeDeviceLinkUrl(next.url, next.id, guide.value) || !Number.isFinite(next.expiresAt) || next.expiresAt <= Date.now() || !previous && next.expiresAt > Date.now() + 300000 ||
      previous && next.expiresAt !== previous.expiresAt || !Array.isArray(next.apis) || next.apis.some(id => typeof id !== 'string' || !data.value?.apis.some(api => api.id === id)) ||
      typeof next.name !== 'string' || next.name.length > 80 || typeof next.autoName !== 'boolean' ||
      previous && ['pending', 'waiting', 'approving', 'reserved'].indexOf(next.status) < ['pending', 'waiting', 'approving', 'reserved'].indexOf(previous.status)) throw new RangeError('Invalid link state')
  const { scanProof: providedProof, ...state } = next
  if (providedProof !== undefined) {
    if (previous || !scanAvailable.value || next.status !== 'pending' || !/^[A-Za-z0-9_-]{43}$/.test(providedProof)) throw new RangeError('Invalid scan proof')
    scanIntentId.value = next.id; scanProof.value = providedProof
  } else if (!previous && scanAvailable.value && next.status === 'pending') throw new RangeError('Missing scan proof')
  if (next.status !== 'pending') scanProof.value = ''
  link.value = { ...state, apis: [...next.apis] }
  if (syncDraft || !['pending', 'waiting'].includes(next.status)) syncLinkDraft(next)
}
/** Retain existing draft references when the acknowledged values are unchanged. */
function syncLinkDraft(next: DeviceLinkState) {
  if (apis.value.length !== next.apis.length || apis.value.some((id, index) => id !== next.apis[index])) apis.value = [...next.apis]
  const value = next.autoName ? '' : next.name
  if (name.value !== value) name.value = value
}
/** Keep acknowledged scopes visible if an update has an unknown outcome. */
function failLink() {
  scanProof.value = ''; scanIntentId.value = ''
  linkUnknown.value = true; linkCancelled = false; linkRecoveryAfter = linkAttemptUntil; error.value = props.canReconcileLink && linkOperationId ? 'link.reconciling' : 'uncertain'; stopLinkTimers(); void reconcileLink()
  if (link.value) { apis.value = [...link.value.apis]; name.value = link.value.autoName ? '' : link.value.name }
}
/** Authority closes only this operation. A failed read never unlocks or replays open. */
async function reconcileLink() {
  if (!alive || props.disabled || props.suspended || recoveringLink || !linkUnknown.value || !linkOperationId || !props.canReconcileLink || !props.api.reconcile) return
  const operationId = linkOperationId, current = linkEpoch
  recoveringLink = true
  try {
    const ended = await props.api.reconcile(operationId)
    if (!alive || current !== linkEpoch || operationId !== linkOperationId || props.disabled) return
    if (!ended || Object.keys(ended).sort().join(',') !== 'closed,operationId' || ended.closed !== true || ended.operationId !== operationId) throw new RangeError('Invalid reconciliation')
    const snapshot = await props.api.list()
    if (!alive || current !== linkEpoch || operationId !== linkOperationId || props.disabled) return
    data.value = snapshot // Previously saved devices remain authoritative and visible.
    stopLinkTimers(); link.value = undefined; linkUnknown.value = false; linkReadFailed.value = false
    linkStopped.value = false; adding.value = false; tokenTarget.value = undefined; linkBusy.value = false; linkOperationId = ''
    error.value = 'link.startFailed'
  } catch { /* Keep blocked; the normal status refresh safely retries only reconciliation. */ }
  finally { recoveringLink = false }
}
/** Open one pairing for the selected device or one new connection without preselected permissions. */
async function beginConnection(refreshExpired = false, target?: DeviceGrant) {
  const targetId = target?.id ?? (refreshExpired ? tokenTarget.value?.id : undefined)
  if (tokenTarget.value && !refreshExpired || target && (connectionInProgress.value || selected.value?.id !== target.id || props.canManageTokens !== true ||
    props.canScanLink !== true || !props.canReconcileLink || !inlineAvailable.value || pairPrerequisite.value || !target.tokens || target.tokens.length >= 32)) return
  if (!targetId) { showingConnection.value = true; showingGuide.value = false }
  if (refreshExpired && !linkExpired.value && !scanned.value) return
  // Consumed does not mean finished: waiting/approving/reserved retain the original intent.
  if (adding.value && !hasEnded(link.value) && !linkExpired.value) return
  if (blocked.value || linkBusy.value || linkReading !== undefined || !data.value) return
  const expiredId = adding.value ? link.value?.id : undefined
  if (adding.value) {
    if (!expiredId || !props.api.link) return
    const current = linkEpoch, version = linkVersion
    linkBusy.value = true
    try {
      // A local timeout is display/cleanup only. Only the Host may confirm completion.
      const ended = await props.api.link({ action: 'lease', id: expiredId })
      if (!alive || current !== linkEpoch || version !== linkVersion || props.disabled || props.suspended) return
      if (ended.id !== expiredId || !hasEnded(ended) || ended.pairingCode !== '' ||
          ended.status === 'scanned' && scanIntentId.value !== expiredId) {
        linkReadFailed.value = true; error.value = 'link.readFailed'; return
      }
      const snapshot = await props.api.list()
      if (!alive || current !== linkEpoch || version !== linkVersion || props.disabled || props.suspended) return
      data.value = snapshot
      linkReadFailed.value = false
    } catch {
      if (alive && current === linkEpoch) { linkReadFailed.value = true; error.value = 'link.readFailed' }
      return
    } finally { if (current === linkEpoch) linkBusy.value = false }
    stopLinkTimers()
  }
  const device = targetId ? data.value.devices.find(item => item.id === targetId) : undefined
  if (targetId && (!device?.tokens || device.tokens.length >= 32 || selectedId.value !== targetId)) return
  linkReading = undefined; scanProof.value = ''; scanIntentId.value = ''
  tokenTarget.value = device
  adding.value = true; showingConnection.value = true; showingGuide.value = false; name.value = ''; apis.value = []; linkReadFailed.value = false
  link.value = undefined; linkExpired.value = false; linkUnknown.value = false; linkStopped.value = false; linkCancelled = false; linkAttemptUntil = Date.now() + 300000
  if (!inlineAvailable.value || pairPrerequisite.value) return
  const current = ++linkEpoch, revision = data.value.revision; ++linkVersion; linkBusy.value = true; error.value = ''; linkOperationId = crypto.randomUUID()
  try {
    const next = await props.api.link!(device
      ? { action: 'open', scan: true, deviceId: device.id, revision: device.revision, operationId: linkOperationId }
      : { action: 'open', ...(scanAvailable.value ? { scan: true as const } : {}), ...(props.canZeroScope ? { zeroScope: true as const } : {}), ...(registrationOnlyAvailable.value ? { registerOnly: true as const } : {}), name: t('autoName'), autoName: true, apis: [], revision, operationId: linkOperationId })
    if (!alive || current !== linkEpoch) {
      if (next?.id && /^[a-f0-9]{32}$/.test(next.id)) void props.api.link!({ action: 'cancel', id: next.id }).catch(() => {})
      return
    }
    if (expiredId && next.id === expiredId) throw new RangeError('Replacement intent reused the expired ID')
    acceptLink(next)
    linkExpired.value = false
    linkRevision = revision
    if (next.status === 'closed') { adding.value = false; linkOperationId = '' }
    if (next.status !== 'closed') {
      leaseTimer = setInterval(() => void renewLink(), 2000)
      expiryTimer = setTimeout(() => {
        if (link.value?.id !== next.id || hasEnded(link.value)) return
        linkExpired.value = true; scanProof.value = ''
        // Let the Host distinguish a commit racing with the local deadline from expiration.
        if (scanIntentId.value === next.id) void renewLink()
        else abandonLink()
      }, next.expiresAt - Date.now())
    }
  } catch { if (alive && current === linkEpoch) failLink() }
  finally { if (current === linkEpoch) linkBusy.value = false }
}
/** Compare the editable draft with the last acknowledged server scope snapshot. */
function draftChanged() {
  const current = link.value, value = name.value.trim()
  return !!current && (data.value?.revision !== linkRevision || current.autoName !== !value || !current.autoName && current.name !== value || current.apis.length !== apis.value.length || current.apis.some(id => !apis.value.includes(id)))
}
/** Serialize a draft update on the existing intent; never rotate or extend it. */
async function updateLink() {
  if (tokenTarget.value || frozen.value || !data.value || !link.value || !draftChanged() || scanIntentId.value === link.value.id) return
  const available = apis.value.filter(id => data.value!.apis.some(api => api.id === id))
  if (available.length !== apis.value.length) apis.value = available
  const previous = link.value, current = linkEpoch, version = ++linkVersion, value = name.value.trim(), revision = data.value.revision; linkBusy.value = true
  try {
    const next = await props.api.link!({ action: 'update', ...(props.canZeroScope ? { zeroScope: true as const } : {}), ...(registrationOnlyAvailable.value ? { registerOnly: true as const } : {}), id: previous.id, name: value || t('autoName'), autoName: !value, apis: [...apis.value], revision, operationId: crypto.randomUUID() })
    if (alive && current === linkEpoch && version === linkVersion) { acceptLink(next, previous); linkRevision = revision }
  } catch { if (alive && current === linkEpoch) failLink() }
  finally { if (current === linkEpoch) linkBusy.value = false }
}
/** Poll silently; a read never renews the deadline or replaces an editable draft. */
async function renewLink(checkOutcome = false) {
  if (!alive || props.disabled || linkBusy.value || linkUnknown.value || linkReading !== undefined || !link.value || hasEnded(link.value)) return
  const previous = link.value, current = linkEpoch, version = linkVersion, read = ++linkReadSequence
  linkReading = read
  try {
    const next = await props.api.link!({ action: 'lease', id: previous.id })
    if (alive && current === linkEpoch && version === linkVersion) {
      if (linkExpired.value && scanIntentId.value === previous.id && !hasEnded(next)) return
      acceptLink(next, previous, false)
      if (hasEnded(next)) void refresh()
      if (checkOutcome || hasEnded(next)) { linkReadFailed.value = false; if (!uncertain.value && !linkUnknown.value) error.value = '' }
    }
  } catch (reason) {
    if (alive && current === linkEpoch && version === linkVersion) {
      if (reason instanceof RangeError) failLink()
      else { linkReadFailed.value = true; error.value = 'link.readFailed' }
    }
  } finally { if (linkReading === read) linkReading = undefined }
}
/** Leave the flow only after attempting cancellation of its exact ID. */
async function cancelConnection() {
  if (linkBusy.value || busy.value) return
  const id = hasEnded(link.value) ? undefined : link.value?.id
  scanProof.value = ''; scanIntentId.value = ''
  stopLinkTimers(); const current = ++linkEpoch; ++linkVersion; linkBusy.value = true
  if (link.value) link.value = { ...link.value, status: 'closed', url: '', pairingCode: '' }
  try {
    if (id && props.api.link) {
      const next = await props.api.link({ action: 'cancel', id })
      if (!alive || current !== linkEpoch) return
      if (next.id !== id || next.status !== 'closed' || next.pairingCode !== '') throw new Error('Cancellation not confirmed')
      linkCancelled = true
    }
  }
  catch { if (alive && current === linkEpoch) failLink() }
  finally { if (alive && current === linkEpoch) { linkBusy.value = false; adding.value = false; tokenTarget.value = undefined; showingConnection.value = false; closeConnectionDraft() } }
}
/** Read current state without interrupting drafts or replaying a mutation. */
async function refresh(checkOutcome = false) {
  if (linkUnknown.value && props.canReconcileLink && linkOperationId) { await reconcileLink(); if (linkUnknown.value) return }
  if (!alive || busy.value || props.disabled || document.visibilityState === 'hidden' || reading === epoch) return
  clearTimeout(pollTimer)
  if (checkOutcome) { pollCount = 0; preparationTimedOut.value = false }
  const current = ++epoch; reading = current
  try {
    const next = await props.api.list()
    if (alive && current === epoch) {
      data.value = next
      if (!next.devices.some(d => d.id === selectedId.value)) selectedId.value = ''
      if (checkOutcome && linkUnknown.value && !adding.value) {
        if (link.value?.id && !linkCancelled) {
          const ended = await props.api.link!({ action: 'lease', id: link.value.id })
          if (!alive || current !== epoch) return
          linkCancelled = ended.id === link.value.id && ended.status === 'closed' && ended.pairingCode === ''
        }
        if (linkCancelled || !link.value?.id && Date.now() >= linkRecoveryAfter) { linkUnknown.value = false; linkReadFailed.value = false }
      }
      for (const [id, pending] of localScopeFences.value) {
        const observed = next.devices.find(device => device.id === id)
        if (!observed && newerRevision(next.revision, pending.listRevision)) {
          replaceLocalFence(id)
        } else if (observed && newerRevision(observed.revision, pending.revision)) {
          replaceLocalFence(id)
          if (selectedId.value === id) {
            resetScopes(observed)
            scopeStatus.value = pending.confirmed && sameScopes(observed.apis, pending.apis) && (pending.name === undefined || observed.name === pending.name) ? pending.name === undefined ? 'scopeLocalSaved' : 'connectionSaved' : ''
          }
        }
      }
      if (awaitingDeviceRead.value) {
        const pending = awaitingDeviceRead.value
        const confirmed = next.devices.find(device => device.id === pending.id)
        // Only an authoritative newer device revision or later inventory without the
        // device fences the outstanding conditional write. Never replay it.
        if (confirmed ? newerRevision(confirmed.revision, pending.revision) : newerRevision(next.revision, pending.listRevision)) {
          awaitingDeviceRead.value = undefined
          if (pending.action === 'scopes') cancelScopes()
          if (!linkUnknown.value) uncertain.value = false
          if (!linkUnknown.value && !linkReadFailed.value) error.value = ''
        } else if (!linkUnknown.value) error.value = 'uncertain'
      }
      if (checkOutcome && !linkUnknown.value && !awaitingDeviceRead.value) uncertain.value = false
      if (checkOutcome && !uncertain.value && !linkUnknown.value && !linkReadFailed.value) error.value = ''
      const available = apis.value.filter(id => next.apis.some(api => api.id === id))
      if (available.length !== apis.value.length) apis.value = available
      if (checkOutcome && linkReadFailed.value) {
        if (link.value?.status === 'closed') { linkReadFailed.value = false; error.value = '' }
        else await renewLink(true)
      }
    }
  }
  catch { if (alive && current === epoch && !linkUnknown.value) { if (awaitingDeviceRead.value) error.value = 'uncertain'; else if (!uncertain.value) error.value = 'failed' } }
  finally {
    if (reading === current) reading = undefined
    if (alive && current === epoch && !props.disabled &&
        (data.value?.httpsPreparation === 'preparing' || (data.value?.httpsPreparation === 'ready' && !guide.value))) {
      if (pollCount < 5) { pollCount++; pollTimer = setTimeout(() => void refresh(), 500) }
      else preparationTimedOut.value = true
    }
  }
}
/** Clear only a finished connection's local draft. */
function closeConnectionDraft() {
  name.value = ''; apis.value = []
}
/** Keep unconfirmed writes blocked until a deliberate status check. */
async function mutate(operation: () => Promise<void>) {
  if (blocked.value || !data.value) return
  const current = ++epoch; busy.value = true; error.value = ''; uncertain.value = true
  let failed = false
  try { await operation(); if (alive && current === epoch) { uncertain.value = false; renameName.value = ''; renaming.value = false } }
  catch { failed = true; if (alive && current === epoch) error.value = 'uncertain' }
  finally { if (alive && current === epoch) busy.value = false; if (alive && current === epoch) { await refresh(); if (failed) error.value = 'uncertain' } }
}
/** Rename an existing grant through native confirmation. */
function rename() {
  const device = selected.value, value = renameName.value.trim()
  if (!device || !value || value.length > 80) return
  void mutate(() => props.api.rename({ id: device.id, name: value, revision: device.revision, operationId: crypto.randomUUID() }))
}
/** A new Host accepts deletion only after the trusted management page confirms this revision. */
function askDelete(device: DeviceGrant) {
  if (blocked.value) return
  if (!props.canInlineRevoke) { change(device, 'revoke'); return }
  const { id, revision, name, category } = device
  deleteTarget.value = { id, revision, name, category }
}
function confirmDelete() {
  const target = deleteTarget.value
  if (!target || !canConfirmDeletion.value) return
  deleteTarget.value = undefined
  const request = { id: target.id, revision: target.revision, operationId: crypto.randomUUID(), inlineConfirmed: true as const }
  void mutate(() => props.api.revoke(request))
}

/** Ask the native owner to remove just the selected credential at this device revision. */
function deleteToken(device: DeviceGrant, tokenId: string) {
  const dropToken = props.api.dropToken
  if (!dropToken || !props.canManageTokens || tokenTarget.value || !device.tokens?.some(token => token.id === tokenId)) return
  void mutate(async () => {
    const result = await dropToken({ id: device.id, tokenId, revision: device.revision, operationId: crypto.randomUUID() })
    if (!isMutationOutcome(result)) throw new Error('Invalid authorization outcome')
  })
}
/** Rotate or revoke only the selected grant revision on a legacy Host. */
function change(device: DeviceGrant, action: 'rotate' | 'revoke' | 'pause' | 'resume') {
  if (blocked.value || (action === 'pause' || action === 'resume') && !pauseAvailable.value) return
  const operation = props.api[action]
  if (!operation) return
  const request = { id: device.id, revision: device.revision, operationId: crypto.randomUUID() }
  if (action === 'pause' || action === 'resume') {
    if (data.value) void setConnectionState(action, request, data.value.revision)
  } else void mutate(async () => { await operation(request) })
}
/** Keep the device list browsable until the state change has been checked. */
async function setConnectionState(action: 'pause' | 'resume', request: { id: string; revision: string; operationId: string }, listRevision: string) {
  const current = ++epoch
  busy.value = true; uncertain.value = true; error.value = ''
  awaitingDeviceRead.value = { id: request.id, revision: request.revision, listRevision, action }
  try {
    const result = await props.api[action]!(request)
    if (!alive || current !== epoch) return
    if (!isMutationOutcome(result)) throw new Error('Invalid connection-state outcome')
    if (!result.committed) {
      awaitingDeviceRead.value = undefined
      uncertain.value = false
    }
  } catch {
    if (alive && current === epoch) error.value = 'uncertain'
  } finally {
    if (alive && current === epoch) { busy.value = false; await refresh() }
  }
}
/** Seed the inline selection from the selected device's acknowledged revision. */
function resetScopes(device: DeviceGrant) {
  scopeEdit.value = { id: device.id, revision: device.revision, apis: [...device.apis], name: device.name }
  connectionNameDraft.value = device.name
  scopeDraft.value = [...device.apis]; scopeStatus.value = ''
}
/** Discard only the local permission draft; an unknown write stays blocked. */
function cancelScopes() {
  scopeEdit.value = undefined; scopeDraft.value = []; connectionNameDraft.value = ''; scopeStatus.value = ''
}
/** Preserve Home/End jumps alongside the native tabs' arrow-key navigation. */
function moveTrustPlatform(event: KeyboardEvent) {
  if (!['Home', 'End'].includes(event.key) || (event.target as HTMLElement).getAttribute('role') !== 'tab') return
  const tabs = (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]')
  const target = tabs[event.key === 'Home' ? 0 : tabs.length - 1]
  event.preventDefault()
  target?.focus()
  target?.click()
}
/** Save the captured device revision once; native denial retains the draft. */
async function saveScopes() {
  if (!data.value || !scopesAvailable.value || !scopeEdit.value || scopeEdit.value.id !== selectedId.value || !showingDevice.value || saveDraftDisabled.value) return
  const request = { id: scopeEdit.value.id, revision: scopeEdit.value.revision, ...(props.canZeroScope ? { zeroScope: true as const } : {}), apis: [...scopeDraft.value], ...(nameChanged.value ? {name: cleanConnectionName.value} : {}), operationId: crypto.randomUUID() }, current = ++epoch
  if (props.api.saveLocalScopes) { await saveLocalScopes(request, current); return }
  busy.value = true; uncertain.value = true; scopeWaiting.value = true
  awaitingDeviceRead.value = { id: request.id, revision: request.revision, listRevision: data.value.revision, action: 'scopes' }
  error.value = ''; scopeStatus.value = ''
  try {
    const result = await props.api.scopes!(request)
    if (!alive || current !== epoch) return
    if (!isMutationOutcome(result)) throw new Error('Invalid permission outcome')
    if (result.committed) {
      cancelScopes()
    } else {
      awaitingDeviceRead.value = undefined
      uncertain.value = false
      scopeStatus.value = 'scopeDeclined'
    }
  } catch {
    if (alive && current === epoch) error.value = 'uncertain'
  } finally {
    if (alive && current === epoch) { scopeWaiting.value = false; busy.value = false; await refresh() }
  }
}
/** Apply the Host-mediated Save in place; never retry through the HTTP route. */
async function saveLocalScopes(request: DeviceScopeSaveRequest, current: number) {
  const invoke = props.api.saveLocalScopes
  if (!invoke || !data.value) return
  const fence = { ...request, listRevision: data.value.revision }
  busy.value = true; error.value = ''; scopeStatus.value = ''
  replaceLocalFence(request.id, fence)
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    const receipt = await Promise.race([
      invoke(request),
      new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Local save receipt timed out')), 10000) }),
    ])
    if (!alive || current !== epoch) return
    if (receipt?.operationId === request.operationId && receipt.status === 'not-saved' &&
        receipt.id === request.id && receipt.revision === request.revision &&
        Array.isArray(receipt.apis) && sameScopes(receipt.apis, request.apis)) {
      replaceLocalFence(request.id)
      scopeStatus.value = 'scopeDeclined'
    } else if (receipt?.operationId === request.operationId && receipt.status === 'saved' &&
        receipt.device?.id === request.id && typeof receipt.device.revision === 'string' &&
        newerRevision(receipt.device.revision, request.revision) && BigInt(receipt.device.revision) === BigInt(request.revision) + 1n &&
        Array.isArray(receipt.device.apis) && sameScopes(receipt.device.apis, request.apis) &&
        (request.name === undefined || receipt.device.name === request.name)) {
      // The receipt is enough for immediate feedback, not as a substitute for
      // the authoritative list used for later edits or other device operations.
      replaceLocalFence(request.id, { ...fence, confirmed: true })
      scopeStatus.value = request.name === undefined ? 'scopeLocalSaved' : 'connectionSaved'
    }
  } catch { /* Only read state after a lost reply. Never repeat the write. */ }
  finally {
    clearTimeout(timeout)
    if (alive && current === epoch) {
      busy.value = false
      await refresh()
    }
  }
}
/** Select a snapshot of currently available APIs only after an explicit action. */
function selectApis(scope: boolean, all: boolean) {
  if (scope ? blocked.value || !scopeEdit.value : frozen.value) return
  const ids = all ? [...new Set(data.value?.apis.map(api => api.id) ?? [])] : []
  if (scope && localScopeMode.value && ids.length > 100) return
  if (scope) scopeDraft.value = ids
  else apis.value = ids
}
/** Show the short success message above the independent content layer. */
function showCopyToast(key: string) {
  copyToast?.close()
  if (!copyToastHost) {
    copyToastHost = document.createElement('div')
    // This Element Plus version ignores the message's zIndex option; own its independent layer.
    Object.assign(copyToastHost.style, { position: 'fixed', inset: '0', zIndex: '10000', pointerEvents: 'none' })
    document.body.appendChild(copyToastHost)
  }
  copyToast = ElMessage({ message: t(key), type: 'success', appendTo: copyToastHost, zIndex: 10000, duration: 1800 })
}
/** Copy only the validated stable public address. */
async function copy() {
  const url = linkUrl.value
  if (!url || props.disabled) return
  try { await navigator.clipboard.writeText(url); showCopyToast('copied') }
  catch { error.value = 'failed' }
}
/** Request one native public-file copy; never retry an unknown clipboard outcome. */
async function copyCertificate(format: 'cer' | 'crt') {
  if (!certificateAvailable.value || certificateBusy.value || props.disabled) return
  certificateBusy.value = true; certificateError.value = false; copyToast?.close()
  try {
    const result = await props.api.copyCertificate!(format)
    if (!result || Object.keys(result).sort().join(',') !== 'copied,fileName' || result.copied !== true || result.fileName !== `FastGoTo-CA.${format}`) throw new RangeError('Invalid certificate copy outcome')
    if (alive) showCopyToast('certificateCopied')
  } catch { if (alive) certificateError.value = true }
  finally { if (alive) certificateBusy.value = false }
}
/** Catch up immediately when this page becomes visible again. */
function refreshWhenVisible() {
  if (document.visibilityState !== 'hidden') void refresh()
}
onMounted(() => {
  void refresh(); refreshTimer = setInterval(refreshWhenVisible, 5000)
  document.addEventListener('visibilitychange', refreshWhenVisible); window.addEventListener('pagehide', abandonLink)
})
defineExpose({ refresh })
</script>
<template>
  <StartupLoading v-if="!data && !error && !disabled" :label="t('title')" />
  <div v-show="data || error || disabled" class="device-manager" :aria-busy="busy || linkBusy">
    <ElAlert v-if="preparationKey" :title="t(preparationKey)" :type="preparationKey === 'preparation.preparing' ? 'info' : 'warning'" :closable="false" />
    <ElAlert v-if="scopeWaiting" data-test="scope-save-waiting" :title="t('flow.confirm')" type="info" :closable="false" />
    <ElAlert v-else-if="connectionStateWaiting && !canDirectState" data-test="connection-state-waiting" :title="t('connectionStateWaiting')" type="info" :closable="false" />
    <ElAlert v-else-if="awaitingDeviceRead && (!canDirectState || awaitingDeviceRead.action === 'scopes' || !!error)" :data-test="awaitingDeviceRead.action === 'scopes' ? 'scope-save-recovery' : 'connection-state-recovery'" :title="t('uncertain')" type="warning" :closable="false">
      <p>{{ t(awaitingDeviceRead.action === 'scopes' ? 'scopeRecoveryHint' : 'connectionStateRecovery') }}</p>
      <ElButton :disabled="disabled || busy" @click="refresh(true)">{{ t('checkStatus') }}</ElButton>
    </ElAlert>
    <ElAlert v-if="error && !awaitingDeviceRead && !(adding && showingConnection)" :title="t(error)" type="error" :closable="false"><p v-if="linkUnknown && !canReconcileLink">{{ t('linkRecovery') }}</p><ElButton v-if="!canReconcileLink || !['link.reconciling', 'link.startFailed'].includes(error)" :disabled="busy || disabled" @click="refresh(true)">{{ t('checkStatus') }}</ElButton></ElAlert>
    <div class="device-workspace">
      <aside class="device-list" :aria-label="t('connections')">
        <header class="device-list-header">
          <div>
            <h2>{{ t('connections') }}</h2>
            <p v-if="deviceCountLabel" class="device-list-count">{{ deviceCountLabel }}</p>
          </div>
          <ElTooltip v-if="showNewConnection" :trigger="['hover', 'focus']" :content="t('newConnectionAction')" placement="bottom" :show-after="200">
            <ElButton class="device-list-add" type="primary" plain size="small" :aria-label="t('newConnectionAction')" :disabled="connectionDisabled || !!tokenTarget" @click="beginConnection()">
              <DeviceToolbarIcon name="add" />
            </ElButton>
          </ElTooltip>
        </header>
        <p v-if="data && !data.devices.length" class="device-empty">{{ t('noDevices') }}</p>
        <button v-for="device in newestDevices" :key="device.id" class="device-list-item" :class="{selected: selectedId === device.id && !showingGuide && (!showingConnection || !!tokenTarget)}" :aria-pressed="selectedId === device.id && !showingGuide && (!showingConnection || !!tokenTarget)" :aria-disabled="tokenTarget ? true : undefined" :disabled="!tokenTarget && busy && !connectionStateWaiting" @click="selectDevice(device.id)">
          <span class="device-list-glyph" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" focusable="false">
              <g v-if="device.category === 'iphone' || device.category === 'android'" data-device-icon="phone">
                <rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11.5 17.8h1" />
              </g>
              <g v-else-if="device.category === 'ipad'" data-device-icon="tablet">
                <rect x="5" y="3" width="14" height="18" rx="2" /><path d="M11.5 17.8h1" />
              </g>
              <g v-else-if="device.category === 'windows' || device.category === 'macos' || device.category === 'linux'" data-device-icon="computer">
                <rect x="3" y="4" width="18" height="12" rx="2" /><path d="M12 16v4m-4 0h8" />
              </g>
              <g v-else data-device-icon="unknown">
                <rect x="4" y="4" width="16" height="16" rx="4" /><circle cx="12" cy="12" r="2" />
              </g>
            </svg>
          </span>
          <span class="device-list-identity">
            <span class="device-list-row-title"><strong :title="device.name">{{ device.name }}</strong><small>{{ device.apis.length }} API</small></span>
            <span class="device-list-meta">
              <ElTag class="device-meta-tag device-status-tag" :type="device.paused ? 'warning' : 'success'">{{ t(device.paused ? 'statePaused' : 'stateActive') }}</ElTag>
              <ElTag class="device-meta-tag device-type-tag" type="info" :title="deviceTypeLabel(device.category)">{{ deviceTypeLabel(device.category) }}</ElTag>
            </span>
            <time v-if="connectionTimes.get(device.id)" :datetime="connectionTimes.get(device.id)?.iso">{{ connectionTimes.get(device.id)?.display }}</time>
          </span>
        </button>
      </aside>
      <main class="device-detail">
        <nav class="device-toolbar" :class="{ 'device-toolbar-pairing': tokenTarget }" :aria-label="t('connections')">
          <h2 v-if="tokenTarget" class="device-token-heading">
            <span>{{ t('tokens.add') }}</span>
            <ElTag type="info">{{ tokenTarget.name }}</ElTag>
          </h2>
          <h2 v-else-if="!showingDevice">{{ t(showingConnection && connectionInProgress ? 'newConnection' : 'guide') }}</h2>
          <ElButton v-if="tokenTarget" class="device-toolbar-action" :class="{ 'device-cancel-attention': cancelAttention }" size="small" :disabled="linkBusy || busy" @click="cancelConnection">
            {{ t(scanned || linkExpired || link?.status === 'closed' ? 'tokens.close' : 'cancel') }}
          </ElButton>
          <template v-if="showingDevice && selected">
            <ElButton v-if="scopesAvailable && scopeEdit?.id === selected.id" class="device-toolbar-action" type="primary" size="small" :disabled="saveDraftDisabled" @click="saveScopes"><DeviceToolbarIcon name="save" />{{ t('saveScopes') }}</ElButton>
            <ElButton v-if="pauseAvailable" class="device-toolbar-action" size="small" :disabled="blocked" @click="change(selected, selected.paused ? 'resume' : 'pause')"><DeviceToolbarIcon :name="selected.paused ? 'resume' : 'pause'" />{{ t(selected.paused ? 'resumeConnection' : 'pauseConnection') }}</ElButton>
            <ElButton class="device-toolbar-action" size="small" type="danger" plain :disabled="blocked" @click="askDelete(selected)"><DeviceToolbarIcon name="delete" />{{ t(pauseAvailable ? 'deleteConnection' : 'revoke') }}</ElButton>
          </template>
        </nav>
        <div class="device-detail-content" :class="{ 'device-detail-overview': overviewAddresses.length }">
        <article v-if="selected && !showingGuide && !showingConnection" class="device-row">
          <div v-if="nameEditable && scopesAvailable && scopeEdit?.id === selected.id" class="device-inline-name">
            <label for="api-device-connection-name">{{ t('connectionName') }}</label>
            <ElInput id="api-device-connection-name" v-model="connectionNameDraft" maxlength="80" :disabled="blocked || localScopeLocked" autocomplete="off" />
          </div>
          <h2 v-else>{{ selected.name }}</h2>
          <section v-if="scopesAvailable && scopeEdit?.id === selected.id" class="device-form device-scope-editor">
            <label for="api-device-edit-scopes">{{ t('apis') }}</label>
            <ElSelect id="api-device-edit-scopes" v-model="scopeDraft" multiple :placeholder="t('scopeHint')" :disabled="blocked || localScopeLocked"><template #header><div class="device-scope-actions"><ElButton size="small" :disabled="blocked || localScopeLocked || (localScopeMode && (data?.apis.length ?? 0) > 100)" @click="selectApis(true, true)">{{ t('selectAll') }}</ElButton><ElButton size="small" :disabled="blocked || localScopeLocked" @click="selectApis(true, false)">{{ t('selectNone') }}</ElButton></div></template><ElOption v-for="api in data?.apis" :key="api.id" :value="api.id" :label="api.label" /></ElSelect>
            <small v-if="localScopeLocked && !busy && !scopeStatus" role="status">{{ t('scopeLocalReload') }}</small>
            <small v-else-if="scopeStale">{{ t('scopeStale') }}</small>
            <small v-else-if="localScopeMode && scopeDraft.length > 100">{{ t('scopeLocalLimit') }}</small>
            <small v-else-if="!scopeDraft.length">{{ t(canZeroScope ? (localScopeMode ? 'clearScopesLocalHint' : 'clearScopesHint') : 'scopeEmptyHint') }}</small>
            <small v-else-if="deviceEditChanged && !localScopeLocked">{{ t(localScopeMode ? 'scopeLocalChangesHint' : 'scopeChangesHint') }}</small>
            <small v-if="scopeStatus" role="status">{{ t(scopeStatus) }}</small>
            <div v-if="scopeStale" class="device-actions"><ElButton :disabled="busy || localScopeLocked" @click="resetScopes(selected)">{{ t('reloadDeviceDetails') }}</ElButton></div>
          </section>
          <template v-else>
            <h3>{{ t('apis') }}</h3>
            <p v-if="!selected.apis.length">{{ t('noApiAccess') }}</p>
            <div v-else><ElTag v-for="id in selected.apis" :key="id">{{ data?.apis.find(item => item.id === id)?.label ?? id }}</ElTag></div>
          </template>
          <section v-if="canManageTokens && selected.tokens" class="device-tokens" aria-labelledby="device-tokens-title">
            <header>
              <h3 id="device-tokens-title">{{ t('tokens.title') }}</h3>
              <ElButton size="small" :disabled="connectionDisabled || !!tokenTarget || connectionInProgress || !!pairPrerequisite || !inlineAvailable || !canScanLink || !canReconcileLink || selectedTokens.length >= 32" @click="beginConnection(false, selected)">
                <DeviceToolbarIcon name="add" />{{ t('tokens.add') }}
              </ElButton>
            </header>
            <p v-if="selectedTokens.length >= 32">{{ t('tokens.limit') }}</p>
            <p v-if="!selectedTokens.length">{{ t('tokens.empty') }}</p>
            <ul v-else>
              <li v-for="token in selectedTokens" :key="token.id">
                <span>
                  <time v-if="token.time" :datetime="token.time.iso">{{ token.time.display }}</time>
                  <span v-else>{{ t('tokens.unknownTime') }}</span>
                  <small> · {{ token.id.slice(-8) }}</small>
                </span>
                <ElButton size="small" type="danger" plain :disabled="blocked || !!tokenTarget" @click="deleteToken(selected, token.id)">{{ t('deleteAction') }}</ElButton>
              </li>
            </ul>
          </section>
          <div v-if="!pauseAvailable" class="device-actions"><ElButton :disabled="blocked" @click="renameName = selected.name; renaming = true">{{ t('rename') }}</ElButton><ElButton v-if="!canManageTokens" :disabled="blocked" @click="change(selected, 'rotate')">{{ t('rotate') }}</ElButton></div>
        </article>
        <article v-show="!selected || showingGuide || showingConnection" class="device-instructions">
          <ElAlert v-if="adding && showingConnection && error && !awaitingDeviceRead" :title="t(error)" type="error" :closable="false"><p v-if="linkUnknown && !canReconcileLink">{{ t('linkRecovery') }}</p><ElButton v-if="!canReconcileLink || !['link.reconciling', 'link.startFailed'].includes(error)" :disabled="busy || disabled" @click="refresh(true)">{{ t('checkStatus') }}</ElButton></ElAlert>
          <ol class="device-flow">
            <li>
              <span class="device-step-number" aria-hidden="true">1</span>
              <div class="device-step-heading"><h3>{{ t('flow.trust') }}</h3></div>
              <p>{{ t('flow.trust.detail') }}</p>
              <section v-if="adding" v-show="showingConnection" class="device-certificate-copy" :aria-label="t('certificateFile')">
                <div class="device-actions"><ElButton :disabled="disabled || certificateBusy || !certificateAvailable" @click="copyCertificate('cer')">{{ t('copyCertificateIos') }}</ElButton><ElButton :disabled="disabled || certificateBusy || !certificateAvailable" @click="copyCertificate('crt')">{{ t('copyCertificateOther') }}</ElButton></div>
                <small v-if="!certificateAvailable" role="status">{{ t('certificateUnavailable') }}</small>
                <ElAlert v-if="certificateError" :title="t('certificateCopyFailed')" type="error" :closable="false" />
              </section>
              <section v-show="showingConnection" class="trust-instructions" :aria-label="t('trust.instructions')">
                <h4>{{ t('trust.instructions') }}</h4>
                <div class="trust-platform-guide">
                  <ElTabs v-model="trustPlatform" class="trust-platform-tabs" type="card" role="group" :aria-label="t('trust.platform')" @keydown="moveTrustPlatform">
                    <ElTabPane v-for="platform in trustPlatforms" :key="platform" :name="platform" :label="platform === 'ios' ? t('trust.iosLabel') : t('category.' + platform)">
                      <ol class="trust-installation-steps">
                        <li v-for="part in ['open', 'install', 'enable']" :key="part"><strong>{{ t('trust.' + platform + '.' + part + '.title') }}</strong> {{ t('trust.' + platform + '.' + part) }}</li>
                      </ol>
                    </ElTabPane>
                  </ElTabs>
                </div>
              </section>
            </li>
            <li>
              <span class="device-step-number" aria-hidden="true">2</span>
              <div class="device-step-heading"><h3>{{ t(tokenTarget ? 'tokens.scan' : 'flow.scan') }}</h3></div>
              <p>{{ t(scanAvailable ? 'flow.scan.directDetail' : 'flow.scan.detail') }}</p>
              <p v-if="!(adding && showingConnection)">{{ t('pairingCodeHint') }}</p>
              <section v-if="adding" v-show="showingConnection" class="device-guide" :class="{ 'has-qr': !!pairingQrUrl }">
                <canvas v-if="pairingQrUrl" ref="qrCanvas" v-show="qrReady" role="img" :aria-label="t('flow.scan')" width="192" height="192" />
                <div class="device-guide-copy">
                  <div v-if="linkUrl" class="device-address"><code class="guide-url">{{ linkUrl }}</code><ElTooltip :trigger="['hover', 'focus']" :content="t('copy')" placement="top" :show-after="200"><ElButton class="device-copy-address" size="small" :aria-label="t('copy')" :disabled="disabled" @click="copy"><!-- Native Markdown copy icon: fast/Resources/iconfont.ttf, E6E5, exact WPF glyph outline. --><svg viewBox="0 0 1024 1024" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false"><path fill-rule="nonzero" transform="translate(0 896)" d="M873,-628L374,-628C354.666656494141,-628 336.833312988281,-623.333312988281 320.5,-614 304.166656494141,-604.666625976563 291.333312988281,-591.833312988281 282,-575.5 272.666656494141,-559.166625976563 268,-541.333312988281 268,-522L268,-23C268,-3.66666722297668 272.666656494141,14 282,30 291.333312988281,45.9999961853027 304.166656494141,58.8333282470703 320.5,68.5 336.833312988281,78.1666641235352 354.666656494141,83 374,83L873,83C892.333312988281,83 910,78.1666641235352 926,68.5 942,58.8333282470703 954.833312988281,45.9999961853027 964.5,30 974.166625976563,14 979,-3.66666722297668 979,-23L979,-522C979,-541.333312988281 974.166625976563,-559.166625976563 964.5,-575.5 954.833312988281,-591.833312988281 942,-604.666625976563 926,-614 910,-623.333312988281 892.333312988281,-628 873,-628z M909,-23C908.999938964844,-13 905.499938964844,-4.49999952316284 898.5,2.5 891.499938964844,9.49999904632568 882.999938964844,13 873,13L374,13C364,13 355.5,9.49999904632568 348.5,2.5 341.5,-4.49999952316284 338,-13 338,-23L338,-522C338,-532 341.5,-540.5 348.5,-547.5 355.5,-554.5 364,-558 374,-558L873,-558C882.999938964844,-558 891.499938964844,-554.5 898.5,-547.5 905.499938964844,-540.5 908.999938964844,-532 909,-522z M196,-201L160,-201C150.666656494141,-200.999984741211 142.33332824707,-204.499984741211 135,-211.5 127.666664123535,-218.499984741211 124,-226.999984741211 124,-237L124,-736C124,-745.333312988281 127.666664123535,-753.666625976563 135,-761 142.33332824707,-768.333312988281 150.666656494141,-772 160,-772L659,-772C669,-772 677.5,-768.333312988281 684.5,-761 691.5,-753.666625976563 695,-745.333312988281 695,-736L695,-700C695,-690 698.5,-681.666625976563 705.5,-675 712.5,-668.333312988281 720.833312988281,-665 730.5,-665 740.166625976563,-665 748.333312988281,-668.333312988281 755,-675 761.666625976563,-681.666625976563 765,-690 765,-700L765,-736C765,-754.666625976563 760.333312988281,-772.166625976563 751,-788.5 741.666625976563,-804.833251953125 728.833312988281,-817.833251953125 712.5,-827.5 696.166625976563,-837.166625976563 678.333312988281,-842 659,-842L160,-842C141.33332824707,-842 123.83332824707,-837.166625976563 107.5,-827.5 91.1666641235352,-817.833251953125 78.1666641235352,-804.833251953125 68.5,-788.5 58.8333282470703,-772.166625976563 53.9999961853027,-754.666625976563 54,-736L54,-237C53.9999961853027,-217.666656494141 58.8333282470703,-199.83332824707 68.5,-183.5 78.1666641235352,-167.166656494141 91.1666641235352,-154.33332824707 107.5,-145 123.83332824707,-135.666656494141 141.33332824707,-131 160,-131L196,-131C206,-131 214.33332824707,-134.33332824707 221,-141 227.666656494141,-147.666656494141 230.999984741211,-155.83332824707 231,-165.5 230.999984741211,-175.166656494141 227.666656494141,-183.5 221,-190.5 214.33332824707,-197.499984741211 206,-200.999984741211 196,-201z" /></svg></ElButton></ElTooltip></div>
                  <div v-if="pairingCode || linkExpired || scanned" class="device-pairing-code"><div class="device-pairing-row"><span id="device-pairing-code-label">{{ t('pairingCode') }}:</span><code aria-labelledby="device-pairing-code-label">{{ scanned ? t(tokenTarget ? 'tokens.done' : 'link.scanned') : linkExpired ? t('expired') : pairingCode }}</code><ElTooltip v-if="linkExpired || scanned" :trigger="['hover', 'focus']" :content="t('refreshCode')" placement="top" :show-after="200"><ElButton class="device-refresh-code" text size="small" :aria-label="t('refreshCode')" :disabled="blocked || linkBusy" @click="beginConnection(true)"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.2 8a7 7 0 1 1 .3 5M3.2 3.5V8h4.5" /></svg></ElButton></ElTooltip></div><small v-if="scanAvailable && pairingCode">{{ t('scanFallback') }}</small><small v-if="!scanned" :role="linkExpired ? 'status' : undefined">{{ t(linkExpired ? 'link.expired' : 'pairingCodeHint') }}</small></div>
                  <p v-if="scanned && tokenTarget" role="status">{{ t('tokens.added') }}</p>
                  <p v-if="linkUnknown" role="status">{{ t(canReconcileLink ? 'link.reconciling' : 'uncertain') }}</p>
                  <template v-else-if="!suspended && !scanned">
                    <p v-if="link && !linkExpired" role="status">{{ t(!tokenTarget && canReconcileLink && registrationOnlyAvailable && link.status === 'pending' ? 'registrationWaiting' : !tokenTarget && registrationOnlyAvailable && ['approving', 'reserved'].includes(link.status) ? 'registrationProgress' : `link.${link.status}`) }}</p>
                    <p v-else-if="linkStopped && !linkExpired" role="status">{{ t('link.closed') }}</p>
                    <p v-else-if="linkBusy" role="status">{{ t('link.opening') }}</p>
                    <p v-else-if="pairPrerequisite" role="status">{{ t(pairPrerequisite) }}</p>
                    <p v-else-if="!inlineAvailable" role="status">{{ t('linkUnavailable') }}</p>
                  </template>
                </div>
              </section>
            </li>
            <li>
              <span class="device-step-number" aria-hidden="true">3</span>
              <div class="device-step-heading"><h3>{{ t(tokenTarget ? 'flow.confirm' : registrationOnlyAvailable ? 'registrationStep' : canZeroScope ? 'zeroScopeConfirm' : 'flow.confirm') }}</h3></div>
              <p>{{ t(tokenTarget ? 'tokens.approve' : canReconcileLink && registrationOnlyAvailable ? 'registrationDirectDetail' : registrationOnlyAvailable ? 'registrationDetail' : canZeroScope ? 'zeroScopeHint' : 'flow.confirm.detail') }}</p>
              <section v-if="adding && !tokenTarget" v-show="showingConnection" class="device-form device-new-form">
                <div v-if="!canZeroScope" class="device-field-row"><label for="api-device-scopes">{{ t('apis') }}</label>
                <ElSelect id="api-device-scopes" v-model="apis" multiple :placeholder="t('scopeHint')" :disabled="frozen"><template #header><div class="device-scope-actions"><ElButton size="small" :disabled="frozen" @click="selectApis(false, true)">{{ t('selectAll') }}</ElButton><ElButton size="small" :disabled="frozen" @click="selectApis(false, false)">{{ t('selectNone') }}</ElButton></div></template><ElOption v-for="api in data?.apis" :key="api.id" :value="api.id" :label="api.label" /></ElSelect>
                </div>
                <small v-if="!canZeroScope">{{ t('scopeSecurityHint') }}</small>
                <section class="device-advanced device-field-row">
                  <label for="api-device-name">{{ t('nameOptional') }}</label>
                  <ElInput id="api-device-name" v-model="name" :placeholder="t('autoName')" maxlength="80" :disabled="frozen" autocomplete="off" />
                </section>
              </section>
            </li>
            <li>
              <span class="device-step-number" aria-hidden="true">4</span>
              <div class="device-step-heading"><h3>{{ t('flow.code') }}</h3></div>
              <p>{{ t(tokenTarget ? 'copyCode' : canReconcileLink && registrationOnlyAvailable ? 'registrationDirectCode' : 'flow.code.detail') }}</p>
              <code v-if="showingConnection" class="guide-url">auth: &lt;{{ t('authorizationCode') }}&gt;</code>
            </li>
          </ol>
        </article>
        <aside v-if="overviewAddresses.length" class="device-lan-addresses" aria-labelledby="device-lan-title">
          <h3 id="device-lan-title">{{ t('lanAddresses') }}</h3>
          <ul>
            <li v-for="address in overviewAddresses" :key="address"><code class="guide-url">{{ address }}</code></li>
          </ul>
        </aside>
        </div>
      </main>
    </div>
    <ElDialog v-model="deleteOpen" :title="t('deleteConnection')" width="min(360px, 92vw)" :close-on-click-modal="false">
      <div v-if="deleteTarget" class="device-delete-summary">
        <strong>{{ deleteTarget.name }}</strong>
        <ElTag type="info">{{ deviceTypeLabel(deleteTarget.category) }}</ElTag>
      </div>
      <template #footer>
        <ElButton autofocus @click="deleteOpen = false">{{ t('cancel') }}</ElButton>
        <ElButton type="danger" :disabled="!canConfirmDeletion" @click="confirmDelete">{{ t('deleteAction') }}</ElButton>
      </template>
    </ElDialog>
    <ElDialog v-model="renaming" :title="t('rename')" width="min(520px, 94vw)" :close-on-click-modal="!busy && renameName === selected?.name" :close-on-press-escape="!busy" :show-close="!busy" @closed="renameName = ''">
      <section class="device-form">
        <label for="api-device-rename">{{ t('name') }}</label>
        <ElInput id="api-device-rename" v-model="renameName" maxlength="80" :disabled="blocked" autocomplete="off" />
        <small>{{ t('confirm') }}</small>
        <ElButton type="primary" :disabled="blocked || !renameName.trim() || renameName.trim() === selected?.name" @click="rename">{{ t('rename') }}</ElButton>
      </section>
    </ElDialog>
  </div>
</template>
<style scoped>
.device-manager{display:flex;flex:1;flex-direction:column;min-height:0;color:var(--text)}
.device-toolbar{display:flex;flex:none;align-items:center;gap:12px;flex-wrap:wrap;padding:20px 28px 16px;min-width:0}
.device-toolbar h2{font-size:18px;line-height:1.4;overflow-wrap:anywhere;min-width:0}
.device-toolbar .el-button{max-width:100%;height:auto;min-height:32px;white-space:normal;line-height:1.5}
.device-toolbar .device-toolbar-action{min-height:24px;padding:4px 10px;font-size:12px;line-height:1.4}
.device-toolbar .el-button+.el-button,.device-form .el-button+.el-button{margin-left:0}
.device-workspace{display:grid;grid-template-columns:260px minmax(0,1fr);flex:1;min-height:0}
.device-list{overflow:auto;border-right:1px solid var(--border);padding:16px 12px}
.device-list-header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;padding:0 4px 12px;border-bottom:1px solid var(--border)}
.device-list-header h2{font-size:15px;line-height:1.4;font-weight:650;overflow-wrap:anywhere}
.device-list-count,.device-empty{font-size:12px;line-height:1.4;color:var(--muted)}
.device-list-count{margin:4px 0 0}
.device-empty{padding:6px 4px}
.device-list .device-list-add{flex:none;width:30px;height:30px;margin:0;padding:0;border-radius:8px}
.device-list-add :deep(.device-toolbar-icon){margin-inline-end:0}
/* Align the 30px sidebar action with the first toolbar row, independently of the sidebar heading height. */
@media(min-width:641px){.device-list .device-list-add{align-self:flex-start;margin-block-start:2px}}
.device-list-item{display:grid;grid-template-columns:34px minmax(0,1fr);width:100%;align-items:start;gap:9px;margin:0 0 7px;padding:9px;border:1px solid var(--border);border-radius:9px;background:transparent;color:var(--text);text-align:left}
.device-list-glyph{display:grid;place-items:center;width:34px;height:34px;border-radius:7px;background:var(--surface-hover);color:var(--secondary)}
.device-list-identity{display:grid;gap:5px;min-width:0}
.device-list-row-title{display:flex;align-items:baseline;justify-content:space-between;gap:7px;min-width:0}
.device-list-item strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.device-list-identity time{font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums;line-height:1.3;overflow-wrap:anywhere}
.device-list-item small{flex:none;white-space:nowrap;color:var(--muted)}
.device-list-item:not(:disabled):not([aria-disabled="true"]):hover{background:var(--surface-hover)}
.device-list-item[aria-disabled="true"]:not(.selected){cursor:not-allowed}
.device-list-item.selected,.device-list-item.selected:hover{background:var(--selection);border-color:var(--accent)}
.device-list-item:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.device-detail{display:flex;flex-direction:column;min-height:0;min-width:0}.device-detail-content{padding:0 28px 28px;overflow:auto;min-height:0;min-width:0;flex:1}.device-row,.device-form{display:grid;gap:16px;min-width:0}.device-row h2{overflow-wrap:anywhere;font-size:20px}.device-row h3{font-size:13px;color:var(--muted)}
.device-detail-overview{display:flex;flex-direction:column}
.device-lan-addresses{align-self:flex-end;margin-block-start:auto;padding-block-start:24px;max-width:100%;text-align:end;color:var(--secondary)}
.device-lan-addresses h3{font-size:12px;font-weight:600;margin:0 0 5px}
.device-lan-addresses ul{display:grid;gap:3px;list-style:none;margin:0;padding:0;font-size:12px}
.device-row .el-tag{margin:2px 6px 2px 0;max-width:100%;height:auto;white-space:normal;overflow-wrap:anywhere}.device-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.device-delete-summary{display:flex;align-items:center;gap:8px;flex-wrap:wrap;overflow-wrap:anywhere}
.device-tokens{display:grid;gap:8px;max-width:620px;margin-block-start:16px}
.device-tokens header,.device-tokens li{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.device-tokens ul{list-style:none;margin:0;padding:0}
.device-tokens li{border-top:1px solid var(--border);padding:7px 0}
.device-tokens small{color:var(--muted)}
.device-toolbar-pairing{--pairing-control-height:28px;gap:10px}
.device-token-heading{display:flex;align-items:center;gap:10px;flex-wrap:wrap;max-width:100%;margin:0}
.device-token-heading .el-tag,.device-toolbar-pairing .device-toolbar-action{
  box-sizing:border-box;min-height:var(--pairing-control-height);height:auto;padding:3px 10px;font-size:13px;line-height:1.4
}
.device-token-heading .el-tag{
  justify-content:center;min-width:44px;max-width:100%;white-space:normal;overflow-wrap:anywhere
}
.device-toolbar-pairing .device-cancel-attention{
  border-color:var(--accent);background:var(--accent-subtle);color:var(--accent-text);
  animation:device-cancel-pulse 800ms ease-out
}
@keyframes device-cancel-pulse{
  from{box-shadow:0 0 0 0 var(--accent)}
  to{box-shadow:0 0 0 6px transparent}
}
@media(prefers-reduced-motion:reduce){
  .device-toolbar-pairing .device-cancel-attention{animation:none}
}
.device-inline-name{display:grid;gap:6px;max-width:420px;font-size:13px;color:var(--muted)}
/* Reserve two 24px tag rows, a 6px gap and 4px padding on each side. */
:is(.device-scope-editor,.device-new-form) :deep(.el-select__wrapper){min-height:62px}
:is(.device-scope-editor,.device-new-form) :deep(.el-select__selection){align-self:flex-start;min-height:24px}
/* Match the Host Markdown accent in each theme and keep the tag text readable. */
.device-manager :deep(.el-select__selected-item .el-tag){
  --el-tag-bg-color:light-dark(#8f4618,#bb6622);
  --el-tag-border-color:var(--el-tag-bg-color);
  --el-tag-text-color:light-dark(#fff5e6,#100a05);
  --el-tag-hover-color:light-dark(#6e3612,#8f4618)
}
.device-list-meta{display:flex;align-items:center;gap:5px;min-width:0}
.device-list-meta .device-meta-tag{flex:none;max-width:100%;height:auto;min-height:22px;margin:0;padding:2px 7px;font-size:12px;line-height:1.35;white-space:nowrap}
.device-list-meta .device-type-tag{flex:0 1 auto;min-width:0;overflow:hidden}
.device-type-tag :deep(.el-tag__content){overflow:hidden;text-overflow:ellipsis}
.guide-url{overflow-wrap:anywhere;white-space:normal;user-select:text}.device-guide canvas{justify-self:center;background:white;border-radius:6px;max-width:100%}
.device-guide{display:grid;grid-template-columns:minmax(0,1fr);align-items:start;gap:16px}.device-guide.has-qr{grid-template-columns:192px minmax(0,1fr)}.device-guide-copy{display:grid;align-content:start;gap:10px;min-width:0}.device-guide.has-qr .device-guide-copy{grid-column:2}.device-address{display:flex;align-items:center;gap:6px;min-width:0;width:fit-content;max-width:100%}.device-address .guide-url{flex:0 1 auto;min-width:0;font-size:12px;line-height:1.6}.device-copy-address{flex:none;width:32px;height:32px;padding:7px;margin:0}.device-guide details summary,.device-form details summary{cursor:pointer;color:var(--muted)}
.device-pairing-code{display:grid;gap:6px}.device-pairing-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;min-width:0}.device-pairing-row>span{white-space:nowrap}.device-pairing-code code{width:fit-content;padding:8px 16px;border:1px solid var(--border);border-radius:7px;background:var(--code-surface);color:var(--text);font-size:32px;letter-spacing:.2em;font-variant-numeric:tabular-nums;user-select:text}.device-refresh-code{flex:none;width:32px;height:32px;padding:7px;margin:0}.device-pairing-code small{line-height:1.6;color:var(--secondary)}
.device-field-row{display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:center;gap:12px}.device-scope-actions{display:flex;gap:8px}.device-certificate-copy{display:grid;gap:8px}.device-certificate-copy .el-button{height:auto;min-height:32px;white-space:normal;text-align:left;line-height:1.5;padding:8px 12px;max-width:100%}.device-certificate-copy small{color:var(--secondary);line-height:1.6}.device-pairing-code .el-button{justify-self:start}.device-advanced{display:grid;gap:12px}.device-advanced .guide-url{display:block;margin:8px 0}.device-manager :deep(.el-alert){margin-bottom:12px}
.device-instructions{display:grid;gap:20px;min-width:0;max-width:1160px;padding:4px 0}.device-instructions h2{font-size:18px;line-height:1.4}
.device-flow{display:grid;grid-template-columns:1fr;gap:14px;list-style:none;margin:0;padding:0;min-width:0}
.device-flow > li{display:grid;grid-template-columns:30px minmax(0,1fr);gap:8px 12px;padding:12px 0;min-width:0;overflow-wrap:anywhere}
.device-step-number{display:grid;grid-row:1/3;place-items:center;width:30px;height:30px;border:1px solid color-mix(in srgb,var(--accent) 30%,var(--border));border-radius:9px;background:var(--accent-subtle);color:var(--accent-text);font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.05em}
.device-flow h3{font-size:14px;font-weight:600;line-height:1.5}.device-flow p{font-size:12px;line-height:1.75;color:var(--secondary)}
.device-step-heading{display:flex;align-items:center;flex-wrap:wrap;gap:12px;min-width:0}
.device-flow > li > :not(.device-step-number){grid-column:2}
.device-flow > li > code{display:block;width:fit-content;max-width:100%;padding:10px 12px;border:1px solid var(--border);border-radius:7px;background:var(--code-surface);font-size:11px;line-height:1.7;color:var(--text);word-break:keep-all}
.trust-installation-steps{margin:0;padding-left:20px;list-style:decimal;font-size:12px;line-height:1.75;color:var(--secondary)}.trust-installation-steps li+li{margin-top:8px}
.trust-instructions h4{margin:0;color:var(--accent-text);font-size:12px;font-weight:500}.trust-instructions p{margin-top:10px}.trust-platform-guide{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;margin-top:16px}.trust-platform-tabs{min-width:0;--el-tabs-header-height:32px}
.trust-platform-tabs.el-tabs--card :deep(.el-tabs__nav){border:0}
.trust-platform-tabs.el-tabs--card :deep(.el-tabs__header .el-tabs__item.is-top){padding:0 12px;margin-top:0;border:1px solid transparent;border-radius:4px 4px 0 0}
.trust-platform-tabs.el-tabs--card :deep(.el-tabs__header .el-tabs__item.is-active){border-color:var(--border);border-bottom-color:var(--surface)}.trust-platform-guide [role=tabpanel] p:first-child{margin-top:0}
@media(max-width:640px){.device-field-row{grid-template-columns:minmax(0,1fr);gap:8px}.device-workspace{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}.device-list{max-height:32vh;border-right:0;border-bottom:1px solid var(--border)}.device-detail-content{padding:0 20px 20px}.device-toolbar{padding:16px 20px}.device-workspace{overflow:auto}.device-guide.has-qr{grid-template-columns:minmax(0,1fr)}.device-guide.has-qr .device-guide-copy{grid-column:auto}}
</style>


