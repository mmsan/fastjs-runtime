// Redis-style SQLite storage whose namespace is fixed at construction time.
import {ensureFieldSchema, checkPayload, readPayload, replacePayload, physicalKey} from './script-fields.js'
import {dictionaryOwner, migrateDictionaryFields, isDictionary, validateDictionary} from './dictionary-fields.js'
import {temporaryExpiry} from './temporary-expiry.js'
import {canonicalFeatureId,canonicalBase62FeatureId} from './feature-id.js'

const recordTable = 'script_store_records'
const revisionTable = 'script_store_revisions'
const supportedTypes = new Set(['string', 'hash', 'list', 'set', 'zset'])

const text = value => Buffer.isBuffer(value) ? value.toString() : String(value)
// SQLite TEXT's BINARY collation and Redis member ordering compare UTF-8 bytes.
const lexical = (left, right) => Buffer.compare(Buffer.from(left), Buffer.from(right))
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key)

function storageError(code, message) {
  const error = new Error(`${code} ${message}`)
  error.code = code
  return error
}

/** Translate Redis globs in memory so SQL LIKE cannot interpret %, _ or escapes. */
export function globToRegExp(pattern = '*') {
  const source = String(pattern)
  const escape = character => character.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
  let expression = '^'
  for(let index = 0; index < source.length; index++) {
    const character = source[index]
    if(character === '\\') {
      expression += escape(index + 1 < source.length ? source[++index] : '\\')
    } else if(character === '*') {
      expression += '[\\s\\S]*'
    } else if(character === '?') {
      expression += '[\\s\\S]'
    } else if(character === '[') {
      let end = index + 1
      if(source[end] === '^' || source[end] === '!') end++
      if(source[end] === ']') end++
      for(; end < source.length && source[end] !== ']'; end++) {
        if(source[end] === '\\' && end + 1 < source.length) end++
      }
      if(end >= source.length) {
        expression += '\\['
        continue
      }
      let content = source.slice(index + 1, end)
      const negated = content.startsWith('^') || content.startsWith('!')
      if(negated) content = content.slice(1)
      let characterClass = ''
      for(let position = 0; position < content.length; position++) {
        const item = content[position]
        if(item === '\\' && position + 1 < content.length) {
          const literal = content[++position]
          characterClass += /[\\\]\[\^-]/.test(literal) ? '\\' + literal : literal
        } else {
          characterClass += /[\\\]\[\^]/.test(item) ? '\\' + item : item
        }
      }
      try {
        new RegExp('[' + (negated ? '^' : '') + characterClass + ']')
        expression += '[' + (negated ? '^' : '') + characterClass + ']'
      } catch {
        expression += escape(source.slice(index, end + 1))
      }
      index = end
    } else {
      expression += escape(character)
    }
  }
  // JavaScript's $ also matches before a final newline; require the actual end.
  return new RegExp(expression + '(?![\\s\\S])', 'u')
}

function range(values, start, end) {
  const from = Math.max(0, Number(start) < 0 ? values.length + Number(start) : Number(start))
  const to = Number(end) < 0 ? values.length + Number(end) : Number(end)
  return to < from ? [] : values.slice(from, to + 1)
}

function scanPage(values, cursor, count) {
  const start = Math.max(0, Math.floor(Number(cursor) || 0))
  const page = values.slice(start, start + count)
  return [start + page.length >= values.length ? '0' : String(start + page.length), page]
}

export class ScriptDbStore {
  #database
  #scriptId
  #now
  #existingOnly
  #transactionDepth = 0

