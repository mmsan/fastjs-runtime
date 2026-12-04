import type { ScriptSummary } from '../api/contract'

export interface ScriptTreeNode {
  key: string
  kind: 'root' | 'directory' | 'file'
  label: string
  labelKey?: string
  depth: number
  parentKey?: string
  children: ScriptTreeNode[]
  loadedCount: number
  path?: string
  script?: ScriptSummary
  missingPath?: boolean
}
export interface ScriptTreeRow extends ScriptTreeNode { top: number; height: number; expanded?: boolean; showCommand: boolean; showSubtitle: boolean }
const keyFor = (...parts: string[]) => JSON.stringify(parts)
/** Only interpret explicit, normalized, relative segments. Never guess from category or an absolute path. */
export function pathParts(value: unknown): string[] | null {
  if (typeof value !== 'string' || !value || value.startsWith('/') || value.includes('\\') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value) || value.includes('\0')) return null
  const parts = value.split('/')
  return parts.every(part => part && part !== '.' && part !== '..') ? parts : null
}
export function buildScriptTree(scripts: ScriptSummary[], locale = 'en'): ScriptTreeNode[] {
  const collator = new Intl.Collator(locale, { numeric: true })
  const compare = (left: ScriptTreeNode, right: ScriptTreeNode) => {
    if (left.kind !== right.kind) return left.kind === 'file' ? 1 : -1
    return collator.compare(left.label, right.label) || (left.key < right.key ? -1 : left.key > right.key ? 1 : 0)
  }
  const roots = new Map<string, ScriptTreeNode>()
  const directories = new Map<string, ScriptTreeNode>()
  for (const script of scripts) {
    const rootId = typeof script.rootId === 'string' && script.rootId ? script.rootId : '__missing-root__'
    const rootKey = keyFor('root', rootId)
    let root = roots.get(rootKey)
    if (!root) {
      root = { key: rootKey, kind: 'root', path: script.rootLabel, label: script.rootLabel || '未提供根目录', labelKey: script.rootLabel ? undefined : '未提供根目录', depth: 0, children: [], loadedCount: 0 }
      roots.set(rootKey, root)
    }
    root.loadedCount++
    let parent = root
    const parts = pathParts(script.relativePath)
    const folders = parts?.slice(0, -1) ?? ['未提供路径']
    for (let index = 0; index < folders.length; index++) {
      const folderParts = folders.slice(0, index + 1)
      const key = keyFor('directory', rootId, parts ? 'registered' : 'missing', ...folderParts)
      let directory = directories.get(key)
      if (!directory) {
        directory = { key, kind: 'directory', label: folders[index], labelKey: !parts ? '未提供路径' : undefined, depth: index + 1, parentKey: parent.key, children: [], loadedCount: 0, path: parts ? folderParts.join('/') : undefined, missingPath: !parts }
        directories.set(key, directory); parent.children.push(directory)
      }
      directory.loadedCount++; parent = directory
    }
    parent.children.push({ key: keyFor('file', rootId, script.relativePath ?? '', script.id), kind: 'file', label: script.fileName || parts?.at(-1) || '未提供文件名', labelKey: script.fileName || parts?.at(-1) ? undefined : '未提供文件名', depth: parent.depth + 1, parentKey: parent.key, children: [], loadedCount: 1, path: parts ? script.relativePath : undefined, script, missingPath: !parts })
  }
  function sort(nodes: ScriptTreeNode[]) { nodes.sort(compare); for (const node of nodes) sort(node.children) }
  const result = [...roots.values()]; sort(result); return result
}
export function flattenScriptTree(tree: ScriptTreeNode[], collapsed: ReadonlySet<string>): ScriptTreeRow[] {
  const rows: ScriptTreeRow[] = []; let top = 0
  function visit(node: ScriptTreeNode) {
    const script = node.script
    const showCommand = !!script?.mainCommand && (!!node.labelKey || script.mainCommand !== node.label.replace(/\.[^.]+$/, ''))
    const showSubtitle = !!script && (showCommand || ['disabled', 'conflict'].includes(script.state) || ['needs-configuration', 'needs-adjustment'].includes(script.configurationState ?? ''))
    const height = showSubtitle ? 40 : 28
    const expanded = node.kind === 'file' ? undefined : !collapsed.has(node.key)
    rows.push({ ...node, top, height, expanded, showCommand, showSubtitle }); top += height
    if (expanded) node.children.forEach(visit)
  }
  tree.forEach(visit); return rows
}
export function ancestorKeys(tree: ScriptTreeNode[], scriptId: string): string[] {
  function find(node: ScriptTreeNode, ancestors: string[]): string[] | null {
    if (node.script?.id === scriptId) return ancestors
    for (const child of node.children) { const result = find(child, [...ancestors, node.key]); if (result) return result }
    return null
  }
  for (const root of tree) { const result = find(root, []); if (result) return result }
  return []
}
export function visibleTreeRows(rows: ScriptTreeRow[], scrollTop: number, viewport: number, overscan = 5): ScriptTreeRow[] {
  let low = 0; let high = rows.length
  while (low < high) { const middle = (low + high) >>> 1; if (rows[middle].top + rows[middle].height <= scrollTop) low = middle + 1; else high = middle }
  const start = Math.max(0, low - overscan); let end = low
  while (end < rows.length && rows[end].top < scrollTop + viewport) end++
  return rows.slice(start, Math.min(rows.length, end + overscan))
}
