import { parseAllDocuments, isAlias, isMap, isSeq, isScalar } from 'yaml'
import type { JsonValue } from '../api/contract'
/** Kept aligned with runtime config-web/yaml.js. Storage safety only, no business schema. */
export const YAML_LIMITS = Object.freeze({ bytes: 128 * 1024, depth: 32, nodes: 10000, string: 32768 })
const unsafe = new Set(['__proto__', 'constructor', 'prototype'])
const byteLength = (value: string) => new TextEncoder().encode(value).byteLength
function limit(): never { throw new Error('内容超出安全存储限制（128 KiB、32 层或 10,000 个节点）') }
export function validateJsonValue(value: unknown): asserts value is JsonValue {
  let count = 0
  const visit = (item: unknown, depth: number): void => {
    if (depth > YAML_LIMITS.depth || ++count > YAML_LIMITS.nodes) limit()
    if (item === null || typeof item === 'boolean') return
    if (typeof item === 'number') { if (!Number.isFinite(item)) limit(); return }
    if (typeof item === 'string') { if (item.length > YAML_LIMITS.string || item.includes('\0')) limit(); return }
    if (!item || typeof item !== 'object' || ![null, Object.prototype, Array.prototype].includes(Object.getPrototypeOf(item))) limit()
    for (const key of Object.keys(item)) { if (unsafe.has(key) || key.includes('\0') || key.length > YAML_LIMITS.string) limit(); visit((item as Record<string, unknown>)[key], depth + 1) }
  }
  visit(value, 0)
  if (byteLength(JSON.stringify(value)) > YAML_LIMITS.bytes) limit()
}
export function parseSafeYaml(text: string): JsonValue {
  if (byteLength(text) > YAML_LIMITS.bytes || text.includes('\0')) limit()
  const documents = parseAllDocuments(text, { schema: 'core', uniqueKeys: true, strict: true, prettyErrors: false, version: '1.2' })
  if (documents.length > 1) throw new Error('仅支持一个 YAML 文档')
  if (!documents.length) return null
  const document = documents[0]
  if (document.errors.length || document.warnings.length) {
    const error = document.errors[0] || document.warnings[0]
    const before = text.slice(0, error.pos?.[0] ?? 0)
    throw new Error(`YAML 格式错误，位于第 ${before.split('\n').length} 行、第 ${before.length - before.lastIndexOf('\n')} 列`)
  }
  let nodes = 0
  const inspect = (node: any, depth = 0): void => {
    if (depth > YAML_LIMITS.depth || ++nodes > YAML_LIMITS.nodes) limit()
    if (node === null) return
    if (isAlias(node) || node.anchor || node.tag) throw new Error('不支持 YAML 别名、锚点或显式标签')
    if (isMap(node)) for (const pair of node.items) {
      if (!isScalar(pair.key) || typeof pair.key.value !== 'string' || unsafe.has(pair.key.value)) throw new Error('映射的键必须是互不重复的安全字符串')
      inspect(pair.key, depth + 1); inspect(pair.value, depth + 1)
    }
    else if (isSeq(node)) for (const item of node.items) inspect(item, depth + 1)
    else if (!isScalar(node)) throw new Error('不支持此 YAML 值')
  }
  inspect(document.contents)
  const value: unknown = document.toJS({ maxAliasCount: 0 }); validateJsonValue(value); return value
}
