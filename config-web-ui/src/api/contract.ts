import type { DeviceAuthorizationApi } from './device-authorization'
import type { ConfigLocale } from '../i18n'
/** UI contract. IDs are opaque: only the trusted host canonicalizes identities. */
export type Theme = 'light' | 'dark'
export type JsonValue = null | string | number | boolean | JsonValue[] | { [key: string]: JsonValue }
export type ScalarType = 'string' | 'text' | 'number' | 'bool' | 'boolean' | 'dir' | 'file' | 'date' | 'datetime' | 'time'
export type FieldType = ScalarType | 'password' | `list<${ScalarType}>` | 'yaml'
/** bool is the declaration name; existing transport/storage uses boolean. */
export function normalizeFieldType(type: unknown): FieldType | null {
  if (typeof type !== 'string') return null
  const value = type.replace(/^bool$/, 'boolean').replace(/^list<bool>$/, 'list<boolean>')
  return ['string', 'text', 'number', 'boolean', 'dir', 'file', 'date', 'datetime', 'time', 'password', 'yaml'].includes(value) || /^list<(string|text|number|boolean|dir|file|date|datetime|time)>$/.test(value) ? value as FieldType : null
}
export interface ConfigurationOpenRequest { requestId: string; entry?: 'apiDevices'; id?: string; fieldKey?: string; reviewIds?: string[]; nativeRecovery?: boolean }
export interface ConfigSession {
  entry?: 'apiDevices'
  windowManaged?: boolean
  openRequest?: ConfigurationOpenRequest
  locale?: ConfigLocale
  effectiveTheme: Theme
  sessionId: string
  initialScriptId?: string
  /** Trusted field selection is bound to initialScriptId by the host. */
  initialFieldKey?: string
  initialReviewIds?: string[]
  expiresAt: string
  environment: 'host' | 'synthetic'
  readOnly?: boolean
  readOnlyReason?: string
  capabilities?: { apiDevices?: boolean; apiDeviceLink?: boolean; apiDeviceInlineLink?: boolean; apiDeviceCodePairing4?: boolean; apiDeviceCertificateFileCopy?: boolean; apiDeviceScopeEdit?: boolean; apiDeviceZeroScope?: boolean; apiDeviceZeroRegistration?: boolean; apiDeviceLinkReconcile?: boolean; apiDeviceTokens?: boolean; apiDeviceLinkScan?: boolean; apiDevicePause?: boolean; apiDeviceSingleState?: boolean; apiDeviceInlineName?: boolean; apiDeviceInlineRevoke?: boolean; save: boolean; secretWrite: boolean; production: boolean; pickPath?: boolean; backup?: boolean; backupUnified?: boolean; backupPasswordManagement?: boolean; scriptPackage?: boolean; trustModes?: boolean }
}
export interface ScriptSummary {
  revision?: string
  trust?: { mode: 'strict' | 'developer'; approval: 'formal' | 'temporary' | 'review-required' | 'developer' | 'disabled' | 'unsupported-format'; supported?: boolean; temporaryExpiresAtMs: number | null; manualState: 'unset' | 'enabled' | 'disabled' }

