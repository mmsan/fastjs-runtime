import { isSecret, type ConfigField, type JsonValue } from '../api/contract'

/** Presence only, not business-schema validation. Trimming is never applied to stored values. */
export function isMissingValue(value: JsonValue | undefined): boolean {
  return value === undefined || value === null || typeof value === 'string' && value.trim() === ''
}

export function fieldIsMissing(field: ConfigField): boolean {
  // Host isMissing reports a required deficiency; optional unset fields may be false.
  if (field.required === true && typeof field.isMissing === 'boolean') return field.isMissing
  if (isSecret(field.type)) return field.hasOverride ? !field.hasValue : !field.hasValue && !field.hasDefaultValue
  return isMissingValue(field.value !== undefined ? field.value : field.defaultValue)
}
