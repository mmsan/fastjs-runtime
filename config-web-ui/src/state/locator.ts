/** Locator values select registered metadata only; they never create permissions or configuration rows. */
export interface ConfigLocator { id: string; idEncoding?: 'uuid' | 'base62' | 'legacy'; fieldKey?: string }
export function readLocator(href: string, initialScriptId?: string, initialFieldKey?: string): ConfigLocator | null {
  const url = new URL(href)
  const names = ['id', 'idEncoding', 'fieldKey']
  if (names.some(name => url.searchParams.getAll(name).length > 1) || ['ticket', 'token', 'secret', 'value'].some(name => url.searchParams.has(name))) throw new Error('INVALID_LOCATOR')
  const requested = url.searchParams.get('id')
  const encoding = url.searchParams.get('idEncoding') ?? undefined
  const fieldKey = url.searchParams.get('fieldKey') ?? undefined
  if (encoding !== undefined && !['uuid', 'base62', 'legacy'].includes(encoding)) throw new Error('INVALID_LOCATOR')
  if (initialScriptId) {
    if (initialFieldKey !== undefined && (!initialFieldKey || initialFieldKey.length > 200)) throw new Error('INVALID_LOCATOR')
    return { id: initialScriptId, idEncoding: 'uuid', ...(initialFieldKey ? { fieldKey: initialFieldKey } : !requested || requested === initialScriptId ? {fieldKey} : {}) }
  }
  if (!requested) { if (fieldKey || encoding) throw new Error('INVALID_LOCATOR'); return null }
  if (requested.length > 64 || fieldKey && fieldKey.length > 200) throw new Error('INVALID_LOCATOR')
  return { id: requested, idEncoding: encoding as ConfigLocator['idEncoding'], fieldKey }
}
