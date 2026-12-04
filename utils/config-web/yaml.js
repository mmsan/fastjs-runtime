/** Strict storage-only YAML. No evaluation, schema inference, aliases, or source fragments in errors. */
import {parseAllDocuments, isAlias, isMap, isSeq, isScalar, stringify} from 'yaml'
import {ConfigError} from './errors.js'
export const YAML_LIMITS = Object.freeze({bytes: 128 * 1024, depth: 32, nodes: 10000, string: 32768})
const unsafe = new Set(['__proto__', 'constructor', 'prototype'])
const fail = (code = 'YAML_STORAGE_LIMIT', message = 'YAML exceeds the safe storage limits.', details) => { throw new ConfigError(code, message, 422, details) }
export function validateJsonValue(value) {
  let count = 0
  const visit = (v, depth) => {
    if(depth > YAML_LIMITS.depth || ++count > YAML_LIMITS.nodes) fail()
    if(v === null || typeof v === 'boolean') return
    if(typeof v === 'number') { if(!Number.isFinite(v)) fail(); return }
    if(typeof v === 'string') { if(v.length > YAML_LIMITS.string || v.includes('\0')) fail(); return }
    if(!v || typeof v !== 'object' || ![null, Object.prototype, Array.prototype].includes(Object.getPrototypeOf(v))) fail()
    for(const key of Object.keys(v)) {
      if(unsafe.has(key) || key.includes('\0') || key.length > YAML_LIMITS.string) fail()
      visit(v[key], depth + 1)
    }
  }
  visit(value, 0)
  if(Buffer.byteLength(JSON.stringify(value), 'utf8') > YAML_LIMITS.bytes) fail()
  return value
}
export function parseConfigYaml(text) {
  if(typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > YAML_LIMITS.bytes || text.includes('\0')) fail()
  let documents
  try { documents = parseAllDocuments(text, {schema: 'core', uniqueKeys: true, strict: true, prettyErrors: false, version: '1.2'}) }
  catch { fail('YAML_PARSE', 'Invalid YAML.') }
  if(documents.length > 1) fail('YAML_DOCUMENTS', 'Use exactly one YAML document.')
  if(!documents.length) return null
  const document = documents[0]
  if(document.errors.length || document.warnings.length) {
    const error = document.errors[0] || document.warnings[0]
    const before = text.slice(0, error.pos?.[0] || 0)
    fail('YAML_PARSE', 'Invalid YAML.', {line: before.split('\n').length, column: before.length - before.lastIndexOf('\n')})
  }
  let nodes = 0
  const inspect = (node, depth = 0) => {
    if(depth > YAML_LIMITS.depth || ++nodes > YAML_LIMITS.nodes) fail()
    if(node === null) return
    if(isAlias(node) || node.anchor || node.tag) fail('YAML_UNSUPPORTED', 'YAML aliases, anchors, and explicit tags are not supported.')
    if(isMap(node)) for(const pair of node.items) {
      if(!isScalar(pair.key) || typeof pair.key.value !== 'string' || unsafe.has(pair.key.value)) fail('YAML_MAP_KEY', 'YAML mappings require safe, distinct string keys.')
      inspect(pair.key, depth + 1); inspect(pair.value, depth + 1)
    }
    else if(isSeq(node)) for(const value of node.items) inspect(value, depth + 1)
    else if(!isScalar(node)) fail('YAML_UNSUPPORTED', 'Unsupported YAML value.')
  }
  inspect(document.contents)
  try { return validateJsonValue(document.toJS({maxAliasCount: 0})) }
  catch(error) { if(error instanceof ConfigError) throw error; fail('YAML_STORAGE_LIMIT', 'YAML cannot be represented safely.') }
}
export function formatConfigYaml(value) {
  validateJsonValue(value)
  return stringify(value, {lineWidth: 0, aliasDuplicateObjects: false})
}
export function checkConfigYaml(text) {
  try { parseConfigYaml(text); return {valid: true, diagnostics: []} }
  catch(error) { return {valid: false, diagnostics: [{code: error.code || 'YAML_PARSE', message: error instanceof ConfigError ? error.message : 'Invalid YAML.', ...error.details}]} }
}