  constructor({database, scriptId, now = Date.now, existingOnly = false}) {
    if(!database || typeof database.prepare !== 'function' || typeof database.exec !== 'function') {
      throw new TypeError('A synchronous SQLite database is required')
    }
    if(typeof scriptId !== 'string') throw new TypeError('An explicit resolved scriptId string is required')
    const scope=scriptId===''?'':scriptId.length===22?canonicalBase62FeatureId(scriptId):canonicalFeatureId(scriptId)
    if(scope===null)throw new TypeError('A valid persistent script ID is required')
    if(typeof now !== 'function') throw new TypeError('now must be a function')
    this.#database = database
    this.#scriptId = scope
    this.#existingOnly = existingOnly
    this.#now = now
    this.#transaction(() => {
      database.exec(
        `CREATE TABLE IF NOT EXISTS ${recordTable} (` +
        'script_id TEXT NOT NULL,name TEXT NOT NULL,type TEXT NOT NULL,value TEXT NOT NULL,' +
        'expires_at INTEGER,revision INTEGER NOT NULL,PRIMARY KEY(script_id,name));' +
        `CREATE TABLE IF NOT EXISTS ${revisionTable} (` +
        'script_id TEXT NOT NULL,name TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(script_id,name));'
      )
      ensureFieldSchema(database)
      if(scope === dictionaryOwner && database.prepare("SELECT 1 FROM script_store_records WHERE script_id=? AND type='string' AND name IN ('dictionary','dictionary_en')").get(scope)) {
        migrateDictionaryFields(database, true)
      }
    })
  }

  get scriptId() { return this.#scriptId }

  #clock() {
    const value = Number(this.#now())
    if(!Number.isSafeInteger(value)) throw storageError('FAST_STORAGE_CLOCK', 'Clock must return safe integer milliseconds')
    return value
  }

  // No asynchronous boundary is allowed between the read and commit.
  #transaction(action) {
    if(this.#transactionDepth) return action()
    this.#database.exec('BEGIN IMMEDIATE')
    this.#transactionDepth++
    try {
      const result = action()
      if(result && typeof result.then === 'function') {
        throw storageError('FAST_STORAGE_ASYNC_UPDATE', 'Transaction callbacks must be synchronous')
      }
      this.#database.exec('COMMIT')
      return result
    } catch(error) {
      try { this.#database.exec('ROLLBACK') } catch {}
      throw error
    } finally {
      this.#transactionDepth--
    }
  }

  /** Hold a consistent revision and payload snapshot across separate SQLite statements. */
  #snapshot(action) {
    if(this.#transactionDepth || this.#database.isTransaction) return action()
    this.#database.exec('BEGIN')
    try {
      const result = action()
      this.#database.exec('COMMIT')
      return result
    } catch(error) {
      this.#database.exec('ROLLBACK')
      throw error
    }
  }

  #raw(name) {
    return this.#database.prepare(`SELECT type,value,expires_at,revision FROM ${recordTable} WHERE script_id=? AND name=?`)
      .get(this.#scriptId, text(name))
  }

  #read(name, metadataOnly = false) {
    return this.#snapshot(() => {
      const row = this.#raw(name)
      if(!row || row.expires_at !== null && Number(row.expires_at) <= this.#clock()) return null
      if(row.value === 'null' && this.#scriptId && (metadataOnly || row.type === 'hash')) {
        if(!supportedTypes.has(row.type) || !Number.isSafeInteger(row.revision) || row.revision < 1 ||
            row.expires_at !== null && !Number.isSafeInteger(row.expires_at)) throw storageError('FAST_STORAGE_CORRUPT', 'Invalid metadata')
        checkPayload(this.#database, this.#scriptId, name, row.type)
        return {type: row.type, value: null, expiresAt: row.expires_at, revision: row.revision}
      }
      let value
      try {
        value = row.value === 'null' && this.#scriptId
          ? readPayload(this.#database, this.#scriptId, name, row.type)
          : JSON.parse(row.value)
      } catch {
        throw storageError('FAST_STORAGE_CORRUPT', `Invalid storage record: ${text(name)}`)
      }
      const valid = supportedTypes.has(row.type) && (
        row.type === 'string' ? typeof value === 'string' :
        row.type === 'hash' ? value !== null && !Array.isArray(value) && typeof value === 'object' && Object.values(value).every(item => typeof item === 'string') :
        row.type === 'zset' ? Array.isArray(value) && value.every(item => Array.isArray(item) && item.length === 2 && typeof item[0] === 'string' && Number.isFinite(item[1])) && new Set(value.map(item => item[0])).size === value.length :
        Array.isArray(value) && value.every(item => typeof item === 'string') && (row.type !== 'set' || new Set(value).size === value.length)
      )
      if(!valid || !Number.isSafeInteger(row.revision) || row.revision < 1 || row.expires_at !== null && !Number.isSafeInteger(row.expires_at)) {
        throw storageError('FAST_STORAGE_CORRUPT', `Invalid ${row.type} record: ${text(name)}`)
      }
      return {type: row.type, value, expiresAt: row.expires_at === null ? null : Number(row.expires_at), revision: row.revision}
    })
  }

  #typed(name, type) {
    const row = this.#read(name)
    if(row && row.type !== type) this.wrongType(name)
    return row
  }

  #nextRevision(name) {
    const previous = this.#database.prepare(`SELECT revision FROM ${revisionTable} WHERE script_id=? AND name=?`)
      .get(this.#scriptId, text(name))?.revision ?? 0
    const current = this.#raw(name)?.revision ?? 0
    if(!Number.isSafeInteger(previous) || !Number.isSafeInteger(current) || previous < 0 || current < 0) {
      throw storageError('FAST_STORAGE_CORRUPT', `Invalid revision: ${text(name)}`)
    }
    const revision = Math.max(previous, current) + 1
    if(!Number.isSafeInteger(revision)) throw storageError('FAST_STORAGE_REVISION_OVERFLOW', `Revision overflow: ${text(name)}`)
    this.#database.prepare(`INSERT INTO ${revisionTable}(script_id,name,revision) VALUES(?,?,?) ` +
      'ON CONFLICT(script_id,name) DO UPDATE SET revision=excluded.revision').run(this.#scriptId, text(name), revision)
    return revision
  }

  #write(name, type, value, expiresAt = null, persist = false) {
    if(isDictionary(this.#scriptId, name) && (type !== 'hash' || value !== null)) {
      throw new TypeError('Dictionary keys must be indexed hashes')
    }
    if(expiresAt === null && !persist) expiresAt = temporaryExpiry(name, () => this.#clock())
    if(this.#existingOnly) {
      const row = this.#read(name)
      if(!row) throw storageError('FAST_STORAGE_MISSING', 'Database management cannot create a key')
      if(row.type !== type) this.wrongType(name)
    }
    const revision = this.#nextRevision(name)
    if(this.#scriptId && value !== null) replacePayload(this.#database, this.#scriptId, text(name), type, value)
    this.#database.prepare(`INSERT INTO ${recordTable}(script_id,name,type,value,expires_at,revision) VALUES(?,?,?,?,?,?) ` +
      'ON CONFLICT(script_id,name) DO UPDATE SET type=excluded.type,value=excluded.value,expires_at=excluded.expires_at,revision=excluded.revision')
      .run(this.#scriptId, text(name), type, this.#scriptId ? 'null' : JSON.stringify(value), expiresAt, revision)
    return {type, value, expiresAt, revision}
  }

  #delete(name) {
    const row = this.#raw(name)
    if(!row) return 0
    this.#nextRevision(name)
    return Number(this.#database.prepare(`DELETE FROM ${recordTable} WHERE script_id=? AND name=?`).run(this.#scriptId, text(name)).changes)
  }

  #expiration(seconds, fallback = null) {
    if(seconds === undefined) return fallback
    if(seconds === null) return null
    const value = Number(seconds)
    const expiresAt = this.#clock() + value * 1000
    if(!Number.isFinite(value) || !Number.isSafeInteger(expiresAt)) {
      throw storageError('FAST_STORAGE_INVALID_EXPIRY', 'Expiration must produce safe integer milliseconds')
    }
    return expiresAt
  }

  /** Enforce the fixed deadline of an automatic daily bucket inside the write transaction. */
  #checkPeriodExpiration(expiresAt) {
    if(expiresAt === undefined) return
    if(!Number.isSafeInteger(expiresAt)) throw storageError('FAST_STORAGE_INVALID_EXPIRY', 'Invalid automatic daily data deadline.')
    if(expiresAt <= this.#clock()) {
      throw storageError('FAST_STORAGE_PERIOD_EXPIRED', 'The automatic daily data bucket has expired.')
    }
  }

  // Synchronous snapshots support persistent proxies without detached scope lookup.
  readRecord(name) {
    return this.#snapshot(() => {
      const row = this.#read(name)
      if(row?.type === 'hash' && row.value === null) row.value = readPayload(this.#database, this.#scriptId, name, 'hash')
      return row
    })
  }
  getSync(name) { return this.#typed(name, 'string')?.value ?? null }

  compareAndSet(name, expectedRevision, value, expireSeconds, expiresAt) {
    if(expectedRevision !== null && (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)) {
      throw new TypeError('expectedRevision must be null or a positive safe integer')
    }
    return this.#transaction(() => {
      this.#checkPeriodExpiration(expiresAt)
      const row = this.#read(name)
      if((row?.revision ?? null) !== expectedRevision) {
        throw storageError('FAST_STORAGE_CONFLICT', `Record revision changed: ${text(name)}`)
      }
      if(row && row.type !== 'string') this.wrongType(name)
      if(typeof value !== 'string') throw new TypeError('compareAndSet requires a string payload')
      return this.#write(name, 'string', value, expiresAt ?? this.#expiration(expireSeconds, row?.expiresAt ?? null))
    })
  }

  atomicUpdate(name, updater, expireSeconds) {
    return this.atomicUpdateRecord(name, updater, expireSeconds)?.value ?? null
  }

  // Return the exact committed revision, rather than performing a racy follow-up read.
  atomicUpdateRecord(name, updater, expireSeconds, expiresAt) {
    if(typeof updater !== 'function') throw new TypeError('updater must be a synchronous function')
    if(updater.constructor?.name === 'AsyncFunction') throw storageError('FAST_STORAGE_ASYNC_UPDATE', 'updater must be synchronous')
    return this.#transaction(() => {
      this.#checkPeriodExpiration(expiresAt)
      const row = this.#typed(name, 'string')
      const value = updater(row?.value ?? null)
      if(value && typeof value.then === 'function') {
        throw storageError('FAST_STORAGE_ASYNC_UPDATE', 'updater must be synchronous')
      }
      if(value === null) { this.#delete(name); return null }
      if(typeof value !== 'string') throw new TypeError('updater must return a string or null')
      this.#checkPeriodExpiration(expiresAt)
      return this.#write(name, 'string', value, expiresAt ?? this.#expiration(expireSeconds, row?.expiresAt ?? null))
    })
  }

  cleanup(name) {
    return this.#transaction(() => {
      const row = this.#raw(name)
      return row && row.expires_at !== null && Number(row.expires_at) <= this.#clock() ? this.#delete(name) : 0
    })
  }

  /** Remove retired daily buckets across the project, preserving their revision history. */
  pruneDailyRecords(oldestBucket) {
    const before = '__dataToday:' + oldestBucket
    const retired = "type='string' AND name<? AND name GLOB '__dataToday:[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'"
    return this.#transaction(() => {
      this.#database.prepare(`INSERT INTO ${revisionTable}(script_id,name,revision) ` +
        `SELECT script_id,name,revision FROM ${recordTable} WHERE ${retired} ` +
        `ON CONFLICT(script_id,name) DO UPDATE SET revision=MAX(${revisionTable}.revision,excluded.revision)`).run(before)
      return this.#database.prepare(`DELETE FROM ${recordTable} WHERE ${retired}`).run(before).changes
    })
  }

  keyType(name) { return this.#read(name, true)?.type }
  wrongType(name) { throw storageError('WRONGTYPE', `Operation against a key holding the wrong kind of value: ${text(name)}`) }
  assertType(name, type) { return this.#typed(name, type)?.type }

  async get(name) { return this.getSync(name) }
  async set(name, value, expireSeconds) {
    return this.#transaction(() => {
      this.#write(name, 'string', text(value), !expireSeconds ? null : this.#expiration(expireSeconds))
      return 'OK'
    })
  }
  async setex(name, seconds, value) {
    return this.#transaction(() => { this.#write(name, 'string', text(value), this.#expiration(seconds)); return 'OK' })
  }
  async incr(name) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'string')
      if(row && !/^-?\d+$/.test(row.value)) throw storageError('ERR', `Value is not an integer: ${text(name)}`)
      const value = row ? Number(row.value) + 1 : 1
      if(!Number.isSafeInteger(value) || row && !Number.isSafeInteger(Number(row.value))) {
        throw storageError('ERR', `Value is not a safe integer: ${text(name)}`)
      }
      this.#write(name, 'string', String(value), row?.expiresAt ?? null)
      return value
    })
  }
  async del(...names) {
    return this.#transaction(() => names.reduce((count, name) => {
      const existed = !!this.#read(name)
      this.#delete(name)
      return count + Number(existed)
    }, 0))
  }
  async remove(...names) { return this.del(...names) }
  async exists(name) { return this.#read(name, true) ? 1 : 0 }
  async type(name) { return this.keyType(name) ?? 'none' }
  async expire(name, seconds) {
    return this.#transaction(() => {
      const row = this.#read(name)
      if(!row) return 0
      const expiresAt = this.#expiration(seconds)
      if(expiresAt !== null && expiresAt <= this.#clock()) this.#delete(name)
      else this.#write(name, row.type, row.value, expiresAt)
      return 1
    })
  }
  setExpiration(name, seconds) {
    return this.#transaction(() => {
      const row = this.#read(name)
      if(!row) return 0
      this.#write(name, row.type, row.value, this.#expiration(seconds))
      return 1
    })
  }
  async persist(name) {
    return this.#transaction(() => {
      const row = this.#read(name)
      if(!row || row.expiresAt === null) return 0
      this.#write(name, row.type, row.value, null, true)
      return 1
    })
  }
  async ttl(name) {
    const row = this.#read(name, true)
    return !row ? -2 : row.expiresAt === null ? -1 : Math.max(0, Math.ceil((row.expiresAt - this.#clock()) / 1000))
  }
  async rename(from, to) {
    return this.#transaction(() => {
      const row = this.readRecord(from)
      if(!row) throw storageError('ERR', `Key does not exist: ${text(from)}`)
      if(text(from) === text(to)) return 'OK'
      if(isDictionary(this.#scriptId, from) || isDictionary(this.#scriptId, to)) throw new Error('Dictionary names are fixed')
      this.#delete(to)
      this.#write(to, row.type, row.value, row.expiresAt)
      this.#delete(from)
      return 'OK'
    })
  }

  #names() {
    return this.#database.prepare(`SELECT name FROM ${recordTable} WHERE script_id=? AND (expires_at IS NULL OR expires_at>?) ORDER BY name`)
      .all(this.#scriptId, this.#clock()).map(row => row.name)
  }
  async keys(pattern = '*') { const regex = globToRegExp(pattern); return this.#names().filter(name => regex.test(name)) }
  async keysWithPrefix(prefix = '') { return this.#names().filter(name => name.startsWith(text(prefix))) }
  async prefix(prefix = '') { return this.keysWithPrefix(prefix) }
  async scan(cursor = 0, ...options) {
    const {count, match} = this.scanOptions(options)
    const regex = globToRegExp(match ?? '*')
    return scanPage(this.#names().filter(name => regex.test(name)), cursor, count)
  }
  // Clear accepts a literal prefix, never a glob; revision history is retained.
  async clear(prefix = '') {
    return this.#transaction(() => {
      const names = this.#database.prepare(`SELECT name FROM ${recordTable} WHERE script_id=? ORDER BY name`).all(this.#scriptId)
        .map(row => row.name).filter(name => name.startsWith(text(prefix)))
      let count = 0
      for(const name of names) { count += Number(!!this.#read(name)); this.#delete(name) }
      return count
    })
  }

  /** Read a single indexed field without decoding the corpus. */
  async hget(name, field) {
    return this.#snapshot(() => {
      const row = this.#typed(name, 'hash')
      if(!row) return null
      if(row.value === null) return this.#database.prepare('SELECT value FROM store_hashes WHERE name=? AND field=? AND script_id=?').get(physicalKey(this.#scriptId, name), text(field), this.#scriptId)?.value ?? null
      return own(row.value, text(field)) ? row.value[text(field)] : null
    })
  }

  /** Query alternative spellings in order in one SQLite statement. */
  dictionaryWords(name, words) {
    return this.#snapshot(() => {
      if(!isDictionary(this.#scriptId, name)) throw new TypeError('Invalid dictionary owner')
      if(!this.#typed(name, 'hash')) return words.map(() => null)
      return this.#database.prepare('SELECT h.value FROM json_each(?) w LEFT JOIN store_hashes h ON h.name=? AND h.field=w.value AND h.script_id=? ORDER BY w.key')
        .all(JSON.stringify(words), physicalKey(this.#scriptId, name), this.#scriptId).map(row => row.value)
    })
  }

  /** Commit an entire validated publication or roll it back on the first conflict. */
  publishDictionary(name, entries) {
    if(!isDictionary(this.#scriptId, name) || this.#existingOnly) throw new TypeError('Invalid dictionary owner')
    validateDictionary(entries)
    return this.#transaction(() => {
      const row = this.#typed(name, 'hash')
      if(!row) replacePayload(this.#database, this.#scriptId, name, 'hash', {})
      const find = this.#database.prepare('SELECT value FROM store_hashes WHERE name=? AND field=? AND script_id=?')
      const insert = this.#database.prepare('INSERT INTO store_hashes(name,field,value,script_id) VALUES(?,?,?,?)')
      let added = 0, unchanged = 0
      for(const [field, value] of Object.entries(entries)) {
        const previous = find.get(physicalKey(this.#scriptId, name), field, this.#scriptId)
        if(previous) {
          if(previous.value !== value) throw storageError('FAST_DICTIONARY_CONFLICT', 'Conflicting dictionary entry')
          unchanged++
        } else {
          insert.run(physicalKey(this.#scriptId, name), field, value, this.#scriptId)
          added++
        }
      }
      if(added || !row) this.#write(name, 'hash', null, row?.expiresAt ?? null)
      return {added, unchanged}
    })
  }

  async hset(name, field, value) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'hash')
      if(this.#scriptId && (!row || row.value === null)) {
        if(isDictionary(this.#scriptId, name)) validateDictionary({[text(field)]: text(value)})
        if(!row) replacePayload(this.#database, this.#scriptId, name, 'hash', {})
        const existed = this.#database.prepare('SELECT script_id FROM store_hashes WHERE name=? AND field=?').get(physicalKey(this.#scriptId, name), text(field))
        if(existed && existed.script_id !== this.#scriptId) throw storageError('FAST_STORAGE_CONFLICT', 'Hash field ownership mismatch')
        this.#database.prepare('INSERT INTO store_hashes(name,field,value,script_id) VALUES(?,?,?,?) ON CONFLICT(name,field) DO UPDATE SET value=excluded.value')
          .run(physicalKey(this.#scriptId, name), text(field), text(value), this.#scriptId)
        this.#write(name, 'hash', null, row?.expiresAt ?? null)
        return existed ? 0 : 1
      }
      const hash = Object.assign(Object.create(null), row?.value ?? {})
      const existed = own(hash, text(field))
      hash[text(field)] = text(value)
      this.#write(name, 'hash', hash, row?.expiresAt ?? null)
      return existed ? 0 : 1
    })
  }
  async hdel(name, ...fields) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'hash')
      if(!row) return 0
      let count = 0
      if(row.value === null) {
        const remove = this.#database.prepare('DELETE FROM store_hashes WHERE name=? AND field=? AND script_id=?')
        for(const field of fields) count += remove.run(physicalKey(this.#scriptId, name), text(field), this.#scriptId).changes
        if(count) {
          if(this.#database.prepare('SELECT 1 FROM store_hashes WHERE name=? LIMIT 1').get(physicalKey(this.#scriptId, name))) this.#write(name, 'hash', null, row.expiresAt)
          else this.#delete(name)
        }
        return count
      }
      for(const field of fields) if(own(row.value, text(field))) { delete row.value[text(field)]; count++ }
      if(count) Object.keys(row.value).length ? this.#write(name, 'hash', row.value, row.expiresAt) : this.#delete(name)
      return count
    })
  }
  async hexists(name, field) {
    return Number(await this.hget(name, field) !== null)
  }
  async hlen(name) {
    return this.#snapshot(() => {
      const row = this.#typed(name, 'hash')
      if(row?.value === null) return this.#database.prepare('SELECT count(*) AS n FROM store_hashes WHERE script_id=? AND name=?').get(this.#scriptId, physicalKey(this.#scriptId, name)).n
      return Object.keys(row?.value ?? {}).length
    })
  }
  async hgetall(name) {
    return this.#snapshot(() => {
      const row = this.#typed(name, 'hash')
      if(row?.value === null) return readPayload(this.#database, this.#scriptId, name, 'hash')
      const hash = row?.value ?? {}
      return Object.fromEntries(Object.keys(hash).sort(lexical).map(field => [field, hash[field]]))
    })
  }
  async hscan(name, cursor = 0, ...options) {
    return this.#snapshot(() => {
      const row = this.#typed(name, 'hash')
      const {count, match} = this.scanOptions(options)
      const regex = globToRegExp(match ?? '*')
      if(row?.value === null) {
        const start = Math.max(0, Math.floor(Number(cursor) || 0))
        const physical = physicalKey(this.#scriptId, name)
        if(match === undefined || match === '*') {
          const limit = Math.min(Number.MAX_SAFE_INTEGER, count + 1)
          const rows = this.#database.prepare('SELECT field,value FROM store_hashes WHERE name=? AND script_id=? ORDER BY field LIMIT ? OFFSET ?')
            .all(physical, this.#scriptId, limit, start)
          return [rows.length > count ? String(start + count) : '0', rows.slice(0, count).flatMap(item => [item.field, item.value])]
        }
        const page = []
        let index = 0
        const rows = this.#database.prepare('SELECT field,value FROM store_hashes WHERE name=? AND script_id=? ORDER BY field')
        for(const item of rows.iterate(physical, this.#scriptId)) {
          if(!regex.test(item.field) || index++ < start) continue
          if(page.length === count * 2) return [String(start + count), page]
          page.push(item.field, item.value)
        }
        return ['0', page]
      }
      const hash = row?.value ?? {}
      const [next, page] = scanPage(Object.keys(hash).sort(lexical).filter(field => regex.test(field)), cursor, count)
      return [next, page.flatMap(field => [field, hash[field]])]
    })
  }

  list(name) { return this.#typed(name, 'list')?.value ?? [] }
  #replaceList(name, values, expiresAt = null) {
    if(!values.length) this.#delete(name)
    else this.#write(name, 'list', values.map(text), expiresAt)
  }
  replaceList(name, values) {
    return this.#transaction(() => { const row = this.#typed(name, 'list'); this.#replaceList(name, values, row?.expiresAt ?? null) })
  }
  async lpush(name, ...values) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'list')
      const list = [...values.map(text).reverse(), ...row?.value ?? []]
      if(values.length) this.#replaceList(name, list, row?.expiresAt ?? null)
      return list.length
    })
  }
  async rpush(name, ...values) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'list')
      const list = [...row?.value ?? [], ...values.map(text)]
      if(values.length) this.#replaceList(name, list, row?.expiresAt ?? null)
      return list.length
    })
  }
  async rpop(name) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'list')
      if(!row?.value.length) return null
      const value = row.value.pop()
      this.#replaceList(name, row.value, row.expiresAt)
      return value
    })
  }
  async llen(name) { return this.list(name).length }
  async lindex(name, index) { const list = this.list(name); return list[Number(index) < 0 ? list.length + Number(index) : Number(index)] ?? null }
  async lrange(name, start, end) { return range(this.list(name), start, end) }
  async lset(name, index, value) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'list')
      const normalized = Number(index) < 0 ? (row?.value.length ?? 0) + Number(index) : Number(index)
      if(!row || !Number.isInteger(normalized) || normalized < 0 || normalized >= row.value.length) {
        throw storageError('ERR', `List index is out of range: ${text(name)}[${index}]`)
      }
      row.value[normalized] = text(value)
      this.#replaceList(name, row.value, row.expiresAt)
      return 'OK'
    })
  }
  /** Remove exactly one indexed list item without a placeholder that may collide with user data. */
  async removeListIndex(name, index) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'list')
      const position = Number(index)
      if(!row || !Number.isInteger(position) || position < 0 || position >= row.value.length) {
        throw storageError('ERR', 'Invalid list index')
      }
      row.value.splice(position, 1)
      this.#replaceList(name, row.value, row.expiresAt)
      return 1
    })
  }
  async lrem(name, count, value) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'list')
      if(!row) return 0
      const source = Number(count) < 0 ? [...row.value].reverse() : row.value
      const maximum = Number(count) === 0 ? Infinity : Math.abs(Number(count))
      let removed = 0
      const kept = source.filter(item => item !== text(value) || removed >= maximum ? true : (removed++, false))
      if(removed) this.#replaceList(name, Number(count) < 0 ? kept.reverse() : kept, row.expiresAt)
      return removed
    })
  }

  async sadd(name, ...values) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'set')
      const set = new Set(row?.value ?? [])
      const previousSize = set.size
      for(const value of values) set.add(text(value))
      if(set.size !== previousSize) this.#write(name, 'set', [...set].sort(lexical), row?.expiresAt ?? null)
      return set.size - previousSize
    })
  }
  async srem(name, ...values) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'set')
      if(!row) return 0
      const set = new Set(row.value)
      let count = 0
      for(const value of values) count += Number(set.delete(text(value)))
      if(count) set.size ? this.#write(name, 'set', [...set].sort(lexical), row.expiresAt) : this.#delete(name)
      return count
    })
  }
  async smembers(name) { return (this.#typed(name, 'set')?.value ?? []).sort(lexical) }
  async sismember(name, value) { return Number((this.#typed(name, 'set')?.value ?? []).includes(text(value))) }
  async scard(name) { return (this.#typed(name, 'set')?.value ?? []).length }
  async sscan(name, cursor = 0, ...options) {
    const values = (this.#typed(name, 'set')?.value ?? []).sort(lexical)
    const {count, match} = this.scanOptions(options)
    const regex = globToRegExp(match ?? '*')
    return scanPage(values.filter(value => regex.test(value)), cursor, count)
  }

  #sorted(name, reverse = false) {
    const values = this.#typed(name, 'zset')?.value ?? []
    return values.sort((left, right) => (left[1] - right[1] || lexical(left[0], right[0])) * (reverse ? -1 : 1))
  }
  async zadd(name, ...args) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'zset')
      const set = new Map(row?.value ?? [])
      const previousSize = set.size
      for(let index = 0; index < args.length; index += 2) {
        const score = Number(args[index])
        if(!Number.isFinite(score) || args[index + 1] === undefined) throw storageError('ERR', `zadd parameter is invalid: ${text(name)}`)
        set.set(text(args[index + 1]), score)
      }
      if(args.length) this.#write(name, 'zset', [...set].sort((left, right) => left[1] - right[1] || lexical(left[0], right[0])), row?.expiresAt ?? null)
      return set.size - previousSize
    })
  }
  async zrem(name, ...values) {
    return this.#transaction(() => {
      const row = this.#typed(name, 'zset')
      if(!row) return 0
      const set = new Map(row.value)
      let count = 0
      for(const value of values) count += Number(set.delete(text(value)))
      if(count) set.size ? this.#write(name, 'zset', [...set], row.expiresAt) : this.#delete(name)
      return count
    })
  }
  async zscore(name, value) { const score = new Map(this.#typed(name, 'zset')?.value ?? []).get(text(value)); return score === undefined ? null : String(score) }
  async zcard(name) { return (this.#typed(name, 'zset')?.value ?? []).length }
  async zrange(name, start, end, withScores) { return this.zrange_(name, start, end, false, withScores) }
  async zrevrange(name, start, end, withScores) { return this.zrange_(name, start, end, true, withScores) }
  async zrange_(name, start, end, reverse, withScores) {
    const page = range(this.#sorted(name, reverse), start, end)
    return String(withScores).toLowerCase() === 'withscores' ? page.flatMap(([member, score]) => [member, String(score)]) : page.map(([member]) => member)
  }
  async zscan(name, cursor = 0, ...options) {
    const {count, match} = this.scanOptions(options)
    const regex = globToRegExp(match ?? '*')
    const [next, page] = scanPage(this.#sorted(name).filter(([member]) => regex.test(member)), cursor, count)
    return [next, page.flatMap(([member, score]) => [member, String(score)])]
  }
  scanOptions(options) {
    const parsed = {count: 10, match: undefined}
    for(let index = 0; index < options.length; index += 2) {
      const option = String(options[index]).toLowerCase()
      if(option === 'count') {
        const value = Number(options[index + 1])
        parsed.count = Number.isFinite(value) ? Math.max(1, Math.floor(value) || 10) : 10
      }
      if(option === 'match') parsed.match = String(options[index + 1])
    }
    return parsed
  }
}

export function createScriptDbStore(options) { return new ScriptDbStore(options) }
