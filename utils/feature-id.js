/**
 * A reversible feature UUID display/source representation.
 * Compact IDs are case-sensitive RFC-order bytes; storage, grants and credentials keep lowercase D UUIDs.
 */
import {randomUUID} from 'node:crypto'

export function canonicalFeatureId(value) {
  if(typeof value !== 'string') return null
  let hex
  if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) hex = value.replaceAll('-', '').toLowerCase()
  else if(/^[0-9a-f]{32}$/i.test(value)) hex = value.toLowerCase()
  else if(/^[A-Za-z0-9_-]{22}$/.test(value)) {
    const bytes = Buffer.from(value, 'base64url')
    if(bytes.length !== 16 || bytes.toString('base64url') !== value) return null
    hex = bytes.toString('hex')
  } else return null
  if(hex === '00000000000000000000000000000000') return null
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export function compactFeatureId(value) {
  const canonical = canonicalFeatureId(value)
  if(!canonical) throw new TypeError('Invalid feature UUID')
  return Buffer.from(canonical.replaceAll('-', ''), 'hex').toString('base64url')
}

export function newFeatureId() { return base62FeatureId(randomUUID()) }


const base62Alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

/** Decode the default fixed-width Base62 source representation. */
export function canonicalBase62FeatureId(value) {
  if(typeof value !== 'string' || !/^[0-9A-Za-z]{22}$/.test(value)) return null
  let number = 0n
  for(const char of value) number = number * 62n + BigInt(base62Alphabet.indexOf(char))
  if(number === 0n || number >= (1n << 128n)) return null
  const hex = number.toString(16).padStart(32, '0')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

/** Encode the existing UUID's RFC byte order without changing its identity. */
export function base62FeatureId(value) {
  const canonical = canonicalFeatureId(value)
  if(!canonical) throw new TypeError('Invalid feature UUID')
  let number = BigInt('0x' + canonical.replaceAll('-', ''))
  let result = ''
  while(number > 0n) {
    result = base62Alphabet[Number(number % 62n)] + result
    number /= 62n
  }
  return result.padStart(22, '0')
}

/** Match aliases of a known UUID. Callers must retain or reject multiple registry matches. */
export function matchesFeatureIdQuery(canonicalId, query) {
  const canonical = canonicalFeatureId(canonicalId)
  if(!canonical || typeof query !== 'string') return false
  if(query.length === 36 || query.length === 32) return canonicalFeatureId(query) === canonical
  return query.length === 22 && (base62FeatureId(canonical) === query || compactFeatureId(canonical) === query)
}
