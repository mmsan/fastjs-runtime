import { stringify } from 'yaml'
import { parseSafeYaml, validateJsonValue } from './yaml'
import { isSecret, normalizeFieldType, type ConfigField, type JsonValue, type Mutation, type ScriptDetails, type SaveRequest } from '../api/contract'
import { fieldIsMissing, isMissingValue } from './presence'
// Confirmation and native-entry evidence are transient UI state, never save payload fields.
export interface FieldDraft { secretConfirmation?: string; secretWholePaste?: string; secretBrowserAutofill?: string; mode: 'unchanged' | 'set' | 'reset'; value: JsonValue; text: string; error: string; lastValid: JsonValue; lastValidText: string }
export type Drafts = Record<string, FieldDraft>
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
export const isComplex = (field: ConfigField) => field.type.startsWith('list<') || field.type === 'yaml'
export function initialValue(field: ConfigField): JsonValue {
  if (isSecret(field.type)) return ''
  if (field.value !== undefined) return clone(field.value)
  if (field.defaultValue !== undefined) return clone(field.defaultValue)
  // Controls may display a placeholder, but no declared value means no value.
  if (normalizeFieldType(field.type) === 'boolean' || field.type === 'number' || isComplex(field)) return null
  return ''
}
export function createDrafts(details: ScriptDetails): Drafts {
  return Object.fromEntries(details.fields.map(field => {
    const value = initialValue(field)
    return [field.key, { ...(isSecret(field.type) ? { secretConfirmation: '' } : {}), mode: 'unchanged', value, text: isComplex(field) ? (field.yamlText ?? stringify(value)) : String(value), error: '', lastValid: clone(value), lastValidText: isComplex(field) ? (field.yamlText ?? stringify(value)) : '' }]
  }))
}
// Match the existing runtime's string semantics. Never parse through Date, which
// would shift timezones, normalize invalid days, or reinterpret years 0001–0099.
function validDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3])
  const days = [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return year >= 1 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]
}
const validTime = (value: string): boolean => /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?$/.test(value)
function scalarError(type: string, value: JsonValue): string {
  type = normalizeFieldType(type) ?? type
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value) ? '' : '请输入有效数字'
  if (type === 'boolean') return typeof value === 'boolean' ? '' : '需要 true 或 false'
  if (typeof value !== 'string') return '请输入文本'
  if ((type === 'file' || type === 'dir') && value.includes('\0')) return '路径不能包含空字符'
  if (!value) return ''
  if (type === 'date' && !validDate(value)) return '请输入有效日期：YYYY-MM-DD（年份 0001–9999）'
  if (type === 'time' && !validTime(value)) return '请输入有效时间：HH:mm，可选秒及 1–3 位小数'
  if (type === 'datetime') {
    const match = /^(\d{4}-\d{2}-\d{2})T(.+?)(Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))?$/.exec(value)
    if (!match || !validDate(match[1]) || !validTime(match[2])) return '请输入有效日期时间；可保留秒、小数和 Z / ±HH:mm 时区'
  }
  return ''
}
export function validateValue(field: ConfigField, value: JsonValue): string {
  if (!normalizeFieldType(field.type)) return 'Unsupported configuration type.'
  // Missing required values are saveable partial configuration, not syntax errors.
  if (isSecret(field.type) && typeof value === 'string' && value.length > 0 && !value.trim()) return '凭据不能只包含空白；清除凭据请使用“清除”'
  if (isComplex(field)) { try { validateJsonValue(value); return '' } catch { return '内容超出安全存储限制' } }
  return scalarError(field.type, value)
}
export function draftIsMissing(field: ConfigField, draft?: FieldDraft): boolean {
  if (!draft || draft.mode === 'unchanged') return fieldIsMissing(field)
  if (draft.mode === 'reset') return isSecret(field.type) ? !field.hasDefaultValue : isMissingValue(field.defaultValue)
  return isSecret(field.type) ? typeof draft.value !== 'string' || !draft.value.trim() : isMissingValue(draft.value)
}
export function needsSecretConfirmation(field: ConfigField, draft: FieldDraft): boolean {
  return isSecret(field.type) && draft.mode === 'set' && !(typeof draft.value === 'string' && draft.value.length > 0 && (draft.secretWholePaste === draft.value || draft.secretBrowserAutofill === draft.value))
}
export function revokeSecretPaste(draft: FieldDraft): void {
  delete draft.secretWholePaste
  delete draft.secretBrowserAutofill
}
/** Called only after a verified whole-value native paste; never for autofill guesses. */
export function acceptSecretPaste(field: ConfigField, draft: FieldDraft): void {
  if (!isSecret(field.type) || draft.mode !== 'set' || typeof draft.value !== 'string' || !draft.value || validateValue(field, draft.value)) return
  draft.secretWholePaste = draft.value
  draft.secretConfirmation = ''
  draft.error = ''
}
/** Called only with native browser autofill state; never from value-length guesses. */
export function acceptSecretAutofill(field: ConfigField, draft: FieldDraft): void {
  if (!isSecret(field.type) || draft.mode !== 'set' || typeof draft.value !== 'string' || !draft.value || validateValue(field, draft.value)) return
  delete draft.secretWholePaste
  draft.secretBrowserAutofill = draft.value
  draft.secretConfirmation = ''
  draft.error = ''
}
export function secretConfirmationError(field: ConfigField, draft: FieldDraft): string {
  if (!needsSecretConfirmation(field, draft)) return ''
  if (!draft.secretConfirmation) return '请再次输入以确认。'
  return draft.secretConfirmation === draft.value ? '' : '两次输入不一致，请重新输入。'
}
export function changeSecretConfirmation(field: ConfigField, draft: FieldDraft, value: string): void {
  if (!isSecret(field.type) || draft.mode !== 'set') return
  draft.secretConfirmation = value
  draft.error = validateValue(field, draft.value) || secretConfirmationError(field, draft)
}
export function changeScalar(field: ConfigField, draft: FieldDraft, value: JsonValue): void {
  revokeSecretPaste(draft)
  // Re-enter confirmation whenever the candidate changes, even if it later changes back.
  if (isSecret(field.type) && draft.value !== value) draft.secretConfirmation = ''
  draft.mode = 'set'; draft.value = value; draft.error = validateValue(field, value)
  if (!draft.error) draft.lastValid = clone(value)
  draft.error ||= secretConfirmationError(field, draft)
}
export function changeYaml(field: ConfigField, draft: FieldDraft, text: string): void {
  draft.mode = 'set'; draft.text = text
  try {
    const value = parseSafeYaml(text)
    const error = validateValue(field, value)
    if (error) throw new Error(error)
    draft.value = value; draft.lastValid = clone(value); draft.lastValidText = text; draft.error = ''
  } catch (error) { draft.error = error instanceof Error ? error.message : 'YAML 解析失败' }
}
export function resetDraft(field: ConfigField, draft: FieldDraft): void {
  revokeSecretPaste(draft)
  const value = initialValue({ ...field, value: undefined, hasOverride: false })
  Object.assign(draft, { ...(isSecret(field.type) ? { secretConfirmation: '' } : {}), mode: 'reset', value, lastValid: clone(value), lastValidText: isComplex(field) ? stringify(value) : '', text: isComplex(field) ? stringify(value) : String(value), error: '' })
}
export function restoreLastValid(draft: FieldDraft): void {
  revokeSecretPaste(draft)
  draft.secretConfirmation = ''
  draft.value = clone(draft.lastValid); draft.text = draft.lastValidText; draft.error = ''; draft.mode = 'set'
}
function sameValue(a: JsonValue, b: JsonValue): boolean {
  if (a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameValue((a as Record<string, JsonValue>)[key], (b as Record<string, JsonValue>)[key]))
}
export const hasChanges = (drafts: Drafts, details?: ScriptDetails): boolean => Object.entries(drafts).some(([key, draft]) => {
  if (draft.mode === 'unchanged') return false
  if (details?.identityState !== 'missing') return true
  const field = details.fields.find(field => field.key === key)
  if (!field || draft.error) return true
  if (draft.mode === 'reset') return false
  if (isSecret(field.type)) return field.hasDefaultValue === true || draft.value !== ''
  return field.defaultValue === undefined || !sameValue(draft.value, field.defaultValue)
})
export const hasErrors = (drafts: Drafts): boolean => Object.values(drafts).some(d => !!d.error)
export function createSaveRequest(details: ScriptDetails, drafts: Drafts): SaveRequest {
  // Enforce the same guard for every caller, including keyboard-triggered saves.
  if (hasErrors(drafts) || details.fields.some(field => secretConfirmationError(field, drafts[field.key]))) throw new Error('修正无效字段后才能保存')
  const changes: Record<string, Mutation> = Object.create(null)
  for (const field of details.fields) {
    const draft = drafts[field.key]
    changes[field.key] = draft.mode === 'set' ? { action: 'set', value: clone(draft.value), ...(isComplex(field) ? { yamlText: draft.text } : {}) } : { action: draft.mode }
  }
  return { revision: details.revision, changes }
}
/** Clear secrets eagerly when a form is discarded, saved, or the session expires. */
export function clearSecretDrafts(details: ScriptDetails | null, drafts: Drafts): void {
  for (const field of details?.fields ?? []) if (isSecret(field.type) && drafts[field.key]) { revokeSecretPaste(drafts[field.key]); Object.assign(drafts[field.key], { secretConfirmation: '', value: '', text: '', lastValid: '', lastValidText: '', error: '', mode: 'unchanged' }) }
}
