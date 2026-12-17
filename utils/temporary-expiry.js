/** Default lifetime for temporary keys. The name cache expires individual fields after seven days. */
export function temporaryExpiry(name, now = Date.now) {
  return String(name).startsWith('__') && name !== '__names' ? now() + 86400_000 : null
}
