// Request-only bridge. Package inspection and all writes remain in the host UI.
import {currentCredentialSession, waitForOpenService} from './open-service-auth.js'

/** Open the host's picker with an optional current-editor hint; no save, install or metadata API. */
export async function requestCurrentScriptPackage() {
  const {getCurrentPackageFile} = await import('./editor-bridge.js')
  return requestScriptPackage(await getCurrentPackageFile(), {operation: 'open'})
}

/** Request direct saving for a server-resolved file; the host owns the output choice and package writes. */
export async function requestScriptPackage(file, {assertAuthorized, operation = 'save', requestId} = {}) {
  const deadline = Date.now() + 10000
  await waitForOpenService(undefined, deadline)
  await assertAuthorized?.()
  const session = currentCredentialSession()
  if (!session || typeof globalThis.exe?.emit !== 'function') throw new Error('Script package host session is unavailable')
  const payload = {operation, session}
  if (file) payload.file = file
  if (operation === 'status') payload.requestId = requestId
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Script package preview was not confirmed')), Math.max(0, deadline - Date.now()))
    try { globalThis.exe.emit({topic: 'scriptPackage', data: JSON.stringify(payload)}, {deadline}, (error, response) => {
      clearTimeout(timer)
      if (error) return reject(error)
      try {
        const result = JSON.parse(response.data)
        if (operation === 'status') {
          if (result.error) return reject(new Error('Script package status is unavailable'))
          return resolve(result)
        }
        if (result.error || result.opened !== true) return reject(new Error(result.error || 'Script package preview is unavailable'))
        if (operation === 'save' && result.directSave !== true) return reject(new Error('Script package direct save is unavailable'))
        resolve(result)
      } catch (parseError) { reject(parseError) }
    }) } catch (error) { clearTimeout(timer); reject(error) }
  })
}
