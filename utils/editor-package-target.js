// Read-only package preselection uses an unambiguous existing editor connection.
// It never falls back to the newest state, a project name alone, or a cached file.

function handle(value) {
  try {
    const text = String(value ?? '').trim()
    return /^(?:0x[0-9a-f]+|[0-9]+)$/i.test(text) && BigInt(text) > 0n ? BigInt(text).toString() : null
  } catch { return null }
}

export function packageWindowKey(window) {
  return JSON.stringify([String(window?.process || '').toLowerCase(), handle(window?.hwnd), String(window?.title || '')])
}

/** Native HWND identity is preferred; VS Code's existing unique file/title routing is a hint only. */
export function packageClient(clients, states, window, nativeRequired = true, capability = 'getObjectInfo') {
  const available = [...clients.values()].filter(client => client.ws?.readyState === 1 &&
    typeof client.source?.instanceId === 'string')
  const hwnd = handle(window?.hwnd)
  const native = hwnd ? available.filter(client => client.identity?.nativeWindows?.windows?.some(item =>
    handle(item?.handle) === hwnd || handle(item?.handleHex) === hwnd)) : []
  if (native.length) return native.length === 1 && native[0].identity?.capabilities?.includes(capability) ? native[0] : null
  if (nativeRequired) return null
  const title = String(window?.title || '').toLowerCase()
  if (!title) return null
  // An open connection with unknown state could also own this window: do not guess.
  if (available.some(client => !states.get(client.source.instanceId)?.message?.payload?.activeEditor?.file?.path)) return null
  const matches = available.filter(client => {
    const state = states.get(client.source.instanceId)
    const name = state?.message?.payload?.activeEditor?.file?.name
    return state?.ws === client.ws && typeof name === 'string' && name.length > 0 && title.includes(name.toLowerCase())
  })
  return matches.length === 1 && matches[0].identity?.capabilities?.includes(capability) ? matches[0] : null
}

/** Return only a local saved-file path from a successful fresh response. */
export function packageFile(result) {
  if (result?.success !== true) return null
  const file = result.data?.file
  const value = file?.path
  if (typeof value !== 'string' || value.length > 32767 || value.includes('\0') ||
    !/^(?:[a-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+[\\/])[^\r\n]*\.(?:js|cjs|mjs)$/i.test(value)) return null
  if (file.isUntitled === true || file.untitled === true) return null
  return value
}
