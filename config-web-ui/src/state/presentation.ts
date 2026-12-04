import type { ScriptDetails } from '../api/contract'
/** Accept only Host-sourced presentation, under the same configuration and source identity. */
export function mergePresentation(current: ScriptDetails, incoming: ScriptDetails): 'applied' | 'changed' | 'unavailable' {
  if (current.id !== incoming.id || current.revision !== incoming.revision) return 'changed'
  if (!current.sourceRevision || !incoming.sourceRevision) return 'unavailable'
  if (current.sourceRevision !== incoming.sourceRevision || current.relativePath !== incoming.relativePath || current.rootId !== incoming.rootId) return 'changed'
  const next = new Map(incoming.fields.map(field => [field.key, field]))
  if (next.size !== current.fields.length || incoming.fields.length !== current.fields.length || current.fields.some(field => {
    const value = next.get(field.key)
    return !value || value.type !== field.type || value.declaredType !== field.declaredType || !!value.required !== !!field.required
  })) return 'changed'
  // Keep the details identity stable for outstanding picker guards. Never merge
  // values/defaults, secret presence, aliases, authorization, or the revision.
  current.description = incoming.description
  current.fields = current.fields.map(field => ({ ...field, label: next.get(field.key)!.label, description: next.get(field.key)!.description }))
  return 'applied'
}
