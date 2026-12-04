import type { ChildAlias } from '../api/contract'
export interface ChildAliasDraft { selector: string; sourceName: string; original: string | null; value: string }
const normalized = (value: string) => value.trim() || null
export function createChildAliasDrafts(aliases: ChildAlias[]): ChildAliasDraft[] {
  return aliases.map(item => ({ selector: item.selector, sourceName: item.sourceName, original: item.alias, value: item.alias ?? '' }))
}
export function childAliasPatches(drafts: ChildAliasDraft[]): Array<{ selector: string; alias: string | null }> {
  return drafts.filter(item => normalized(item.value) !== item.original).map(item => ({ selector: item.selector, alias: normalized(item.value) }))
}
export const hasChildAliasChanges = (drafts: ChildAliasDraft[]) => drafts.some(item => normalized(item.value) !== item.original)
export function filterChildAliases(drafts: ChildAliasDraft[], query: string): ChildAliasDraft[] {
  const needle = query.trim().toLocaleLowerCase()
  return needle ? drafts.filter(item => [item.sourceName, item.value, item.original ?? ''].some(value => value.toLocaleLowerCase().includes(needle))) : drafts
}
