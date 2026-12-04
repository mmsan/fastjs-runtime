<script setup lang="ts">
import { useConfigI18n } from '../i18n'
const { t, ui } = useConfigI18n()
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { ElAlert, ElButton, ElDialog, ElTooltip } from 'element-plus'
import { ConfigApiError, type BackupConfirmResult, type BackupPreview, type BackupStatus, type ConfigApi, type HostEvent } from '../api/contract'
import { automaticBackupReady, backupMessages, backupStatusError } from '../api/backup'
import { shouldAutoConfirmNativeRestore } from '../api/backup-confirmation'

const props = defineProps<{ api: ConfigApi; available: boolean; unified: boolean; disabled: boolean; expired: boolean; synthetic: boolean; sessionKey: string }>()
const emit = defineEmits<{ requestRestore: []; restored: []; expired: []; uncertain: []; busy: [value: boolean] }>()
const statusReadFailed = ref(false)
const directorySaving = ref(false), directoryDraftPath = ref('')
const visible = ref(false), busy = ref(false), error = ref(''), readError = ref(''), notice = ref(''), checked = ref(false), shown = ref(25)
const restoreState = ref<'preview' | 'submitting' | 'unknown' | 'retryable'>('preview')
const restorePending = computed(() => restoreState.value !== 'preview')
const status = shallowRef<BackupStatus | null>(null), preview = shallowRef<BackupPreview | null>(null)
let generation = 0, previewEpoch = 0, statusEpoch = 0, timer: ReturnType<typeof setTimeout> | undefined, mounted = true
const durableBlocked = computed(() => ['BACKUP_RESTORE_RECOVERY_REQUIRED', 'BACKUP_RESTORE_PENDING'].includes(status.value?.lastError ?? ''))
watch(durableBlocked, () => emit('busy', busy.value || restorePending.value || durableBlocked.value))
const unavailable = computed(() => !props.available || status.value?.state === 'unavailable')
const blocked = computed(() => props.disabled || busy.value || unavailable.value)
const setupRequired = computed(() => props.available && (!status.value || !status.value.directorySelected || status.value.state === 'setup-required'))
const backupError = computed(() => backupStatusError(status.value))
// These are configuration/readiness states, never proof of a completed backup.
const entryState = computed(() => {
  if (!props.available || props.expired || statusReadFailed.value || !status.value || status.value.state === 'unavailable') return 'unknown'
  if (backupError.value) return 'failed'
  if (!status.value.directorySelected || status.value.state === 'setup-required' || status.value.masterPasswordConfigured === false) return 'unconfigured'
  if (!automaticBackupReady(status.value)) return 'locked'
  if (status.value.pending || status.value.rotationWarning) return 'attention'
  return 'configured'
})
const entryHint = computed(() => entryState.value === 'failed' ? ui(backupMessages[backupError.value!]) : entryState.value === 'attention' ? ui(statusText.value) : t(`backup.entry.${entryState.value}`))
const hasBackupNotice = computed(() => entryState.value !== 'unknown' && (!!backupError.value || automaticBackupReady(status.value) && (status.value?.pending || status.value?.rotationWarning)))
const statusText = computed(() => {
  if (!props.available || status.value?.state === 'unavailable') return '备份设置暂不可用。'
  if (!status.value) return '正在读取备份设置…'
  if (backupError.value) return backupMessages[backupError.value]
  if (!status.value.directorySelected) return '请选择备份目录。'
  if (status.value.masterPasswordConfigured === false) return '请设置主密码。'
  if (status.value.state === 'unlock-required' || status.value.state === 'recovery-required') return '本次备份需要主密码验证。'
  if (status.value.rotationWarning) return '备份已保存，旧备份清理未完成。'
  if (status.value.pending) return '正在备份…'
  return '自动备份已开启'
})
const passwordManagementAvailable = computed(() => typeof props.api.manageBackupPassword === 'function' && typeof status.value?.masterPasswordConfigured === 'boolean')
const passwordActionLabel = computed(() => status.value?.masterPasswordConfigured === true ? '修改主密码' : '设置主密码')
const directoryDisplay = computed(() => directoryDraftPath.value || status.value?.directoryPath || (status.value?.directorySelected ? t('已选择目录') : ''))
const unlockRequired = computed(() => status.value?.state === 'unlock-required' || status.value?.state === 'recovery-required')
const canRunBackup = computed(() => !!status.value?.directorySelected && status.value.masterPasswordConfigured !== false && (status.value.state === 'ready' || unlockRequired.value))
const backupFailure = computed(() => !!backupError.value && !['BACKUP_RESTORE_RECOVERY_REQUIRED','BACKUP_RESTORE_PENDING'].includes(backupError.value))
function setBusy(value: boolean) { busy.value = value; emit('busy', value || restorePending.value || durableBlocked.value) }
function handleError(value: unknown, read = false) {
  const message = value instanceof ConfigApiError ? (backupMessages as Record<string,string>)[value.code] ?? value.message : '操作未完成。请检查主程序中的备份状态。'
  if (read) readError.value = message
  else error.value = message
  if (value instanceof ConfigApiError && value.code === 'SESSION_EXPIRED') emit('expired')
}
function forgetPreview() { clearTimeout(timer); preview.value = null; checked.value = false; shown.value = 25 }
function discardRemote(id: string) { if (!props.expired) void props.api.cancelBackup(id).catch(() => { /* The host also expires abandoned previews. Never confirm or retry. */ }) }
function invalidatePreview(message: string) {
  if (restorePending.value) { notice.value = '恢复结果尚待核实。保留原恢复计划，不要重新提交。'; return }
  ++previewEpoch
  const id = preview.value?.previewId
  forgetPreview()
  if (id) discardRemote(id)
  if (visible.value) notice.value = message
}
function setPreview(value: BackupPreview) {
  forgetPreview()
  if (value.expiresAt <= Date.now()) { discardRemote(value.previewId); error.value = backupMessages.BACKUP_PREVIEW_EXPIRED; return }
  preview.value = value
  timer = setTimeout(() => { invalidatePreview(backupMessages.BACKUP_PREVIEW_EXPIRED) }, Math.min(value.expiresAt - Date.now(), 2147483647))
}
async function action<T>(work: () => Promise<T>, done: (result: T, statusVersion: number) => void | Promise<void>, allowPendingRead = false) {
  if (busy.value || unavailable.value || props.expired || props.disabled && !allowPendingRead) return
  const current = generation, statusVersion = ++statusEpoch
  setBusy(true); error.value = ''; notice.value = ''
  try { const result = await work(); if (mounted && current === generation && !props.expired) await done(result, statusVersion) }
  catch (value) { if (mounted && current === generation) handleError(value) }
  finally { if (mounted && current === generation) setBusy(false) }
}
function updateStatus(value: BackupStatus, version: number) { if (version === statusEpoch) { status.value = value; statusReadFailed.value = false; readError.value = '' } }
async function refresh(confirmDirectory = false) {
  if (!props.available || props.expired) return
  const current = generation, version = ++statusEpoch
  try {
    const value = await props.api.getBackupStatus()
    if (mounted && current === generation && !props.expired) {
      updateStatus(value, version)
      // A fresh read can resolve a lost settings acknowledgement without replaying the write.
      if (version === statusEpoch && (!directorySaving.value || confirmDirectory) && directoryDraftPath.value && value.directoryPath === directoryDraftPath.value) {
        directoryDraftPath.value = ''; error.value = ''; notice.value = '已确认备份目录已保存。'
      }
    }
  }
  catch (value) { if (mounted && current === generation && version === statusEpoch) { statusReadFailed.value = true; handleError(value, true) } }
}
function open() { if ((props.disabled || busy.value) && !restorePending.value) return; visible.value = true; void refresh() }
function chooseDirectory() {
  if (blocked.value || props.expired) return
  const current = generation
  directorySaving.value = true
  void action(async () => {
    const draft = await props.api.stageBackupDirectory()
    if (draft.cancelled || !mounted || current !== generation || props.expired) return null
    directoryDraftPath.value = draft.directoryPath
    notice.value = '正在保存备份目录…'
    try { return await props.api.saveBackupDirectory(draft.directoryDraftId) }
    catch (value) {
      if (mounted && current === generation) notice.value = '备份目录保存未确认，所选目录已保留。请重新选择目录重试，或关闭后重新打开核对。'
      throw value
    }
  }, async (result, version) => {
    if (!result) {
      notice.value = directoryDraftPath.value ? '所选备份目录的保存结果尚未确认。请重新选择目录重试，或关闭后重新打开核对。' : ''
      return
    }
    updateStatus(result.status, version)
    if (version === statusEpoch && result.status.directoryPath === directoryDraftPath.value) {
      directoryDraftPath.value = ''
      notice.value = '备份目录已自动保存。'
      return
    }
    // A newer read/event may have overtaken this acknowledgement. Do not label its stale status as current.
    notice.value = '正在核对备份目录保存结果…'
    await refresh(true)
    if (mounted && current === generation && directoryDraftPath.value) notice.value = '所选备份目录的保存结果尚未确认。请重新选择目录重试，或关闭后重新打开核对。'
  }).finally(() => { if (mounted && current === generation) directorySaving.value = false })
}
function managePassword() {
  if (!passwordManagementAvailable.value || !props.api.manageBackupPassword) return
  const configured = status.value?.masterPasswordConfigured === true
  const current = generation
  void action(async () => {
    try { return await props.api.manageBackupPassword!() }
    catch (value) { if (mounted && current === generation && !props.expired) await refresh(); throw value }
  }, (result, version) => {
    updateStatus(result.status, version)
    notice.value = result.cancelled ? '已取消主密码操作。' : result.status.masterPasswordConfigured === true && result.state === 'ready' ? configured ? '主密码已修改。' : '主密码已设置。' : '主密码操作尚未完成。'
  })
}
function run() {
  if (!canRunBackup.value) return
  const current = generation
  void action(async (): Promise<{ status: BackupStatus; cancelled: boolean; saved?: boolean }> => {
    if (unlockRequired.value) {
      const result = await props.api.unlockBackup()
      if (result.cancelled || !mounted || current !== generation || props.expired || result.status.state !== 'ready') return { status: result.status, cancelled: result.cancelled }
    }
    const result = await props.api.runBackup()
    return { status: result, cancelled: false, saved: result.saved }
  }, (result, version) => {
    updateStatus(result.status, version)
    notice.value = result.cancelled ? '已取消备份，配置未改变。' : result.saved === undefined ? '本次备份尚未完成，请按主程序提示重试。' : result.saved ? props.synthetic ? '已模拟完成备份；没有创建任何备份文件。' : '加密备份已写入所选目录。' : !result.status.pending ? '内容未变，无需生成新的备份。' : '备份尚未完成，请查看状态后重试备份。'
  })
}
async function previewBackup() {
  if (blocked.value || restorePending.value) return
  visible.value = true
  const epoch = ++previewEpoch, current = generation, sessionKey = props.sessionKey
  let nativeConfirmedPreview: BackupPreview | undefined
  await action(async () => {
    const result = await props.api.previewBackup()
    if (!result.cancelled && (!mounted || current !== generation || epoch !== previewEpoch || props.expired)) { discardRemote(result.previewId); return { cancelled: true as const } }
    return result
  }, result => {
    if (epoch !== previewEpoch) return
    if (result.cancelled) notice.value = result.mainSettingsRestored === true ? '主程序偏好设置已恢复。若主程序提示仍有脚本配置待恢复，请按提示重启或稍后继续恢复。' : '已取消选择或认证，配置未恢复。'
    else { setPreview(result); if (result.nativeConfirmed === true) nativeConfirmedPreview = result }
  })
  if (nativeConfirmedPreview && shouldAutoConfirmNativeRestore(nativeConfirmedPreview.nativeConfirmed, {
    sessionCurrent: mounted && current === generation && props.sessionKey === sessionKey && !props.expired && !props.disabled && !unavailable.value,
    previewCurrent: epoch === previewEpoch && preview.value?.previewId === nativeConfirmedPreview.previewId,
    visible: visible.value,
    nonsynthetic: !props.synthetic,
    idle: !busy.value && !restorePending.value && restoreState.value === 'preview',
  })) {
    checked.value = true
    void confirm()
  }
}
function completeRestore(result: BackupConfirmResult) {
  restoreState.value = 'preview'; forgetPreview()
  notice.value = props.synthetic ? '已模拟确认恢复；没有读取或修改真实配置。' : `恢复已提交：${result.restored} 项已恢复，${result.retained} 项保留为不活动记录。`
  if (result.warnings.length) notice.value += ` ${result.warnings.join(' ')}`
  emit('restored'); void refresh()
}
async function confirm() {
  const item = preview.value
  if (!item || !checked.value || blocked.value || !['preview', 'retryable'].includes(restoreState.value)) return
  if (item.expiresAt <= Date.now()) { invalidatePreview(backupMessages.BACKUP_PREVIEW_EXPIRED); return }
  restoreState.value = 'submitting'; clearTimeout(timer)
  await action(async () => {
    try { return await props.api.confirmBackup(item.previewId) }
    catch (value) {
      if (value instanceof ConfigApiError && value.code === 'BACKUP_RESTORE_RETRYABLE') restoreState.value = 'retryable'
      else if (value instanceof ConfigApiError && !['OUTCOME_UNKNOWN', 'NETWORK_ERROR', 'SESSION_EXPIRED', 'BACKUP_RESTORE_RECOVERY_REQUIRED', 'BACKUP_RESTORE_PENDING'].includes(value.code)) { restoreState.value = 'preview'; forgetPreview() }
      else restoreState.value = 'unknown'
      throw value
    }
  }, completeRestore)
}
async function resolveRestore() {
  const item = preview.value
  if (!item || busy.value || unavailable.value || props.expired || restoreState.value !== 'unknown') return
  await action(() => props.api.resolveBackup(item.previewId), result => {
    if (result.status === 'committed') completeRestore(result.result)
    else if (result.status === 'not-committed') { restoreState.value = 'retryable'; notice.value = '主程序已确认未提交。可以重试原恢复计划。' }
    else notice.value = '恢复结果仍未确认。原计划已保留，请稍后再次核实，不要重复提交。'
  }, true)
}
function close() {
  if (directorySaving.value) { notice.value = '正在保存备份目录，请稍候…'; return }
  visible.value = false
  // Closing only hides an in-flight restore; retain its receipt and accept a genuine acknowledgement.
  if (restorePending.value) return
  const id = preview.value?.previewId
  ++generation; ++previewEpoch; ++statusEpoch; forgetPreview()
  props.api.cancelBackupDialogRequest?.(); setBusy(false)
  if (id && !props.expired && props.available) discardRemote(id)
}
function handleHostEvent(event: HostEvent) {
  if (event.type === 'backup-status') updateStatus(event.status, ++statusEpoch)
  if (event.type === 'connection-restored') void refresh()
  if (event.type === 'configuration-changed') invalidatePreview('配置已更新。请重新选择备份并预览后确认。')
  if (event.type === 'connection-lost') {
    statusReadFailed.value = true; directorySaving.value = false; ++statusEpoch
    invalidatePreview('事件连接已中断。请恢复连接后重新预览。')
    if (!restorePending.value) { ++generation; ++statusEpoch; props.api.cancelBackupDialogRequest?.(); setBusy(false) }
  }
}
watch(() => [props.sessionKey, props.available, props.expired] as const, () => {
  ++generation; ++previewEpoch; ++statusEpoch; directorySaving.value = false; directoryDraftPath.value = ''; props.api.cancelBackupDialogRequest?.(); if (!restorePending.value) forgetPreview(); setBusy(false); status.value = null; statusReadFailed.value = false; readError.value = ''
  if (props.expired || !props.available) { if (restorePending.value) { notice.value = '会话已失效，恢复结果尚待核实。不要重新提交；请在主程序检查当前状态。'; emit('uncertain') } else visible.value = false; return }
  void refresh()
}, { immediate: true })
onBeforeUnmount(() => { mounted = false; ++generation; ++previewEpoch; clearTimeout(timer); props.api.cancelBackupDialogRequest?.(); const id = preview.value?.previewId; if (id && !restorePending.value) discardRemote(id) })
defineExpose({ previewBackup, handleHostEvent })
</script>
<template>
  <div class="backup-tools"><ElTooltip :trigger="['hover', 'focus']" :content="entryHint" popper-class="backup-entry-tooltip" placement="bottom" :show-after="200" :hide-after="0" :popper-options="{ modifiers: [{ name: 'preventOverflow', options: { padding: 12 } }] }"><span class="backup-entry-control" :tabindex="(disabled || busy) && !restorePending ? 0 : undefined" role="group" :aria-label="t('备份与恢复')" aria-describedby="backup-entry-description"><ElButton text size="small" class="backup-entry" :class="{ 'needs-backup-setup': entryState === 'unconfigured' }" :data-backup-state="entryState" :disabled="(disabled || busy) && !restorePending" aria-describedby="backup-entry-description" @click="open"><svg v-if="entryState !== 'configured'" class="backup-entry-icon" viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="8" /><path d="M10 5v6m0 2v2" /></svg>{{ t("备份与恢复") }}</ElButton></span></ElTooltip><span id="backup-entry-description" class="backup-entry-description">{{ entryHint }}</span><span v-if="hasBackupNotice" class="backup-indicator" role="status">{{ backupFailure ? t("备份失败") + "：" : "" }}{{ ui(statusText) }}</span></div>
  <ElDialog :model-value="visible" width="760px" align-center style="max-width: calc(100vw - 32px); max-height: calc(100dvh - 32px); overflow-y: auto" :close-on-click-modal="!busy && !restorePending" :close-on-press-escape="!directorySaving" :show-close="!directorySaving" @update:model-value="!$event && close()">
    <template #header="{ titleId, titleClass }">
      <div class="backup-dialog-heading">
        <span :id="titleId" :class="titleClass">{{ t('备份与恢复') }}</span>
        <span v-if="entryState === 'configured' && !error && !readError" class="backup-enabled-badge" role="status">{{ t('自动备份已开启') }}</span>
      </div>
    </template>
    <div class="backup-panel">
      <p v-if="synthetic" class="backup-simulation">{{ t("合成演示：仅模拟状态和确认流程，不读取、创建或恢复真实备份文件。") }}</p>
      <p v-if="!error && !readError && statusText !== '请选择备份目录。' && statusText !== '自动备份已开启'" class="backup-status" role="status">{{ ui(statusText) }}</p>
      <ElAlert v-if="error || readError" :title="ui(error || readError)" type="error" :closable="false" />
      <p v-if="notice" role="status">{{ ui(notice) }}</p>
      <template v-if="!preview">
        <section class="backup-section">
          <button type="button" class="backup-directory-picker" :disabled="blocked || expired" :aria-busy="busy || undefined" :aria-label="directoryDisplay ? `${t('自动备份目录')}: ${directoryDisplay}` : t('自动备份目录')" :title="directoryDisplay || t('请选择备份目录')" @click="chooseDirectory">
            <span class="backup-directory-value" :class="{ 'is-placeholder': !directoryDisplay }">{{ directoryDisplay || t('请选择备份目录') }}</span>
            <!-- IconFont.directory (U+E799), Host 25f2352; outline verified against current Host font. -->
            <svg viewBox="0 0 1024 1024" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false"><path transform="translate(0 896) scale(1 -1)" d="M914 476 916 574Q916 604 901.0 630.0Q886 656 860.0 671.5Q834 687 804 687H508L393 792H164Q133 792 107.5 776.5Q82 761 66.5 735.5Q51 710 51 679V89Q51 58 66.5 32.5Q82 7 107.5 -8.5Q133 -24 164 -24L806 -23Q850 -22 881.0 9.0Q912 40 914 84L1021 476ZM890 369 813 96 812 89Q812 73 801.0 62.0Q790 51 774 51H312L410 369ZM126 679Q126 695 137.0 706.0Q148 717 164 717H364L479 612H804Q819 612 830.0 600.5Q841 589 841 574V476L322 475L193 51H164Q148 51 137.0 62.0Q126 73 126 89Z" /></svg>
          </button>
          <div class="backup-actions">
            <ElButton v-if="passwordManagementAvailable" :disabled="blocked" @click="managePassword">{{ ui(passwordActionLabel) }}</ElButton>
            <ElButton type="primary" :disabled="blocked || !!directoryDraftPath || !canRunBackup" @click="run"><svg class="backup-action-icon" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false"><path transform="translate(0 14)" d="M14.297,-4.797C14.13,-4.797 13.99,-4.74 13.875,-4.625 13.76,-4.51 13.703,-4.37 13.703,-4.203L13.703,-1.203C13.703,-1.036 13.643,-0.893 13.523,-0.773 13.404,-0.654 13.26,-0.594 13.094,-0.594L2.906,-0.594C2.74,-0.594 2.596,-0.654 2.477,-0.773 2.357,-0.893 2.297,-1.036 2.297,-1.203L2.297,-4.203C2.297,-4.37 2.24,-4.51 2.125,-4.625 2.01,-4.74 1.87,-4.797 1.703,-4.797 1.536,-4.797 1.393,-4.74 1.273,-4.625 1.154,-4.51 1.094,-4.37 1.094,-4.203L1.094,-1.203C1.094,-0.88 1.174,-0.581 1.336,-0.305 1.497,-0.029 1.716,0.19 1.992,0.352 2.268,0.513 2.568,0.594 2.891,0.594L13.094,0.594C13.427,0.594 13.729,0.513 14,0.352 14.271,0.19 14.487,-0.029 14.648,-0.305 14.81,-0.581 14.891,-0.88 14.891,-1.203L14.891,-4.203C14.901,-4.37 14.846,-4.51 14.727,-4.625 14.607,-4.74 14.464,-4.797 14.297,-4.797z M5.031,-8.188L7.406,-10.547 7.406,-3C7.406,-2.833 7.464,-2.693 7.578,-2.578 7.693,-2.464 7.833,-2.406 8,-2.406 8.167,-2.406 8.307,-2.464 8.422,-2.578 8.536,-2.693 8.594,-2.833 8.594,-3L8.594,-10.547 10.969,-8.188C11.083,-8.073 11.224,-8.016 11.391,-8.016 11.557,-8.016 11.698,-8.073 11.812,-8.188 11.927,-8.302 11.984,-8.443 11.984,-8.609 11.984,-8.776 11.927,-8.917 11.812,-9.031L8.422,-12.422C8.339,-12.505,8.24,-12.557,8.125,-12.578L8.125,-12.594C8.083,-12.594 8.042,-12.594 8,-12.594 7.958,-12.594 7.922,-12.594 7.891,-12.594L7.875,-12.578C7.76,-12.557,7.661,-12.505,7.578,-12.422L4.188,-9.031C4.073,-8.917 4.016,-8.776 4.016,-8.609 4.016,-8.443 4.073,-8.302 4.188,-8.188 4.302,-8.073 4.443,-8.016 4.609,-8.016 4.776,-8.016 4.917,-8.073 5.031,-8.188z"/></svg>{{ t('backup.action.now') }}</ElButton>
            <ElButton :disabled="blocked" @click="emit('requestRestore')"><svg class="backup-action-icon" viewBox="0 0 1024 1024" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false"><path transform="translate(0 896) scale(1 -1)" d="M915 307Q899 307 888.0 296.0Q877 285 877 269V77Q877 61 865.5 49.5Q854 38 838 38H186Q170 38 158.5 49.5Q147 61 147 77V269Q147 285 136.0 296.0Q125 307 109.0 307.0Q93 307 81.5 296.0Q70 285 70 269V77Q70 46 85.5 19.5Q101 -7 127.5 -22.5Q154 -38 185 -38H838Q870 -38 896.0 -22.5Q922 -7 937.5 19.5Q953 46 953 77V269Q954 285 942.5 296.0Q931 307 915 307ZM702 436 550 285V768Q550 784 539.0 795.0Q528 806 512.0 806.0Q496 806 485.0 795.0Q474 784 474 768V285L322 436Q311 447 295.0 447.0Q279 447 268.0 436.0Q257 425 257.0 409.0Q257 393 268 382L485 165Q493 157 504 154Q508 154 512.0 154.0Q516 154 519 154L520 155Q531 157 539 165L756 382Q767 393 767.0 409.0Q767 425 756.0 436.0Q745 447 729.0 447.0Q713 447 702 436Z" /></svg>{{ t('backup.action.restore') }}</ElButton>
          </div>
          <p v-if="unified" class="backup-detail">
            {{ t('备份文件统一保存至所选目录，包含主程序偏好设置、脚本配置、脚本凭据和 API 设备授权信息（不含脚本源文件）。') }}<br>
            {{ t('备份中的敏感信息由主密码加密保护。') }}
          </p>
          <p v-else class="backup-detail">{{ t('备份保存在所选目录，可在这里手动恢复。备份中的密码、密钥等敏感配置由主密码加密保护。') }}</p>
        </section>
      </template>
      <template v-else>
        <h3>{{ t("恢复预览 · {count} 项", {count: preview.records.length}) }}</h3>
        <p>{{ preview.nativeConfirmed ? t('主程序已确认恢复，正在继续提交脚本配置和凭据。') : t("此预览已认证，但尚未写入配置。请检查字段和凭据数量、待调整项及启用偏好的来源，再单独确认。") }}</p>
        <div class="backup-records">
          <article v-for="(record, index) in preview.records.slice(0, shown)" :key="`${record.id}:${index}`">
            <strong>{{ record.name || record.id }}</strong>
            <p>{{ ({ inactive: t('保留为不活动记录'), 'needs-adjustment': t('需要在本机调整，暂不能运行'), ready: t('配置可恢复') })[record.status] }} · {{ t("{fields} 项配置 · {secrets} 项凭据", {fields: record.fields, secrets: record.secrets}) }}</p>
            <p>{{ t("启用偏好：") }}{{ ({ 'retained-inactive': t('不活动记录，不授予运行权限'), 'current-manual': t('保留当前手动选择'), 'current-legacy': t('保留当前历史状态'), 'backup-preference': t('采用备份中的偏好，仍受主程序校验约束') })[record.preference] }}<span v-if="record.enabledPreference !== undefined">（{{ record.enabledPreference ? t('启用') : t('停用') }}）</span></p>
            <p v-if="record.adjustmentFields?.length">{{ t("待调整字段：{fields}", {fields: record.adjustmentFields.join(", ")}) }}</p>
          </article>
          <ElButton v-if="shown < preview.records.length" text @click="shown += 25">{{ t("查看更多（{shown}/{total}）", {shown, total: preview.records.length}) }}</ElButton>
        </div>
        <p v-for="(warning, index) in preview.warnings" :key="index">{{ ui(warning) }}</p>
        <label v-if="!restorePending" class="backup-confirm"><input v-model="checked" type="checkbox" :disabled="blocked" />{{ t("我已检查预览，确认恢复这些配置和凭据") }}</label>
      </template>
    </div>
    <template #footer>
      <span v-if="busy" class="backup-wait" role="status">{{ t("正在等待主程序…") }}</span>
      <ElButton v-if="preview && !restorePending" type="primary" :disabled="blocked || !checked" @click="confirm">{{ t("确认恢复") }}</ElButton>
      <ElButton v-if="restoreState === 'unknown'" type="primary" :disabled="busy || unavailable || expired" @click="resolveRestore">{{ t("核实恢复结果") }}</ElButton>
      <ElButton v-if="restoreState === 'retryable'" type="primary" :disabled="blocked || !preview || preview.expiresAt <= Date.now()" @click="confirm">{{ t("重试原恢复计划") }}</ElButton>
    </template>
  </ElDialog>
