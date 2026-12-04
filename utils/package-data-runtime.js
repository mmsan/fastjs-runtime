import path from 'node:path'
import {createHash, randomUUID} from 'node:crypto'
import {createPackageDataStore, decodePackageDataRecord, PACKAGE_DATA_LIMITS} from './script-package-data.js'
import {canonicalFeatureId} from './feature-id.js'

const chunkLimit = 512 * 1024
const lifetime = 10 * 60 * 1000
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')

/** Require exactly the listed own data fields on a plain object. */
function fields(value, names) {
  if(!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw new TypeError('Invalid package data request')
  const keys = Reflect.ownKeys(value)
  if(keys.length !== names.length || names.some(name => !keys.includes(name)) || keys.some(name => typeof name !== 'string' || !Object.getOwnPropertyDescriptor(value, name).enumerable || !('value' in Object.getOwnPropertyDescriptor(value, name)))) throw new TypeError('Invalid package data fields')
}

/** Validate public metadata and the aggregate allocation bound. */
function metadataInput(records, owners, hasParts = false) {
  if(!Array.isArray(records) || records.length > PACKAGE_DATA_LIMITS.records) throw new TypeError('Invalid package data metadata')
  const allowed = new Set(owners), seen = new Set()
  let total = 0
  const metadata = records.map(item => {
    fields(item, hasParts ? ['scriptId', 'name', 'type', 'length', 'sha256', 'parts'] : ['scriptId', 'name', 'type', 'length', 'sha256'])
    if(typeof item.scriptId !== 'string' || canonicalFeatureId(item.scriptId) !== item.scriptId || !allowed.has(item.scriptId) || typeof item.name !== 'string' || !item.name.length || item.name.length > 1024 || item.name.startsWith('__') || !['string', 'hash', 'list', 'set', 'zset'].includes(item.type) || !Number.isSafeInteger(item.length) || item.length < 1 || item.length > PACKAGE_DATA_LIMITS.bytes || typeof item.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(item.sha256)) throw new TypeError('Invalid package data metadata')
    if(hasParts) {
      if(!Array.isArray(item.parts) || !item.parts.length || item.parts.length > 16384) throw new TypeError('Invalid package data parts')
      let partTotal = 0
      for(const part of item.parts) {
        fields(part, ['path', 'length', 'sha256'])
        if(typeof part.path !== 'string' || part.path.length > 1024 || !/^assets\/fast-package-data\/[A-Za-z0-9._/-]+$/.test(part.path) || part.path.split('/').some(segment => !segment || segment === '.' || segment === '..') || !Number.isSafeInteger(part.length) || part.length < 1 || part.length > PACKAGE_DATA_LIMITS.partBytes || typeof part.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(part.sha256)) throw new TypeError('Invalid package data part')
        partTotal += part.length
      }
      if(partTotal !== item.length) throw new TypeError('Invalid package data parts length')
    }
    const key = JSON.stringify([item.scriptId, item.name])
    if(seen.has(key)) throw new TypeError('Duplicate package data key')
    seen.add(key)
    total += item.length
    if(total > PACKAGE_DATA_LIMITS.bytes) throw new RangeError('Package data is too large')
    return {scriptId: item.scriptId, name: item.name, type: item.type, length: item.length, sha256: item.sha256}
  })
  return {metadata, total}
}

/** Validate callback-authorized canonical owners. */
function ownersInput(owners) {
  if(!Array.isArray(owners) || owners.length > PACKAGE_DATA_LIMITS.records + 1 || new Set(owners).size !== owners.length || owners.some(id => typeof id !== 'string' || canonicalFeatureId(id) !== id)) throw new TypeError('Invalid authorized owners')
  return [...owners]
}

/** Calculate the ordered metadata digest. */
function digestOf(metadata) {
  return sha256(JSON.stringify(metadata.map(m => [m.scriptId, Buffer.from(m.name, 'utf8').toString('base64'), m.type, m.length, m.sha256])))
}

/** Decode a strictly canonical bounded Base64 chunk. */
function chunk(base64) {
  if(typeof base64 !== 'string' || base64.length > Math.ceil(chunkLimit / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) throw new TypeError('Invalid package data chunk')
  const bytes = Buffer.from(base64, 'base64')
  if(bytes.length > chunkLimit || bytes.toString('base64') !== base64) throw new TypeError('Invalid package data chunk')
  return bytes
}

/** Verify bytes and public metadata agree before retaining a record. */
function decoded(bytes, metadata) {
  if(bytes.length !== metadata.length || sha256(bytes) !== metadata.sha256) throw new Error('Package data integrity mismatch')
  const record = decodePackageDataRecord(bytes)
  if(record.scriptId !== metadata.scriptId || record.name !== metadata.name || record.type !== metadata.type) throw new Error('Package data metadata mismatch')
  return record
}

/** Create the internal, bounded Host transfer and recovery interface. */
export function createPackageDataRuntime({database, generation, exportOwners, importOwners}) {
  if(typeof database !== 'function' || typeof generation !== 'function' || typeof exportOwners !== 'function' || typeof importOwners !== 'function') throw new TypeError('Package data callbacks are required')
  const tokens = new Map()
  const store = () => createPackageDataStore(database())
  const purge = () => {
    const current = generation(), now = Date.now()
    for(const [id, entry] of tokens) if(entry.generation !== current || entry.expires <= now) tokens.delete(id)
    return current
  }
  const allocate = (entry, size) => {
    const current = purge()
    if(tokens.size >= 2 || [...tokens.values()].reduce((sum, item) => sum + item.size, 0) + size > PACKAGE_DATA_LIMITS.bytes) throw new Error('Package data transfer capacity exhausted')
    const token = randomUUID()
    tokens.set(token, {...entry, size, generation: current, expires: Date.now() + lifetime})
    return token
  }
  const get = (token, kind) => {
    purge()
    const entry = typeof token === 'string' ? tokens.get(token) : undefined
    if(!entry || kind && entry.kind !== kind) throw new Error('Package data token is unavailable')
    return entry
  }
  const indexAt = (entry, index) => {
    if(!Number.isSafeInteger(index) || index < 0 || index >= entry.metadata.length) throw new TypeError('Invalid package data index')
    return entry.metadata[index]
  }
  return {
    /** Process a validated internal transport action. */
    handle(payload) {
      if(!payload || typeof payload !== 'object') throw new TypeError('Invalid package data request')
      switch(payload.action) {
        case 'snapshot': {
          fields(payload, ['action', 'libraryId', 'root', 'scripts', 'dictionary'])
          const owners = ownersInput(exportOwners(payload))
          const rows = owners.length ? store().snapshot(owners) : []
          const metadata = rows.map(row => ({scriptId: row.record.scriptId, name: row.record.name, type: row.record.type, length: row.bytes.length, sha256: row.sha256}))
          const {total} = metadataInput(metadata, owners)
          const token = allocate({kind: 'export', owners, rows, metadata}, total)
          return {token, records: structuredClone(metadata)}
        }
        case 'read': {
          fields(payload, ['action', 'token', 'index', 'offset'])
          const entry = get(payload.token, 'export'), meta = indexAt(entry, payload.index)
          if(!Number.isSafeInteger(payload.offset) || payload.offset < 0 || payload.offset > meta.length) throw new TypeError('Invalid package data offset')
          const bytes = entry.rows[payload.index].bytes.subarray(payload.offset, payload.offset + chunkLimit)
          return {base64: bytes.toString('base64'), done: payload.offset + bytes.length === meta.length}
        }
        case 'validate': {
          fields(payload, ['action', 'token', 'indices'])
          const entry = get(payload.token, 'export')
          if(!Array.isArray(payload.indices) || new Set(payload.indices).size !== payload.indices.length) throw new TypeError('Invalid selected indices')
          for(const index of payload.indices) indexAt(entry, index)
          const current = entry.owners.length ? store().snapshot(entry.owners) : []
          const byKey = new Map(current.map(row => [JSON.stringify([row.record.scriptId, row.record.name]), row]))
          for(const index of payload.indices) {
            const old = entry.rows[index], row = byKey.get(JSON.stringify([old.record.scriptId, old.record.name]))
            if(!row || row.revision !== old.revision || row.sha256 !== old.sha256 || row.record.type !== old.record.type || row.bytes.length !== old.bytes.length) throw new Error('Package data changed since snapshot')
          }
          return {valid: true}
        }
        case 'release': {
          fields(payload, ['action', 'token'])
          if(typeof payload.token!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(payload.token)) throw new TypeError('Invalid package data token')
          purge()
          return {released: tokens.delete(payload.token)}
        }
        case 'import': {
          fields(payload, ['action', 'libraryId', 'root', 'scripts', 'records'])
          const owners = ownersInput(importOwners(payload))
          const {metadata, total} = metadataInput(payload.records, owners)
          const token = allocate({kind: 'import', binding: {libraryId: payload.libraryId, root: payload.root, scripts: structuredClone(payload.scripts)}, metadata, buffers: metadata.map(() => []), offsets: metadata.map(() => 0), records: metadata.map(() => null), payloads: metadata.map(() => null), expected: null}, total)
          return {token}
        }
        case 'write': {
          fields(payload, ['action', 'token', 'index', 'offset', 'base64'])
          const entry = get(payload.token, 'import'), meta = indexAt(entry, payload.index)
          if(!Number.isSafeInteger(payload.offset) || payload.offset !== entry.offsets[payload.index] || entry.records[payload.index]) throw new Error('Invalid package data write offset')
          const bytes = chunk(payload.base64)
          if(!bytes.length || payload.offset + bytes.length > meta.length) throw new Error('Invalid package data write length')
          entry.buffers[payload.index].push(bytes)
          entry.offsets[payload.index] += bytes.length
          if(entry.offsets[payload.index] === meta.length) {
            const full = Buffer.concat(entry.buffers[payload.index], meta.length)
            try { entry.records[payload.index] = decoded(full, meta) } catch(error) { tokens.delete(payload.token); throw error }
            entry.payloads[payload.index] = full.toString('base64')
            entry.buffers[payload.index] = []
          }
          entry.expected = null
          return {received: entry.offsets[payload.index]}
        }
        case 'preview': {
          fields(payload, ['action', 'token'])
          const entry = get(payload.token, 'import')
          if(entry.records.some(record => !record)) throw new Error('Package data upload incomplete')
          const expected = store().preview(entry.records)
          entry.expected = expected
          entry.digest = digestOf(entry.metadata)
          return {token: payload.token, digest: entry.digest, records: structuredClone(expected)}
        }
        default: throw new TypeError('Invalid package data action')
      }
    },
    /** Capture an owned preview plan for one active installation. */
    hold(payload) {
      if(!payload || typeof payload !== 'object' || typeof payload.overwriteData !== 'boolean' || typeof payload.dataDigest !== 'string') throw new TypeError('Invalid package data plan')
      const entry = get(payload.dataToken, 'import')
      if(!entry.expected || entry.digest !== payload.dataDigest) throw new Error('Package data preview is unavailable')
      if(entry.binding.libraryId !== payload.libraryId || typeof entry.binding.root !== 'string' || path.resolve(entry.binding.root).toLowerCase() !== path.resolve(payload.destinationRoot).toLowerCase()) throw new Error('Package data destination changed')
      const plan = {records: entry.records, payloads: entry.payloads, metadata: entry.metadata, expected: entry.expected, digest: entry.digest, overwrite: payload.overwriteData, binding: entry.binding}
      store().stage(payload.installationId, entry.digest, {...plan, records: undefined})
      tokens.delete(payload.dataToken)
      return plan
    },
    /** Discard a plan only for a confirmed noncommitted installation. */
    discard(plan, installationId) {
      store().discard(installationId, plan.digest)
    },
    /** Apply a captured plan without executing script code. */
    apply(plan, installationId) {
      return store().apply(plan.records, plan.expected, {installationId, digest: plan.digest, overwrite: plan.overwrite})
    },
    /** Recover a durable Host intent, avoiding payload reads for completed installs. */
    async recover(intent, read, verify) {
      fields(intent, ['installationId', 'digest', 'overwrite', 'records', 'expected', 'libraryId', 'root', 'scripts', ...(Object.hasOwn(intent, 'sqliteRecovery') ? ['sqliteRecovery'] : [])])
      if(Object.hasOwn(intent, 'sqliteRecovery') && intent.sqliteRecovery !== true || !intent.sqliteRecovery && typeof read !== 'function' || typeof intent.overwrite !== 'boolean') throw new TypeError('Invalid package data recovery')
      const target = store()
      const owners = ownersInput(importOwners(intent))
      const {metadata} = metadataInput(intent.records, owners, true)
      if(digestOf(metadata) !== intent.digest) throw new Error('Package data digest mismatch')
      const prior = target.status(intent.installationId, intent.digest)
      if(prior) return prior
      if(intent.sqliteRecovery) {
        const plan = target.staged(intent.installationId, intent.digest)
        if(!plan) throw new Error('Package data SQLite recovery stage is unavailable')
        if(plan.digest !== intent.digest || plan.overwrite !== intent.overwrite || JSON.stringify(plan.metadata) !== JSON.stringify(metadata) || JSON.stringify(plan.expected) !== JSON.stringify(intent.expected?.map(item => ({scriptId: item.scriptId, name: item.name, status: item.status, fingerprint: item.fingerprint}))) || plan.binding.libraryId !== intent.libraryId || typeof intent.root !== 'string' || path.resolve(plan.binding.root).toLowerCase() !== path.resolve(intent.root).toLowerCase() || JSON.stringify(plan.binding.scripts.map(item => [item.id, item.relativePath])) !== JSON.stringify(intent.scripts.map(item => [item.id, item.relativePath]))) throw new Error('Package data SQLite recovery binding mismatch')
        if(!Array.isArray(plan.payloads) || plan.payloads.length !== metadata.length) throw new Error('Invalid package data SQLite stage')
        const records = metadata.map((item, index) => {
          if(typeof plan.payloads[index] !== 'string' || plan.payloads[index].length > Math.ceil(item.length / 3) * 4) throw new Error('Invalid package data SQLite payload')
          return decoded(Buffer.from(plan.payloads[index], 'base64'), item)
        })
        if(typeof verify !== 'function') throw new Error('Package data source verification is unavailable')
        const proof = await verify()
        fields(proof, ['verified'])
        if(proof.verified !== true) throw new Error('Package data source verification failed')
        return target.apply(records, intent.expected, {installationId: intent.installationId, digest: intent.digest, overwrite: intent.overwrite})
      }
      const records = []
      for(let index = 0; index < metadata.length; index++) {
        const buffers = []
        let offset = 0
        while(offset < metadata[index].length) {
          const result = await read(index, offset)
          fields(result, ['base64', 'done'])
          if(typeof result.done !== 'boolean') throw new TypeError('Invalid package data read')
          const bytes = chunk(result.base64)
          if(!bytes.length || offset + bytes.length > metadata[index].length || result.done !== (offset + bytes.length === metadata[index].length)) throw new Error('Invalid package data read length')
          buffers.push(bytes)
          offset += bytes.length
        }
        records.push(decoded(Buffer.concat(buffers, metadata[index].length), metadata[index]))
      }
      return target.apply(records, intent.expected, {installationId: intent.installationId, digest: intent.digest, overwrite: intent.overwrite})
    },
    /** Return the durable result of an installation, if present. */
    status(installationId, digest) {
      return store().status(installationId, digest)
    }
  }
}
