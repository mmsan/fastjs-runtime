import { ConfigApiError, type BackupCode, type BackupPreviewResult, type BackupStatus } from './contract'
import { validMainSettingsRestoredFlag, validNativeConfirmationFlag } from './backup-confirmation'

export const backupMessages: Record<BackupCode, string> = {
  BACKUP_INVALID: '备份未通过校验或认证，未恢复任何配置。请检查备份文件是否完整。',
  BACKUP_DIRECTORY_INVALID: '备份目录无法访问或已更改，请重新选择可访问的本地目录。',
  BACKUP_DIRECTORY_UNAVAILABLE: '当前主程序不支持保存备份目录，请更新主程序后重试。',
  BACKUP_DIRECTORY_DRAFT_EXPIRED: '目录选择已失效，请重新选择并保存目录。',
  BACKUP_STATUS_READ_FAILED: '读取备份状态失败，请重试；此错误不表示主程序缺少加密备份能力。',
  BACKUP_UNAVAILABLE: '当前主程序未提供加密备份能力。',
  BACKUP_SETUP_REQUIRED: '请在主程序安全窗口中设置已有主密码恢复机制，再启用备份。',
  BACKUP_UNLOCK_REQUIRED: '请在主程序安全窗口中解锁主密码。',
  BACKUP_WRITE_FAILED: '配置已保存，但备份失败。请重试备份，无需再次保存配置。',
  BACKUP_PREVIEW_EXPIRED: '恢复预览已过期。请重新选择备份并认证。',
  BACKUP_CONFIRM_REQUIRED: '恢复需要单独确认，请重新预览后确认恢复。',
  BACKUP_RECONCILE_FAILED: '配置已保存，但备份记录整理未完成。请稍后重试备份，无需再次保存配置。',
  BACKUP_RESTORE_RECOVERY_REQUIRED: '主程序需要先核实或修复恢复状态。请在主程序处理，不要重新提交恢复。',
  BACKUP_RESTORE_PENDING: '已有恢复操作尚待核实。请先核实原恢复结果，不要重新提交。',
  BACKUP_RESTORE_RETRYABLE: '主程序已确认本次配置写入回滚。可以使用同一份已确认的恢复计划重试。',
  BACKUP_LIMIT: '备份超出主程序允许的大小或条目数量。',
}
const states = new Set(['ready', 'setup-required', 'unlock-required', 'recovery-required', 'unavailable'])
export function automaticBackupReady(status: BackupStatus | null | undefined): boolean {
  return status?.directorySelected === true && status.state === 'ready'
}
const restoreErrors = new Set(['BACKUP_RESTORE_RECOVERY_REQUIRED', 'BACKUP_RESTORE_PENDING'])
export function backupStatusError(status: BackupStatus | null | undefined): BackupCode | undefined {
  const code = status?.lastError
  if (!code || !Object.hasOwn(backupMessages, code)) return undefined
  if (restoreErrors.has(code)) return code
  if (!automaticBackupReady(status) || ['BACKUP_SETUP_REQUIRED', 'BACKUP_UNLOCK_REQUIRED', 'BACKUP_UNAVAILABLE'].includes(code)) return undefined
  return code
}
export function normalizeBackupStatus(raw: any): BackupStatus {
  if (!raw || raw.format !== 1 || !states.has(raw.state)) throw new ConfigApiError('BACKUP_STATUS_READ_FAILED', backupMessages.BACKUP_STATUS_READ_FAILED)
  const status: BackupStatus = { format: 1, state: raw.state, directorySelected: raw.directorySelected === true, pending: false, defaultRetention: Number.isSafeInteger(raw.defaultRetention) && raw.defaultRetention > 0 ? raw.defaultRetention : 10 }
  if (automaticBackupReady(status)) { status.pending = raw.pending === true; if (raw.rotationWarning === true) status.rotationWarning = true }
  const error = backupStatusError({ ...status, lastError: raw.lastError })
  if (error) status.lastError = error
  if (typeof raw.masterPasswordConfigured === 'boolean') status.masterPasswordConfigured = raw.masterPasswordConfigured
  if (status.directorySelected && typeof raw.directoryPath === 'string' && raw.directoryPath.length > 0 && raw.directoryPath.length <= 32000 && !/[\u0000-\u001f\u007f-\u009f]/.test(raw.directoryPath)) status.directoryPath = raw.directoryPath
  return status
}
/** Project only review metadata. Backup bytes, rejected values, paths and credentials never reach controls. */
export function normalizeBackupPreview(raw: any): BackupPreviewResult {
  if (!validNativeConfirmationFlag(raw?.nativeConfirmed) || !validMainSettingsRestoredFlag(raw?.cancelled, raw?.mainSettingsRestored)) throw new ConfigApiError('BACKUP_INVALID', backupMessages.BACKUP_INVALID)
  if (raw?.cancelled === true) return { cancelled: true, ...(raw.mainSettingsRestored === undefined ? {} : { mainSettingsRestored: raw.mainSettingsRestored }) }
  if (raw?.cancelled !== false || raw.format !== 1 || typeof raw.previewId !== 'string' || !raw.previewId || !Number.isFinite(raw.expiresAt) || !Array.isArray(raw.records) || raw.records.length > 10000) throw new ConfigApiError('BACKUP_INVALID', backupMessages.BACKUP_INVALID)
  const records = raw.records.map((record: any) => {
    if (!record || typeof record.id !== 'string' || typeof record.name !== 'string' || !['inactive', 'needs-adjustment', 'ready'].includes(record.status) || !['retained-inactive', 'current-manual', 'current-legacy', 'backup-preference'].includes(record.preference) || !Number.isSafeInteger(record.fields) || record.fields < 0 || !Number.isSafeInteger(record.secrets) || record.secrets < 0) throw new ConfigApiError('BACKUP_INVALID', backupMessages.BACKUP_INVALID)
    return { id: record.id, name: record.name, status: record.status, fields: record.fields, secrets: record.secrets, preference: record.preference, ...(typeof record.enabledPreference === 'boolean' ? { enabledPreference: record.enabledPreference } : {}), ...(Array.isArray(record.adjustmentFields) ? { adjustmentFields: record.adjustmentFields.filter((key: unknown) => typeof key === 'string') } : {}) }
  })
  return { cancelled: false, format: 1, previewId: raw.previewId, expiresAt: raw.expiresAt, ...(raw.nativeConfirmed === undefined ? {} : { nativeConfirmed: raw.nativeConfirmed }), records, warnings: Array.isArray(raw.warnings) ? raw.warnings.filter((warning: unknown) => typeof warning === 'string') : [] }
}
