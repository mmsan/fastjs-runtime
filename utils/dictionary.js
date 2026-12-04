/** Dictionary clients always dispatch to the registered corpus owner. */
import {loadFeatureModule, featuresInCategory, withFeatureInvocation, assertFeatureContinuation, currentFeatureInvocationFile} from './feature-runtime.js'
import {currentScriptIdentity} from './script-identity.js'
import {matchesFeatureIdQuery} from './feature-id.js'

export const dictionaryFeatureId = '5cJdeNnjyd23cNNIVE1uIo'

async function invokeOwner(exportName, ...args) {
  const matches = featuresInCategory('request').filter(feature => matchesFeatureIdQuery(feature.id, dictionaryFeatureId))
  if(matches.length !== 1) throw new Error('Dictionary owner identity is missing or duplicated')
  const owner = matches[0]
  return withFeatureInvocation(owner.file, async invocation => {
    const module = await loadFeatureModule(owner.file)
    assertFeatureContinuation(owner.file, invocation)
    if(typeof module[exportName] !== 'function') throw new TypeError('Dictionary owner export is not callable')
    const result = await module[exportName](...args)
    assertFeatureContinuation(owner.file, invocation)
    return result
  })
}

export const dictionary = Object.freeze({
  hget: (name, word) => invokeOwner('hget', name, word),
  hgetMany: (name, words) => invokeOwner('hgetMany', name, words),
  hscan: (name, cursor = 0, ...options) => invokeOwner('hscan', name, cursor, ...options),
})

export function publishDictionaryEntries(name, entries) {
  if(currentScriptIdentity()?.kind !== 'script' || !currentFeatureInvocationFile()) {
    throw new Error('Dictionary publication requires a managed calling script')
  }
  return invokeOwner('publish', name, entries)
}
