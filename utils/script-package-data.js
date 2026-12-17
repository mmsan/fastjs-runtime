import {ensureFieldSchema, readPayload, replacePayload} from './script-fields.js'
import {isDictionary, validateDictionary} from './dictionary-fields.js'
import {createHash} from 'node:crypto'
import {TextDecoder} from 'node:util'
import {canonicalFeatureId} from './feature-id.js'

export const PACKAGE_DATA_LIMITS = Object.freeze({bytes: 64 * 1024 * 1024, records: 1024, partBytes: 4 * 1024 * 1024})
const types = new Set(['string', 'hash', 'list', 'set', 'zset'])
const hash = value => createHash('sha256').update(value).digest('hex')
const ordinal = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))

/** Require a plain object containing exactly the expected data properties. */
function fields(value, names) {
  if(!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw new TypeError('Expected a plain object')
  const keys = Reflect.ownKeys(value)
  if(keys.length !== names.length || names.some(name => !keys.includes(name)) || keys.some(key => typeof key !== 'string' || !Object.getOwnPropertyDescriptor(value, key).enumerable || !('value' in Object.getOwnPropertyDescriptor(value, key)))) throw new TypeError('Unexpected object fields')
}

/** Validate a canonical owner and a permitted storage key. */
function key(scriptId, name) {
  if(typeof scriptId !== 'string' || canonicalFeatureId(scriptId) !== scriptId || typeof name !== 'string' || !name.length || name.length > 1024 || name.startsWith('__')) throw new TypeError('Invalid script data key')
}

/** Validate the native Redis value representation without coercion. */
function validateValue(type, value) {
  if(!types.has(type)) throw new TypeError('Unsupported script data type')
  if(type === 'string') {
    if(typeof value !== 'string') throw new TypeError('Invalid string value')
    return
  }
  if(type === 'hash') {
    if(!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw new TypeError('Invalid hash value')
    const keys = Reflect.ownKeys(value)
    if(keys.length > 1000000 || keys.some(k => typeof k !== 'string' || !Object.getOwnPropertyDescriptor(value, k).enumerable || !('value' in Object.getOwnPropertyDescriptor(value, k)) || typeof value[k] !== 'string')) throw new TypeError('Invalid hash value')
    return
  }
  if(!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || value.length > 1000000 || Reflect.ownKeys(value).length !== value.length + 1 || Array.from({length: value.length}, (_, i) => Object.getOwnPropertyDescriptor(value, String(i))).some(d => !d || !d.enumerable || !('value' in d))) throw new TypeError('Invalid collection value')
  if(type === 'zset') {
    const seen = new Set()
    for(const pair of value) {
      if(!Array.isArray(pair) || Object.getPrototypeOf(pair) !== Array.prototype || pair.length !== 2 || Reflect.ownKeys(pair).length !== 3 || [0, 1].some(i => { const d = Object.getOwnPropertyDescriptor(pair, String(i)); return !d || !d.enumerable || !('value' in d) }) || typeof pair[0] !== 'string' || typeof pair[1] !== 'number' || !Number.isFinite(pair[1]) || seen.has(pair[0])) throw new TypeError('Invalid sorted set value')
      seen.add(pair[0])
    }
  } else {
    if(value.some(item => typeof item !== 'string') || type === 'set' && new Set(value).size !== value.length) throw new TypeError('Invalid collection members')
  }
}

/** Encode a strictly validated public record. */
export function encodePackageDataRecord(record) {
  fields(record, ['scriptId', 'name', 'type', 'value'])
  key(record.scriptId, record.name)
  validateValue(record.type, record.value)
  const bytes = Buffer.from(JSON.stringify({scriptId: record.scriptId, name: record.name, type: record.type, value: record.value}), 'utf8')
  if(bytes.length > PACKAGE_DATA_LIMITS.bytes) throw new RangeError('Script data record is too large')
  return bytes
}

/** Decode a bounded UTF-8 public record. */
export function decodePackageDataRecord(buffer) {
  if(!Buffer.isBuffer(buffer) || buffer.length > PACKAGE_DATA_LIMITS.bytes) throw new TypeError('Invalid script data bytes')
  const record = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(buffer))
  encodePackageDataRecord(record)
  return record
}

/** Validate and bound a collection of records. */
function recordsInput(records) {
  if(!Array.isArray(records) || records.length > PACKAGE_DATA_LIMITS.records) throw new TypeError('Invalid script data records')
  let size = 0
  const seen = new Set()
  return records.map(record => {
    const bytes = encodePackageDataRecord(record)
    size += bytes.length
    if(size > PACKAGE_DATA_LIMITS.bytes) throw new RangeError('Script data is too large')
    const id = JSON.stringify([record.scriptId, record.name])
    if(seen.has(id)) throw new TypeError('Duplicate script data key')
    seen.add(id)
    return decodePackageDataRecord(bytes)
  })
}

/** Normalize unordered Redis collections for comparison. */
function comparable(record) {
  let value = record.value
  if(record.type === 'hash') value = Object.keys(value).sort(ordinal).map(k => [k, value[k]])
  if(record.type === 'set') value = [...value].sort(ordinal)
  if(record.type === 'zset') value = [...value].sort((a, b) => ordinal(a[0], b[0]))
  return JSON.stringify([record.type, value])
}

/** Create internal, synchronous package storage operations. */
export function createPackageDataStore(database, {now = Date.now} = {}) {
  if(!database || typeof database.prepare !== 'function' || typeof database.exec !== 'function' || typeof now !== 'function') throw new TypeError('A synchronous SQLite database and clock are required')
  const exists = name => !!database.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)
  const transaction = (mode, action) => {
    database.exec(`BEGIN ${mode}`)
    try {
      const result = action()
      database.exec('COMMIT')
      return result
    } catch(error) {
      try { database.exec('ROLLBACK') } catch {}
      throw error
    }
  }
  const materialize = (id, name, row) => {
    if(id && row?.value === 'null') {
      row.value = JSON.stringify(readPayload(database, id, name, row.type))
    }
  }
  const read = record => {
    const row = exists('script_store_records') ? database.prepare('SELECT type,value,expires_at,revision FROM script_store_records WHERE script_id=? AND name=?').get(record.scriptId, record.name) : undefined
    materialize(record.scriptId, record.name, row)
    const tombstone = exists('script_store_revisions') ? database.prepare('SELECT revision FROM script_store_revisions WHERE script_id=? AND name=?').get(record.scriptId, record.name) : undefined
    const fingerprint = hash(JSON.stringify([row ? [row.type, row.value, row.expires_at, row.revision] : null, tombstone?.revision ?? null]))
    let status = 'added'
    if(row) {
      status = 'conflict'
      if(row.expires_at === null) {
        try {
          const current = {scriptId: record.scriptId, name: record.name, type: row.type, value: JSON.parse(row.value)}
          encodePackageDataRecord(current)
          if(comparable(current) === comparable(record)) status = 'unchanged'
        } catch {}
      }
    }
    return {row, tombstone, status, fingerprint}
  }
  const receipt = (installationId, digest) => {
    if(typeof installationId !== 'string' || !/^[0-9a-f]{32}$/.test(installationId) || typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) throw new TypeError('Invalid installation identity')
    if(!exists('script_package_data_installs')) return null
    const row = database.prepare('SELECT digest,result FROM script_package_data_installs WHERE installation_id=?').get(installationId)
    if(!row) return null
    if(row.digest !== digest) throw new Error('Installation ID already used with another digest')
    return JSON.parse(row.result)
  }
  return {
    /** Persist one validated import plan without replacing an existing installation. */
    stage(installationId, digest, plan) {
      if(receipt(installationId, digest)) throw new Error('Installation ID already completed')
      const value = JSON.stringify(plan)
      if(Buffer.byteLength(value) > PACKAGE_DATA_LIMITS.bytes * 2 + 4 * 1024 * 1024) throw new RangeError('Package data stage is too large')
      return transaction('IMMEDIATE', () => {
        database.exec('CREATE TABLE IF NOT EXISTS script_package_data_stages (installation_id TEXT PRIMARY KEY,digest TEXT NOT NULL,plan TEXT NOT NULL)')
        const prior = database.prepare('SELECT digest,plan FROM script_package_data_stages WHERE installation_id=?').get(installationId)
        if(prior && (prior.digest !== digest || prior.plan !== value)) throw new Error('Installation ID already used with another plan')
        if(!prior) database.prepare('INSERT INTO script_package_data_stages(installation_id,digest,plan) VALUES(?,?,?)').run(installationId, digest, value)
      })
    },
    /** Read a durable import plan and reject a changed installation digest. */
    staged(installationId, digest) {
      receipt(installationId, digest)
      if(!exists('script_package_data_stages')) return null
      const row = database.prepare('SELECT digest,plan FROM script_package_data_stages WHERE installation_id=?').get(installationId)
      if(!row) return null
      if(row.digest !== digest) throw new Error('Installation ID already used with another digest')
      if(Buffer.byteLength(row.plan) > PACKAGE_DATA_LIMITS.bytes * 2 + 4 * 1024 * 1024) throw new RangeError('Package data stage is too large')
      return JSON.parse(row.plan)
    },
    /** Remove a stage only after Host confirms that source was not committed. */
    discard(installationId, digest) {
      receipt(installationId, digest)
      if(!exists('script_package_data_stages')) return
      const row = database.prepare('SELECT digest FROM script_package_data_stages WHERE installation_id=?').get(installationId)
      if(row && row.digest !== digest) throw new Error('Installation ID already used with another digest')
      database.prepare('DELETE FROM script_package_data_stages WHERE installation_id=? AND digest=?').run(installationId, digest)
    },
    /** Read eligible data from a single consistent SQLite snapshot. */
    snapshot(scriptIds) {
      if(!Array.isArray(scriptIds) || !scriptIds.length || scriptIds.length > PACKAGE_DATA_LIMITS.records + 1 || new Set(scriptIds).size !== scriptIds.length) throw new TypeError('Invalid script IDs')
      for(const id of scriptIds) key(id, 'x')
      return transaction('DEFERRED', () => {
        if(!exists('script_store_records')) return []
        const statement = database.prepare("SELECT script_id,name,type,value,revision FROM script_store_records WHERE script_id=? AND substr(name,1,2) != '__' AND expires_at IS NULL")
        const result = []
        let total = 0
        for(const id of scriptIds) for(const row of statement.iterate(id)) {
          materialize(row.script_id, row.name, row)
          const record = {scriptId: row.script_id, name: row.name, type: row.type, value: JSON.parse(row.value)}
          const bytes = encodePackageDataRecord(record)
          total += bytes.length
          if(total > PACKAGE_DATA_LIMITS.bytes || result.length >= PACKAGE_DATA_LIMITS.records || !Number.isSafeInteger(row.revision) || row.revision < 1) throw new RangeError('Invalid or oversized script data snapshot')
          result.push({record, revision: row.revision, sha256: hash(bytes), bytes})
        }
        return result.sort((a, b) => ordinal(a.record.scriptId, b.record.scriptId) || ordinal(a.record.name, b.record.name))
      })
    },
    /** Compare records without modifying the database. */
    preview(records) {
      const input = recordsInput(records)
      return transaction('DEFERRED', () => input.map(record => {
        const state = read(record)
        return {scriptId: record.scriptId, name: record.name, status: state.status, fingerprint: state.fingerprint}
      }))
    },
    /** Apply a previously previewed set atomically and record its receipt. */
    apply(records, expected, {installationId, digest, overwrite = false} = {}) {
      const input = recordsInput(records)
      if(typeof overwrite !== 'boolean' || !Array.isArray(expected) || expected.length !== input.length) throw new TypeError('Invalid application options')
      return transaction('IMMEDIATE', () => {
        const prior = receipt(installationId, digest)
        if(prior) return prior
        const expectedMap = new Map()
        for(const item of expected) {
          fields(item, ['scriptId', 'name', 'status', 'fingerprint'])
          key(item.scriptId, item.name)
          if(!['added', 'unchanged', 'conflict'].includes(item.status) || typeof item.fingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(item.fingerprint)) throw new TypeError('Invalid preview')
          const id = JSON.stringify([item.scriptId, item.name])
          if(expectedMap.has(id)) throw new TypeError('Duplicate preview')
          expectedMap.set(id, item)
        }
        const states = input.map(record => {
          const state = read(record)
          const expectedItem = expectedMap.get(JSON.stringify([record.scriptId, record.name]))
          if(!expectedItem || expectedItem.fingerprint !== state.fingerprint || expectedItem.status !== state.status) throw new Error('Script data changed since preview')
          return state
        })
        database.exec('CREATE TABLE IF NOT EXISTS script_store_records (script_id TEXT NOT NULL,name TEXT NOT NULL,type TEXT NOT NULL,value TEXT NOT NULL,expires_at INTEGER,revision INTEGER NOT NULL,PRIMARY KEY(script_id,name)); CREATE TABLE IF NOT EXISTS script_store_revisions (script_id TEXT NOT NULL,name TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(script_id,name)); CREATE TABLE IF NOT EXISTS script_package_data_installs (installation_id TEXT PRIMARY KEY,digest TEXT NOT NULL,result TEXT NOT NULL)')
        ensureFieldSchema(database)
        const write = database.prepare('INSERT INTO script_store_records(script_id,name,type,value,expires_at,revision) VALUES(?,?,?,?,NULL,?) ON CONFLICT(script_id,name) DO UPDATE SET type=excluded.type,value=excluded.value,expires_at=NULL,revision=excluded.revision')
        const rev = database.prepare('INSERT INTO script_store_revisions(script_id,name,revision) VALUES(?,?,?) ON CONFLICT(script_id,name) DO UPDATE SET revision=excluded.revision')
        const counts = {added: 0, unchanged: 0, kept: 0, replaced: 0}
        for(let i = 0; i < input.length; i++) {
          const record = input[i], state = states[i]
          if(state.status === 'unchanged') { counts.unchanged++; continue }
          if(state.status === 'conflict' && !overwrite) { counts.kept++; continue }
          const rowRevision = state.row?.revision ?? 0, tombstoneRevision = state.tombstone?.revision ?? 0
          if(!Number.isSafeInteger(rowRevision) || rowRevision < 0 || !Number.isSafeInteger(tombstoneRevision) || tombstoneRevision < 0) throw new RangeError('Invalid script data revision')
          const revision = Math.max(rowRevision, tombstoneRevision) + 1
          if(!Number.isSafeInteger(revision) || revision < 1) throw new RangeError('Invalid script data revision')
          rev.run(record.scriptId, record.name, revision)
          if(isDictionary(record.scriptId, record.name)) {
            if(!['string', 'hash'].includes(record.type)) throw new TypeError('Invalid dictionary package type')
            const values = record.type === 'string' ? JSON.parse(record.value) : record.value
            replacePayload(database, record.scriptId, record.name, 'hash', validateDictionary(values))
            write.run(record.scriptId, record.name, 'hash', 'null', revision)
          } else {
            replacePayload(database, record.scriptId, record.name, record.type, record.value)
            write.run(record.scriptId, record.name, record.type, 'null', revision)
          }
          counts[state.status === 'added' ? 'added' : 'replaced']++
        }
        database.prepare('INSERT INTO script_package_data_installs(installation_id,digest,result) VALUES(?,?,?)').run(installationId, digest, JSON.stringify(counts))
        if(exists('script_package_data_stages')) database.prepare('DELETE FROM script_package_data_stages WHERE installation_id=? AND digest=?').run(installationId, digest)
        return counts
      })
    },
    /** Return an existing receipt and reject reuse with a different digest. */
    status(installationId, digest) {
      return receipt(installationId, digest)
    }
  }
}
