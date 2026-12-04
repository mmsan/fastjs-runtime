// Shared English/Chinese dictionary corpus service.
// @id 5cJdeNnjyd23cNNIVE1uIo

import {currentScriptIdentity} from '../utils/script-identity.js'
import {currentFeatureInvocationFile} from '../utils/feature-runtime.js'

const ownerId = 'b89718bf-8a75-4b96-9937-424633b78966'
const names = new Set(['dictionary', 'dictionary_en'])

function assertOwner(name) {
  if(!names.has(name)) throw new TypeError('Unknown dictionary')
  if(currentScriptIdentity()?.scriptId !== ownerId || !currentFeatureInvocationFile()) {
    throw Object.assign(new Error('Dictionary access requires its managed owner invocation'), {code: 'FAST_DICTIONARY_OWNER_REQUIRED'})
  }
}

function decode(text) {
  let values
  try { values = JSON.parse(text ?? '{}') } catch {}
  if(!values || Array.isArray(values) || typeof values !== 'object' || Object.values(values).some(value => typeof value !== 'string')) {
    throw Object.assign(new Error('Invalid dictionary data'), {code: 'FAST_DICTIONARY_CORRUPT'})
  }
  return values
}

export async function hget(name, word) {
  assertOwner(name)
  if(typeof word !== 'string') throw new TypeError('A dictionary word must be a string')
  const values = decode(await f.db.get(name))
  return Object.hasOwn(values, word) ? values[word] : null
}

/** Read multiple words from one validated corpus snapshot, preserving the supplied order. */
export async function hgetMany(name, words) {
  assertOwner(name)
  if(!Array.isArray(words) || words.some(word => typeof word !== 'string')) {
    throw new TypeError('Dictionary words must be an array of strings')
  }
  const values = decode(await f.db.get(name))
  return words.map(word => Object.hasOwn(values, word) ? values[word] : null)
}

export async function hscan(name, cursor = 0, ...options) {
  assertOwner(name)
  const values = decode(await f.db.get(name))
  let count = 10, match = '*'
  for(let index = 0; index < options.length; index += 2) {
    const option = String(options[index]).toLowerCase()
    if(option === 'count') {
      const value = Number(options[index + 1])
      count = Number.isFinite(value) ? Math.max(1, Math.floor(value) || 10) : 10
    }
    if(option === 'match') match = String(options[index + 1])
  }
  // Dictionary lookup uses literal characters plus the '*' and '?' globs.
  let expression = '^'
  const escape = value => value.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
  for(let index = 0; index < match.length; index++) {
    const character = match[index]
    expression += character === '\\' ? escape(index + 1 < match.length ? match[++index] : '\\')
      : character === '*' ? '[\\s\\S]*' : character === '?' ? '[\\s\\S]' : escape(character)
  }
  const regex = new RegExp(expression + '(?![\\s\\S])', 'u')
  const words = Object.keys(values).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))).filter(word => regex.test(word))
  const start = Math.max(0, Math.floor(Number(cursor) || 0))
  const page = words.slice(start, start + count)
  return [start + page.length >= words.length ? '0' : String(start + page.length), page.flatMap(word => [word, values[word]])]
}

/** JSON strings allow the existing atomic API to commit the whole corpus batch. */
export async function publish(name, entries) {
  assertOwner(name)
  if(!entries || Array.isArray(entries) || typeof entries !== 'object') throw new TypeError('Dictionary entries must be a word/value object')
  const batch = Object.entries(entries)
  for(const [word, value] of batch) {
    let valid = false
    try { valid = !!word && typeof value === 'string' && Array.isArray(JSON.parse(value)) } catch {}
    if(!valid) throw new TypeError('Dictionary values must be JSON arrays')
  }
  let result
  await f.db.atomicUpdate(name, previous => {
    assertOwner(name)
    const current = decode(previous)
    const conflicts = batch.filter(([word, value]) => Object.hasOwn(current, word) && current[word] !== value).length
    if(conflicts) throw Object.assign(new Error(`Dictionary publication has ${conflicts} conflicting entries`), {code: 'FAST_DICTIONARY_CONFLICT'})
    let added = 0
    const next = Object.assign(Object.create(null), current)
    for(const [word, value] of batch) {
      if(!Object.hasOwn(current, word)) { next[word] = value; added++ }
    }
    result = {added, unchanged: batch.length - added}
    return JSON.stringify(next)
  })
  return result
}