  id: string
  displayId: string
  idEncoding: string
  identityState?: 'missing'
  mainCommand: string
  fileName: string
  /** Host-provided registered root identity and relative path; never an absolute machine path. */
  rootId?: string
  rootLabel?: string
  relativePath?: string
  /** Trusted source classification; missing metadata never permits package export. */
  sourceKind?: 'private' | 'public' | 'unknown'
  canExportScriptPackage?: boolean
  category: string
  state: 'enabled' | 'disabled' | 'pending' | 'conflict'
  /** Readiness is independent of the explicit execution grant above. */
  configurationState?: 'ready' | 'needs-configuration' | 'needs-adjustment'
  adjustmentFields?: string[]
  missingRequiredFields?: string[]
  fieldCount: number
}
export interface ScriptPage { items: ScriptSummary[]; nextCursor: string | null; total: number }
export interface ConfigField {
  key: string
  label: string
  description?: string
  type: FieldType
  /** Validated original declaration, for optional controls; storage still follows type. */
  declaredType?: string
  required?: boolean
  /** Host-required deficiency; false on optional fields does not imply a value. */
  isMissing?: boolean
  /** Restored content requires local review; contains no rejected value. */
  needsAdjustment?: boolean
  hasOverride: boolean
  /** Secret fields MUST NOT include value/defaultValue. */
  value?: JsonValue
  defaultValue?: JsonValue
  hasValue?: boolean
  /** Presence only. Secret default contents must never leave the host. */
  hasDefaultValue?: boolean
  yamlText?: string
}
export interface ChildAlias { selector: string; sourceName: string; alias: string | null }
export interface ScriptOrigin { entryKind: 'local' | 'installed'; firstSeen: number; acquiredAt: number | null; installedAt?: number }
export interface ScriptDetails extends ScriptSummary {
  /** Host source-content fingerprint, never a path or source bytes. */
  sourceRevision?: string
  description: string
  isNewConfiguration?: boolean
  installationReviewRequired?: boolean
  installationReviewInvalid?: boolean
  revision: string
  mainAlias?: string | null
  childAliases?: ChildAlias[]
  origin?: ScriptOrigin | null
  developmentApprovalBypassed?: boolean
  fields: ConfigField[]
  editor: { available: boolean; label: string; reason?: string }
  yaml?: { text: string; revision: string; diagnostics: string[] }
  readOnlyReason?: string
}
export type Mutation = { action: 'unchanged' } | { action: 'reset' } | { action: 'set'; value: JsonValue; yamlText?: string }
export interface SaveRequest { revision: string; changes: Record<string, Mutation>; state?: 'enabled' | 'disabled'; mainAlias?: string | null; childAliases?: Array<{ selector: string; alias: string | null }> }
export interface ExportDocument { format: 1; entries: Array<{ id: string; libraryId: string; relativePath: string; values: Record<string, JsonValue>; aliases: Record<string, string> }> }
export interface ImportRequest { id: string; revision: string; aliases: Record<string, string>; changes: Array<{ key: string; op: 'set' | 'reset'; value?: JsonValue }> }
export interface ImportPreview { format: 1; requests: ImportRequest[]; skipped?: Array<{ id: string; reason: string }>; warnings: string[] }
export interface SaveResult { details?: ScriptDetails; warnings?: string[]; committed?: boolean; requiresReload?: boolean }
export interface ScriptPackageStatus { status: 'pending' | 'saved' | 'cancelled' | 'failed'; issues: Array<{kind: 'sensitive-content' | 'privacy-scan-incomplete' | 'dependency-unresolved'; path: string; line: number}> }
export type BackupCode = 'BACKUP_INVALID' | 'BACKUP_DIRECTORY_INVALID' | 'BACKUP_DIRECTORY_UNAVAILABLE' | 'BACKUP_DIRECTORY_DRAFT_EXPIRED' | 'BACKUP_STATUS_READ_FAILED' | 'BACKUP_UNAVAILABLE' | 'BACKUP_SETUP_REQUIRED' | 'BACKUP_UNLOCK_REQUIRED' | 'BACKUP_WRITE_FAILED' | 'BACKUP_PREVIEW_EXPIRED' | 'BACKUP_CONFIRM_REQUIRED' | 'BACKUP_LIMIT' | 'BACKUP_RECONCILE_FAILED' | 'BACKUP_RESTORE_RETRYABLE' | 'BACKUP_RESTORE_RECOVERY_REQUIRED' | 'BACKUP_RESTORE_PENDING'
export interface BackupStatus { format: 1; state: 'ready' | 'setup-required' | 'unlock-required' | 'recovery-required' | 'unavailable'; masterPasswordConfigured?: boolean; directorySelected: boolean; directoryPath?: string; pending: boolean; defaultRetention: number; rotationWarning?: boolean; lastError?: BackupCode }
export interface BackupRecord { id: string; name: string; status: 'inactive' | 'needs-adjustment' | 'ready'; fields: number; secrets: number; adjustmentFields?: string[]; preference: 'retained-inactive' | 'current-manual' | 'current-legacy' | 'backup-preference'; enabledPreference?: boolean }
export interface BackupPreview { cancelled: false; previewId: string; format: 1; expiresAt: number; nativeConfirmed?: boolean; records: BackupRecord[]; warnings: string[] }
export type BackupPreviewResult = { cancelled: true; mainSettingsRestored?: boolean } | BackupPreview
export interface BackupConfirmResult { committed: true; restored: number; retained: number; warnings: string[] }
export type BackupResolveResult = { status: 'committed'; result: BackupConfirmResult } | { status: 'not-committed' | 'unknown' }
export type HostEvent = { type: 'open-request'; request: ConfigurationOpenRequest } | { type: 'trust-changed' } | { type: 'locale'; locale: ConfigLocale } | { type: 'backup-status'; status: BackupStatus } | {type:'editor-status'; id:string; fieldKey:string; valid:boolean; message?:string} | { type: 'pending-review'; ids: string[] } | { type: 'theme'; effectiveTheme: Theme } | { type: 'session-expired' } | { type: 'configuration-changed'; ids: string[]; revision?: string } | { type: 'connection-lost'; reason?: 'events' | 'service' } | { type: 'connection-retrying' } | { type: 'connection-restored' }
export class ConfigApiError extends Error {
  constructor(public code: BackupCode | 'TRUST_REVIEW_EXPIRED' | 'INSTALL_REVIEW_CHANGED' | 'NOT_FOUND' | 'OUTCOME_UNKNOWN' | 'SESSION_EXPIRED' | 'VERSION_CONFLICT' | 'EDITOR_UNAVAILABLE' | 'SCRIPT_PACKAGE_UNAVAILABLE' | 'VALIDATION_ERROR' | 'NETWORK_ERROR' | 'FORBIDDEN' | 'UNKNOWN', message: string, public status = 0) { super(message); this.name = 'ConfigApiError' }
}
export interface ListPathPickerTarget { revision: string; elementIndex: number; listLength: number }
export interface ConfigApi {
  deviceAuthorization?: DeviceAuthorizationApi
  getSession(): Promise<ConfigSession>
  locate(locator: {id: string; idEncoding?: 'uuid' | 'base62' | 'legacy'; fieldKey?: string}): Promise<{id: string; fieldKey?: string; script: ScriptSummary}>
  pickPath(id: string, fieldKey: string, target?: ListPathPickerTarget): Promise<{cancelled: boolean; path?: string}>
  approveScripts(requests: Array<{id: string; revision: string}>): Promise<void>
  listScripts(query: string, cursor?: string, limit?: number): Promise<ScriptPage>
  getDetails(id: string): Promise<ScriptDetails>
  save(id: string, request: SaveRequest): Promise<SaveResult>
  parseYaml(id: string, text: string, fieldKey: string): Promise<{ valid: boolean; diagnostics: string[] }>
  saveYaml(id: string, text: string, revision: string, fieldKey: string): Promise<SaveResult>
  openEditor(id: string, fieldKey?: string): Promise<{ opened: boolean; message?: string }>
  openScriptFile?(id: string): Promise<{ opened: boolean }>
  openScriptPackage?(id: string): Promise<{ opened: boolean; manualPreviewRequired: boolean; requestId?: string }>
  getScriptPackageStatus?(id: string, requestId: string): Promise<ScriptPackageStatus>
  exportConfiguration(): Promise<ExportDocument>
  previewImport(document: ExportDocument): Promise<ImportPreview>
  applyImport(requests: ImportRequest[]): Promise<unknown>
  getBackupStatus(): Promise<BackupStatus>
  stageBackupDirectory(): Promise<{ cancelled: true } | { cancelled: false; directoryDraftId: string; directoryPath: string }>
  saveBackupDirectory(directoryDraftId: string): Promise<{ saved: true; status: BackupStatus }>
  pickBackupDirectory(): Promise<{ cancelled: boolean; directorySelected: boolean; status: BackupStatus }>
  manageBackupPassword?(): Promise<{ cancelled: boolean; state: BackupStatus['state']; status: BackupStatus }>
  unlockBackup(): Promise<{ cancelled: boolean; state: BackupStatus['state']; status: BackupStatus }>
  cancelBackupDialogRequest?(): void
  runBackup(): Promise<BackupStatus & { saved: boolean }>
  previewBackup(): Promise<BackupPreviewResult>
  confirmBackup(previewId: string): Promise<BackupConfirmResult>
  resolveBackup(previewId: string): Promise<BackupResolveResult>
  cancelBackup(previewId: string): Promise<{ cancelled: true }>
  reconnectEvents?(): void
  subscribe(listener: (event: HostEvent) => void): () => void
  dispose(): void
}
export function isSecret(type: string): boolean { return type === 'password' }

// Legacy pending rows carry no execution approval requirement.
export function normalizeScriptState(state: unknown): ScriptSummary['state'] {
  return state === 'disabled' ? 'disabled' : state === 'conflict' ? 'conflict' : 'enabled'
}