</template>
<style scoped>
.backup-dialog-heading{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;min-width:0}
.backup-enabled-badge{max-width:100%;padding:2px 8px;border:1px solid #a9d9b8;border-radius:999px;background:#e7f6ec;color:#216339;font-size:12px;font-weight:500;line-height:1.4;overflow-wrap:anywhere}
:global([data-theme="dark"] .backup-enabled-badge){border-color:#386449;background:#1c3828;color:#9ee3b5}
@media(forced-colors:active){.backup-enabled-badge{border-color:CanvasText;background:Canvas;color:CanvasText}}
.backup-entry-control{display:inline-flex;min-width:0;max-width:100%;border-radius:4px}
.backup-entry{min-width:0;max-width:100%}
:global(.backup-entry-tooltip){max-width:min(320px,calc(100vw - 24px));overflow-wrap:anywhere;line-height:1.5}
.backup-entry-control:focus-visible,.backup-entry:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.backup-entry-icon{margin-right:4px;flex-shrink:0}
.backup-entry.needs-backup-setup{color:#b42318;background:#fff0ee;font-weight:600}
.backup-entry.needs-backup-setup:not(:disabled):hover{color:#8a1c13;background:#ffe0dc}
:global([data-theme="dark"] .backup-entry.needs-backup-setup){color:#ffb4ab;background:#482320}
:global([data-theme="dark"] .backup-entry.needs-backup-setup:not(:disabled):hover){color:#ffd1cb;background:#5c2b26}
.backup-entry-description{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.backup-tools{display:flex;align-items:center;gap:6px}.backup-indicator{max-width:240px;font-size:11px;line-height:1.5;color:var(--muted)}.backup-panel{display:flex;flex-direction:column;gap:14px;line-height:1.7}.backup-panel p,.backup-panel h3{margin:0}.backup-section{display:flex;flex-direction:column;gap:10px;padding:14px 0;border-bottom:1px solid var(--border)}.backup-section h3{font-size:14px}.backup-detail,.backup-wait{color:var(--muted);font-size:12px}.backup-actions{display:flex;flex-wrap:wrap;gap:8px}.backup-actions .el-button{margin-left:0}.backup-simulation{color:var(--accent-text)}.backup-records{max-height:300px;overflow:auto;border:1px solid var(--border);border-radius:6px}.backup-records article{padding:12px;border-bottom:1px solid var(--border);overflow-wrap:anywhere}.backup-records p{font-size:12px;color:var(--muted)}.backup-confirm{display:flex;align-items:flex-start;gap:8px}.backup-confirm input{margin-top:6px}


.backup-status{font-size:13px;color:var(--text-muted);margin:0}
.backup-section{padding:14px 0;border:0;border-top:0}
.backup-section h3{margin:0 0 10px;font-size:14px}
.backup-actions{display:flex;flex-wrap:wrap;gap:8px}
.backup-actions .el-button{margin:0}
.backup-panel{gap:12px}
.backup-directory-picker{display:flex;align-items:center;gap:10px;width:100%;min-width:0;min-height:32px;padding:5px 11px;border:1px solid var(--input-border);border-radius:6px;background:var(--input-surface);color:var(--text);text-align:left;line-height:1.5}
.backup-directory-picker:not(:disabled):hover{border-color:var(--accent)}
.backup-directory-picker:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.backup-directory-picker:disabled{cursor:not-allowed;opacity:.6}
.backup-directory-value{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.backup-directory-value.is-placeholder{color:var(--placeholder-text);opacity:.75}
.backup-directory-picker:focus-visible .backup-directory-value{white-space:normal;overflow-wrap:anywhere}
.backup-directory-picker svg{flex-shrink:0;color:var(--muted)}
@media(forced-colors:active){.backup-directory-value.is-placeholder{color:GrayText;opacity:1}}
.backup-action-icon{flex:none;margin-right:6px}
</style>

<style scoped>
.backup-actions{justify-content:flex-end;order:2;margin-top:4px}.backup-actions .el-button{min-height:36px;height:auto;max-width:100%;padding:8px 16px;white-space:normal}.backup-actions .el-button :deep(> span){min-width:0;overflow-wrap:anywhere}.backup-detail{order:1}.backup-directory-picker{min-height:36px}.backup-section{padding:0}
.backup-action-icon{flex:none;margin-right:6px}
</style>
