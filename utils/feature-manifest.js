/**
 * Canonical, plaintext feature identity/path manifests. No script-content hashes,
 * release counters, signing-key generation or filesystem changes occur here.
 *
 * Wire format (UTF-8, no BOM, exactly one trailing LF):
 * {"format":1,"libraryId":"<uuid>","entries":[{"id":"<uuid>","relativePath":"cmd/example.js"}]}\n
 * UUIDs are lowercase. Entries sort by relativePath, then id using code-unit ordering. The detached
 * signature covers these EXACT bytes using RSA-SHA256 / PKCS#1 v1.5, compatible
 * with the existing .NET Framework 4.8 verifier. Supply an existing trusted key.
 */
import {Buffer} from 'node:buffer'
import {constants, createPrivateKey, createPublicKey, sign, verify} from 'node:crypto'
import {isFeatureId} from './feature-metadata.js'

export const FEATURE_MANIFEST_FORMAT = 1
export const FEATURE_MANIFEST_ALGORITHM = 'RSA-SHA256'

const compare = (left, right) => left < right ? -1 : left > right ? 1 : 0
const deviceName = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i

/** Validate a portable, canonical relative path without touching the filesystem. */
export function validateManifestPath(value) {
  if(typeof value !== 'string' || !value || !value.isWellFormed() || value !== value.trim() || /[\\:\x00-\x1f\x7f<>"|?*\u2028\u2029]/.test(value) || value.startsWith('/')) return false
  const segments = value.split('/')
  return segments.every(segment => segment && segment !== '.' && segment !== '..' && !/[. ]$/.test(segment) && !deviceName.test(segment))
}

/** Reject invalid/duplicate identities and paths; do not silently repair IDs. */
function normalizeEntries(entries) {
  if(!Array.isArray(entries)) throw new TypeError('Feature manifest entries must be an array')
  const ids = new Set()
  const paths = new Set()
  const result = Array.from(entries, entry => {
    if(!entry || typeof entry !== 'object' || Array.isArray(entry) || Object.keys(entry).length !== 2 || !Object.hasOwn(entry, 'id') || !Object.hasOwn(entry, 'relativePath')) throw new TypeError('Each manifest entry must contain only id and relativePath')
    const id = entry.id
    const relativePath = entry.relativePath
    if(!isFeatureId(id)) throw new TypeError('Feature manifest contains a malformed UUID')
    if(!validateManifestPath(relativePath)) throw new TypeError('Feature manifest contains an unsafe relative path')
    // Windows treats UUID casing and filename casing as the same identity.
    const idKey = id.toLowerCase()
    const pathKey = relativePath.toLowerCase()
    if(ids.has(idKey)) throw new TypeError('Feature manifest contains a duplicate UUID')
    if(paths.has(pathKey)) throw new TypeError('Feature manifest contains a duplicate relative path')
    ids.add(idKey)
    paths.add(pathKey)
    return {id: id.toLowerCase(), relativePath}
  })
  return result.sort((left, right) => compare(left.relativePath, right.relativePath) || compare(left.id, right.id))
}

/** Return canonical UTF-8 bytes for an array of {id,relativePath} entries. */
export function canonicalizeFeatureManifest(entries, {libraryId} = {}) {
  if(!isFeatureId(libraryId)) throw new TypeError('Feature manifest requires a library UUID')
  return Buffer.from(JSON.stringify({format: FEATURE_MANIFEST_FORMAT, libraryId: libraryId.toLowerCase(), entries: normalizeEntries(entries)}) + '\n', 'utf8')
}

/** Convenience string form; canonicalizeFeatureManifest is preferred for I/O. */
export function createFeatureManifest(entries, options) { return canonicalizeFeatureManifest(entries, options).toString('utf8') }

function asBytes(value) {
  if(typeof value === 'string') return Buffer.from(value, 'utf8')
  if(Buffer.isBuffer(value)) return Buffer.from(value)
  if(value instanceof Uint8Array) return Buffer.from(value.buffer, value.byteOffset, value.byteLength)
  throw new TypeError('Feature manifest must be a UTF-8 string or byte buffer')
}

/**
 * Read canonical bytes into {format,libraryId,entries}. An optional expected
 * libraryId enforces ownership. Rejects BOMs, alternate encodings, unknown
 * fields, duplicate keys, unsafe paths, duplicate IDs, and noncanonical order or
 * whitespace. Comparing original bytes also rejects invalid UTF-8 replacement.
 */
export function parseFeatureManifest(value, {libraryId} = {}) {
  const bytes = asBytes(value)
  let document
  try { document = JSON.parse(bytes.toString('utf8')) }
  catch { throw new TypeError('Feature manifest must contain canonical JSON') }
  if(!document || typeof document !== 'object' || Array.isArray(document) || Object.keys(document).length !== 3 || !Object.hasOwn(document, 'format') || !Object.hasOwn(document, 'libraryId') || !Object.hasOwn(document, 'entries') || document.format !== FEATURE_MANIFEST_FORMAT || !isFeatureId(document.libraryId)) throw new TypeError('Unsupported feature manifest format')
  if(libraryId !== undefined && (!isFeatureId(libraryId) || document.libraryId.toLowerCase() !== libraryId.toLowerCase())) throw new TypeError('Feature manifest library UUID does not match')
  const entries = normalizeEntries(document.entries)
  const canonical = canonicalizeFeatureManifest(entries, {libraryId: document.libraryId})
  if(!bytes.equals(canonical)) throw new TypeError('Feature manifest bytes are not canonical')
  return {format: FEATURE_MANIFEST_FORMAT, libraryId: document.libraryId, entries}
}

function canonicalBytes(value, options) {
  if(Array.isArray(value)) return canonicalizeFeatureManifest(value, options)
  const bytes = asBytes(value)
  parseFeatureManifest(bytes, options)
  return bytes
}

function rsaKey(value, privateKey) {
  let key
  if(value?.type === (privateKey ? 'private' : 'public') && typeof value.export === 'function') key = value
  else key = privateKey ? createPrivateKey(value) : createPublicKey(value)
  if(key.asymmetricKeyType !== 'rsa' || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) throw new TypeError('Feature manifests require an RSA key of at least 2048 bits')
  return key
}

function signatureBytes(value) {
  if(Buffer.isBuffer(value) || value instanceof Uint8Array) return asBytes(value)
  if(typeof value !== 'string' || !value || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw new TypeError('Detached signature must be canonical base64 or bytes')
  const bytes = Buffer.from(value, 'base64')
  if(bytes.toString('base64') !== value) throw new TypeError('Detached signature must be canonical base64')
  return bytes
}

/**
 * Sign canonical bytes (or entries) with a caller-supplied existing RSA private
 * key. Returns a base64 detached signature; does not create or persist any key.
 */
export function signFeatureManifest(entriesOrBytes, privateKey, options) {
  const bytes = canonicalBytes(entriesOrBytes, options)
  return sign(FEATURE_MANIFEST_ALGORITHM, bytes, {key: rsaKey(privateKey, true), padding: constants.RSA_PKCS1_PADDING}).toString('base64')
}

/**
 * Verify exact canonical manifest bytes against a supplied trusted RSA public
 * key. Malformed data, noncanonical bytes, invalid signatures and keys fail shut.
 * An ID/path signature authenticates the manifest, NOT the script file contents.
 */
export function verifyFeatureManifest(entriesOrBytes, signature, publicKey, options) {
  try {
    const bytes = canonicalBytes(entriesOrBytes, options)
    return verify(FEATURE_MANIFEST_ALGORITHM, bytes, {key: rsaKey(publicKey, false), padding: constants.RSA_PKCS1_PADDING}, signatureBytes(signature))
  } catch { return false }
}
