// Shared English/Chinese dictionary corpus service.
// @id 5cJdeNnjyd23cNNIVE1uIo

import {currentScriptIdentity} from '../utils/script-identity.js'
import {currentFeatureInvocationFile} from '../utils/feature-runtime.js'

import {dictionaryOwner as ownerId} from '../utils/dictionary-fields.js'
import {currentDictionaryStore} from '../utils/script-storage.js'
import {databasePath} from '../utils/runtime-paths.js'
const names = new Set(['dictionary', 'dictionary_en'])

function assertOwner(name) {
  if(!names.has(name)) throw new TypeError('Unknown dictionary')
  if(currentScriptIdentity()?.scriptId !== ownerId || !currentFeatureInvocationFile()) {
    throw Object.assign(new Error('Dictionary access requires its managed owner invocation'), {code: 'FAST_DICTIONARY_OWNER_REQUIRED'})
  }
}

/** Read a single word through the owner-scoped hash. */
export async function hget(name, word) {
  assertOwner(name)
  if(typeof word !== 'string') throw new TypeError('Dictionary word must be a string')
  return f.db.hget(name, word)
}

/** Resolve alternative spellings in a single indexed snapshot. */
export async function hgetMany(name, words) {
  assertOwner(name)
  if(!Array.isArray(words) || words.some(word => typeof word !== 'string')) throw new TypeError('Dictionary words must be strings')
  const store = await currentDictionaryStore(databasePath)
  assertOwner(name)
  return store.dictionaryWords(name, words)
}

/** Preserve the dictionary's literal brackets and wildcard semantics. */
export async function hscan(name, cursor = 0, ...options) {
  assertOwner(name)
  for(let i = 0; i < options.length; i += 2) {
    if(String(options[i]).toLowerCase() === 'match') options[i + 1] = String(options[i + 1]).replace(/\\.|\[/gu, part => part === '[' ? '\\[' : part)
  }
  return f.db.hscan(name, cursor, ...options)
}

/** Commit a validated batch atomically under the dictionary owner. */
export async function publish(name, entries) {
  assertOwner(name)
  const store = await currentDictionaryStore(databasePath)
  assertOwner(name)
  return store.publishDictionary(name, entries)
}
