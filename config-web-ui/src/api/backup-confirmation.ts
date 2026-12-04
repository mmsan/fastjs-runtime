/** Validate the Host-only continuation marker without granting browser authority. */
export function validNativeConfirmationFlag(value: unknown): boolean {
  return value === undefined || typeof value === 'boolean'
}

/** Allow the settings-restored result only on a cancelled Host preview. */
export function validMainSettingsRestoredFlag(cancelled: unknown, value: unknown): boolean {
  return value === undefined || cancelled === true && typeof value === 'boolean'
}

/** Continue only an explicitly confirmed native restore in the same live UI state. */
export function shouldAutoConfirmNativeRestore(nativeConfirmed: unknown, state: {
  sessionCurrent: boolean
  previewCurrent: boolean
  visible: boolean
  nonsynthetic: boolean
  idle: boolean
}): boolean {
  return nativeConfirmed === true && state.sessionCurrent && state.previewCurrent && state.visible && state.nonsynthetic && state.idle
}
