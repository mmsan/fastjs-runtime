import assert from 'node:assert/strict'
import { shouldAutoConfirmNativeRestore, validMainSettingsRestoredFlag, validNativeConfirmationFlag } from '../src/api/backup-confirmation.ts'

const current = { sessionCurrent: true, previewCurrent: true, visible: true, nonsynthetic: true, idle: true }

assert.equal(validNativeConfirmationFlag(undefined), true, 'legacy preview without marker remains valid')
assert.equal(validNativeConfirmationFlag(true), true)
assert.equal(validNativeConfirmationFlag(false), true)
assert.equal(validNativeConfirmationFlag('true'), false, 'malformed marker is rejected')
assert.equal(validMainSettingsRestoredFlag(true, undefined), true, 'legacy cancellation remains valid')
assert.equal(validMainSettingsRestoredFlag(true, true), true)
assert.equal(validMainSettingsRestoredFlag(true, false), true)
assert.equal(validMainSettingsRestoredFlag(true, 'true'), false, 'malformed settings result is rejected')
assert.equal(validMainSettingsRestoredFlag(false, true), false, 'settings result is allowed only on cancelled previews')
assert.equal(shouldAutoConfirmNativeRestore(true, current), true, 'native confirmed preview continues once UI action is idle')
assert.equal(shouldAutoConfirmNativeRestore(undefined, current), false, 'legacy preview requires ordinary user confirmation')
assert.equal(shouldAutoConfirmNativeRestore(false, current), false)
for (const key of ['sessionCurrent', 'previewCurrent', 'visible', 'nonsynthetic', 'idle']) {
  assert.equal(shouldAutoConfirmNativeRestore(true, { ...current, [key]: false }), false, `stale or non-idle ${key} blocks continuation`)
}
