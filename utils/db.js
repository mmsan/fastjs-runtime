import {temporaryExpiry} from './temporary-expiry.js'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync} from 'node:fs'
import path from 'node:path'
import {databasePath} from './runtime-paths.js'

const tables = ['store_strings', 'store_hashes', 'store_lists', 'store_sets', 'store_sorted_sets']

mkdirSync(path.dirname(databasePath), {recursive: true})
const database = new DatabaseSync(databasePath)
database.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;' +
  'CREATE TABLE IF NOT EXISTS store_keys(name TEXT PRIMARY KEY,type TEXT NOT NULL,expires_at INTEGER);' +
  'CREATE TABLE IF NOT EXISTS store_strings(name TEXT PRIMARY KEY,value BLOB);' +
  'CREATE TABLE IF NOT EXISTS store_hashes(name TEXT NOT NULL,field TEXT NOT NULL,value TEXT,PRIMARY KEY(name,field));' +
  'CREATE TABLE IF NOT EXISTS store_lists(name TEXT NOT NULL,position INTEGER NOT NULL,value TEXT,PRIMARY KEY(name,position));' +
  'CREATE TABLE IF NOT EXISTS store_sets(name TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(name,value));' +
  'CREATE TABLE IF NOT EXISTS store_sorted_sets(name TEXT NOT NULL,value TEXT NOT NULL,score REAL NOT NULL,PRIMARY KEY(name,value));')

for(const [table, type] of [['store_strings', 'string'], ['store_hashes', 'hash'], ['store_lists', 'list'], ['store_sets', 'set'], ['store_sorted_sets', 'zset']]) {
  database.prepare(`DELETE FROM ${table} WHERE NOT EXISTS (SELECT 1 FROM store_keys WHERE name=${table}.name AND type=?)`).run(type)
}

function toText(value) {
  if(Buffer.isBuffer(value)) return value.toString()
  return value === null || value === undefined ? String(value) : String(value)
}

function globToRegExp(pattern = '*') {
  return new RegExp('^' + String(pattern)
    .replace(/[|\\{}()[\]^$+?.]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/%/g, '%')
    .replace(/_/g, '_') + '$')
}

/**
 * Provides Redis-style operations on this application's SQLite database
 */
class DbStore {
  /**
   * Remove expired data for the specified key
   * @param {string} name - Key name
   */
  cleanup(name) {
    const expiresAt = database.prepare('SELECT expires_at FROM store_keys WHERE name=?').get(name)?.expires_at
    if(expiresAt !== null && expiresAt !== undefined && Number(expiresAt) <= Date.now()) {
      this.removeData(name)
      database.prepare('DELETE FROM store_keys WHERE name=?').run(name)
    }
  }

  /**
   * Delete the specified key's data from all storage tables
   * @param {string} name - Key name
   */
  removeData(name) {
    for(const table of tables) database.prepare(`DELETE FROM ${table} WHERE name=?`).run(name)
  }

  /**
   * Clean up expiration and get the key's storage type
   * @param {string} name - Key name
   * @returns {string|undefined} The key's storage type, or undefined if the key is absent or expired
   */
  keyType(name) {
    this.cleanup(name)
    return database.prepare('SELECT type FROM store_keys WHERE name=?').get(name)?.type
  }

  /**
   * Throw a key-type mismatch error
   * @param {string} name - Key name
   * @returns {never} Never returns; always throws a type-mismatch error
   */
  wrongType(name) {
    throw new Error(`WRONGTYPE Operation against a key holding the wrong kind of value: ${name}`)
  }

  /**
   * Validate the key's existing type
   * @param {string} name - Key name
   * @param {string} type - Storage type
   * @returns {string|undefined} The existing type, or undefined if the key does not exist
   */
  assertType(name, type) {
    const previous = this.keyType(name)
    if(previous && previous !== type) this.wrongType(name)
    return previous
  }

  /**
   * Ensure that the key uses the specified storage type
   * @param {string} name - Key name
   * @param {string} type - Storage type
   * @param {*} [overwrite=false] - Whether to replace data when the existing key has a different type
   */
  ensureType(name, type, overwrite = false) {
    const previous = this.keyType(name)
    if(previous && previous !== type) {
      if(!overwrite) this.wrongType(name)
      this.removeData(name)
    }
    database.prepare('INSERT INTO store_keys(name,type,expires_at) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET type=excluded.type,expires_at=COALESCE(store_keys.expires_at,excluded.expires_at)')
      .run(name, type, temporaryExpiry(name))
  }

  /**
   * Remove key metadata when the specified table has no data for the key
   * @param {string} name - Key name
   * @param {string} table - Table name
   */
  removeKeyIfEmpty(name, table) {
    if(!database.prepare(`SELECT 1 FROM ${table} WHERE name=? LIMIT 1`).get(name)) {
      database.prepare('DELETE FROM store_keys WHERE name=?').run(name)
    }
  }

  /**
   * Set the key's expiration time
   * @param {string} name - Key name
   * @param {number} seconds - Expiration time in seconds
   */
  setExpiration(name, seconds) {
    if(!seconds) return
    database.prepare('UPDATE store_keys SET expires_at=? WHERE name=?').run(Date.now() + Number(seconds) * 1000, name)
  }

  /**
   * Read a string value
   * @param {string} name - Key name
   * @returns {Promise<string|null>} The stored string, or null if the key does not exist
   */
  async get(name) {
    this.assertType(name, 'string')
    const value = database.prepare('SELECT value FROM store_strings WHERE name=?').get(name)?.value
    if(value === undefined) return null
    return Buffer.isBuffer(value) ? value.toString() : String(value)
  }

  /**
   * Write a string value
   * @param {string} name - Key name
   * @param {*} value - Value
   * @param {number} expireSeconds - Expiration time in seconds
   * @returns {Promise<string>} The 'OK' status
   */
  async set(name, value, expireSeconds) {
    database.exec('BEGIN IMMEDIATE')
    try {
      this.ensureType(name, 'string', true)
      database.prepare('DELETE FROM store_strings WHERE name=?').run(name)
      database.prepare('INSERT INTO store_strings(name,value) VALUES(?,?)').run(name, value === undefined || value === null ? String(value) : value)
      this.setExpiration(name, expireSeconds)
      database.exec('COMMIT')
      return 'OK'
    } catch(error) {
      try { database.exec('ROLLBACK') } catch {}
      throw error
    }
  }

  /**
   * Write a string value with an expiration time
   * @param {string} name - Key name
   * @param {number} seconds - Expiration time in seconds
   * @param {*} value - Value
   * @returns {Promise<string>} The 'OK' status
   */
  async setex(name, seconds, value) {
    return this.set(name, value, seconds)
  }

  /**
   * Increment an integer value by one
   * @param {string} name - Key name
   * @returns {Promise<number>} The incremented integer value
   */
  async incr(name) {
    const current = await this.get(name)
    const value = current === null ? 1 : Number(current) + 1
    if(!Number.isInteger(value)) throw new Error(`${f.tLong({en: "Value is not an integer", "zh-CN": "值不是整数", "zh-TW": "值不是整數", es: "El valor no es un entero", ja: "値が整数ではありません", de: "Der Wert ist keine ganze Zahl", fr: "La valeur n’est pas un entier", ko: "값이 정수가 아닙니다"})}: ${name}`)
    await this.set(name, value)
    return value
  }

  /**
   * Delete one or more keys
   * @param {...*} names - Key names to delete
   * @returns {Promise<number>} The number of keys deleted
   */
  async del(...names) {
    let count = 0
    for(const name of names) {
      this.cleanup(name)
      if(database.prepare('SELECT 1 FROM store_keys WHERE name=?').get(name)) count++
      this.removeData(name)
      database.prepare('DELETE FROM store_keys WHERE name=?').run(name)
    }
    return count
  }

  /**
   * Delete one or more keys
   * @param {...*} names - Key names to delete
   * @returns {Promise<number>} The number of keys deleted
   */
  async remove(...names) {
    return this.del(...names)
  }

  /**
   * Check whether a key exists
   * @param {string} name - Key name
   * @returns {Promise<number>} 1 if the key exists; otherwise 0
   */
  async exists(name) {
    this.cleanup(name)
    return database.prepare('SELECT 1 FROM store_keys WHERE name=?').get(name) ? 1 : 0
  }

  /**
   * Get the key's Redis-style type
   * @param {string} name - Key name
   * @returns {Promise<string>} The Redis-style type, or 'none' if the key does not exist
   */
  async type(name) {
    this.cleanup(name)
    return database.prepare('SELECT type FROM store_keys WHERE name=?').get(name)?.type || 'none'
  }

  /**
   * Set an existing key's expiration time
   * @param {string} name - Key name
   * @param {number} seconds - Expiration time in seconds
   * @returns {Promise<number>} 1 if the key exists; otherwise 0
   */
  async expire(name, seconds) {
    if(!(await this.exists(name))) return 0
    this.setExpiration(name, seconds)
    return 1
  }

  /**
   * Remove the key's expiration time
   * @param {string} name - Key name
   * @returns {Promise<number>} 1 if an expiration was removed; otherwise 0
   */
  async persist(name) {
    if(!(await this.exists(name))) return 0
    const result = database.prepare('UPDATE store_keys SET expires_at=NULL WHERE name=? AND expires_at IS NOT NULL').run(name)
    return result.changes
  }

  /**
   * Get the key's remaining time to live in seconds
   * @param {string} name - Key name
   * @returns {Promise<number>} Remaining seconds; -1 for no expiration, or -2 if the key does not exist
   */
  async ttl(name) {
    this.cleanup(name)
    const row = database.prepare('SELECT expires_at FROM store_keys WHERE name=?').get(name)
    if(!row) return -2
    if(row.expires_at === null || row.expires_at === undefined) return -1
    return Math.max(0, Math.ceil((Number(row.expires_at) - Date.now()) / 1000))
  }

  /**
   * Rename a key and its data
   * @param {string} from - Original key name
   * @param {string} to - Destination key name
   * @returns {Promise<string>} The 'OK' status
   */
  async rename(from, to) {
    if(!(await this.exists(from))) throw new Error(`${f.tLong({en: "Key does not exist", "zh-CN": "不存在的键", "zh-TW": "不存在的鍵", es: "La clave no existe", ja: "キーが存在しません", de: "Der Schlüssel ist nicht vorhanden", fr: "La clé n’existe pas", ko: "키가 없습니다"})}: ${from}`)
    this.removeData(to)
    database.prepare('DELETE FROM store_keys WHERE name=?').run(to)
    for(const table of tables) database.prepare(`UPDATE ${table} SET name=? WHERE name=?`).run(to, from)
    database.prepare('UPDATE store_keys SET name=?,expires_at=COALESCE(expires_at,?) WHERE name=?').run(to, temporaryExpiry(to), from)
    return 'OK'
  }

  /**
   * List keys matching a wildcard pattern
   * @param {string} [pattern='*'] - Key-matching pattern
   * @returns {Promise<string[]>} Matching key names
   */
  async keys(pattern = '*') {
    const regex = globToRegExp(pattern)
    const scoped = database.prepare("SELECT 1 FROM pragma_table_info('store_keys') WHERE name='script_id'").get()
    const rows = database.prepare('SELECT name FROM store_keys ' + (scoped ? 'WHERE script_id IS NULL ' : '') + 'ORDER BY name').all()
    return rows.map(row => row.name).filter(name => {
      this.cleanup(name)
      return regex.test(name)
    })
  }

  /**
   * Read a hash field
   * @param {string} name - Key name
   * @param {string} field - Hash field name
   * @returns {Promise<string|null>} The field value, or null if the field does not exist
   */
  async hget(name, field) {
    this.assertType(name, 'hash')
    const value = database.prepare('SELECT value FROM store_hashes WHERE name=? AND field=?').get(name, field)?.value
    return value === undefined ? null : String(value)
  }

  /**
   * Write a hash field
   * @param {string} name - Key name
   * @param {string} field - Hash field name
   * @param {*} value - Value
   * @returns {Promise<number>} 1 if a new field was added; otherwise 0
   */
  async hset(name, field, value) {
    this.ensureType(name, 'hash')
    const previous = await this.hget(name, field)
    const text = toText(value)
    database.prepare('INSERT INTO store_hashes(name,field,value) VALUES(?,?,?) ON CONFLICT(name,field) DO UPDATE SET value=excluded.value')
      .run(name, field, text)
    return previous === null ? 1 : 0
  }

  /**
   * Delete hash fields
   * @param {string} name - Key name
   * @param {...*} fields - Hash fields to delete
   * @returns {Promise<number>} The number of fields deleted
   */
  async hdel(name, ...fields) {
    this.assertType(name, 'hash')
    let count = 0
    for(const field of fields) count += database.prepare('DELETE FROM store_hashes WHERE name=? AND field=?').run(name, field).changes
    this.removeKeyIfEmpty(name, 'store_hashes')
    return count
  }

  /**
   * Check whether a hash field exists
   * @param {string} name - Key name
   * @param {string} field - Hash field name
   * @returns {Promise<number>} 1 if the field exists; otherwise 0
   */
  async hexists(name, field) {
    this.assertType(name, 'hash')
    return database.prepare('SELECT 1 FROM store_hashes WHERE name=? AND field=?').get(name, field) ? 1 : 0
  }

  /**
   * Get the number of hash fields
   * @param {string} name - Key name
   * @returns {Promise<number>} The number of hash fields
   */
  async hlen(name) {
    this.assertType(name, 'hash')
    return Number(database.prepare('SELECT COUNT(*) AS count FROM store_hashes WHERE name=?').get(name).count)
  }

  /**
   * Read all hash fields
   * @param {string} name - Key name
   * @returns {Promise<object>} An object mapping field names to values
   */
  async hgetall(name) {
    this.assertType(name, 'hash')
    return Object.fromEntries(database.prepare('SELECT field,value FROM store_hashes WHERE name=? ORDER BY field').all(name)
      .map(row => [row.field, row.value === null ? null : String(row.value)]))
  }

  /**
   * Scan hash fields in pages
   * @param {string} name - Key name
   * @param {number|string} [cursor=0] - Scan cursor
   * @param {...*} options - MATCH and COUNT options
   * @returns {Promise<Array>} The next cursor and a flat array of field/value pairs
   */
  async hscan(name, cursor = 0, ...options) {
    this.assertType(name, 'hash')
    const {count, match} = this.scanOptions(options)
    const rows = database.prepare('SELECT field,value FROM store_hashes WHERE name=? ORDER BY field').all(name)
      .filter(row => !match || globToRegExp(match).test(row.field))
    const start = Number(cursor) || 0
    const page = rows.slice(start, start + count)
    const next = start + page.length >= rows.length ? '0' : String(start + page.length)
    return [next, page.flatMap(row => [row.field, row.value === null ? null : String(row.value)])]
  }

  /**
   * Read all list elements
   * @param {string} name - Key name
   * @returns {string[]} All list elements in order
   */
  list(name) {
    this.assertType(name, 'list')
    return database.prepare('SELECT value FROM store_lists WHERE name=? ORDER BY position').all(name).map(row => String(row.value))
  }

  /**
   * Replace the entire list with the supplied elements
   * @param {string} name - Key name
   * @param {*[]} values - Replacement list elements
   */
  replaceList(name, values) {
    if(!values.length) {
      this.removeData(name)
      database.prepare('DELETE FROM store_keys WHERE name=?').run(name)
      return
    }
    this.ensureType(name, 'list')
    database.prepare('DELETE FROM store_lists WHERE name=?').run(name)
    const insert = database.prepare('INSERT INTO store_lists(name,position,value) VALUES(?,?,?)')
    values.forEach((value, index) => insert.run(name, index, toText(value)))
  }

  /**
   * Insert elements at the left end of the list
   * @param {string} name - Key name
   * @param {...*} values - Elements to insert
   * @returns {Promise<number>} The resulting list length
   */
  async lpush(name, ...values) {
    const list = this.list(name)
    this.replaceList(name, [...values.map(toText).reverse(), ...list])
    return values.length + list.length
  }

  /**
   * Insert elements at the right end of the list
   * @param {string} name - Key name
   * @param {...*} values - Elements to insert
   * @returns {Promise<number>} The resulting list length
   */
  async rpush(name, ...values) {
    const list = this.list(name)
    this.replaceList(name, [...list, ...values.map(toText)])
    return list.length + values.length
  }

  /**
   * Pop the rightmost list element
   * @param {string} name - Key name
   * @returns {Promise<string|null>} The removed element, or null if the list is empty
   */
  async rpop(name) {
    const list = this.list(name)
    if(!list.length) return null
    const value = list.pop()
    this.replaceList(name, list)
    return value
  }

  /**
   * Get the list length
   * @param {string} name - Key name
   * @returns {Promise<number>} The list length
   */
  async llen(name) {
    return this.list(name).length
  }

  /**
   * Read the list element at the specified index
   * @param {string} name - Key name
   * @param {number} index - List index
   * @returns {Promise<string|null>} The element at the index, or null if the index is out of range
   */
  async lindex(name, index) {
    const list = this.list(name)
    const normalized = Number(index) < 0 ? list.length + Number(index) : Number(index)
    return list[normalized] ?? null
  }

  /**
   * Read list elements in an inclusive index range
   * @param {string} name - Key name
   * @param {number} start - Start index
   * @param {number} end - End index
   * @returns {Promise<string[]>} The elements in the inclusive index range
   */
  async lrange(name, start, end) {
    const list = this.list(name)
    const length = list.length
    const from = Math.max(0, Number(start) < 0 ? length + Number(start) : Number(start))
    const to = Number(end) < 0 ? length + Number(end) : Number(end)
    return to < from ? [] : list.slice(from, to + 1)
  }

  /**
   * Set the list element at the specified index
   * @param {string} name - Key name
   * @param {number} index - List index
   * @param {*} value - Value
   * @returns {Promise<string>} The 'OK' status
   */
  async lset(name, index, value) {
    const list = this.list(name)
    const normalized = Number(index) < 0 ? list.length + Number(index) : Number(index)
    if(normalized < 0 || normalized >= list.length) throw new Error(`${f.tLong({en: "List index is out of range", "zh-CN": "列表索引超出范围", "zh-TW": "清單索引超出範圍", es: "El índice de la lista está fuera de rango", ja: "リストのインデックスが範囲外です", de: "Der Listenindex liegt außerhalb des Bereichs", fr: "L’indice de la liste est hors limites", ko: "목록 인덱스가 범위를 벗어났습니다"})}: ${name}[${index}]`)
    list[normalized] = toText(value)
    this.replaceList(name, list)
    return 'OK'
  }

  /**
   * Remove matching list elements by direction and count
   * @param {string} name - Key name
   * @param {number} count - Number to remove; negative values start from the right, and zero removes all matches
   * @param {*} value - Value
   * @returns {Promise<number>} The number of elements removed
   */
  async lrem(name, count, value) {
    const list = this.list(name)
    const text = toText(value)
    let remaining = Math.abs(Number(count))
    if(Number(count) === 0) remaining = Number.MAX_SAFE_INTEGER
    const source = Number(count) < 0 ? [...list].reverse() : list
    const kept = []
    let removed = 0
    for(const item of source) {
      if(item === text && removed < remaining) {
        removed++
      } else {
        kept.push(item)
      }
    }
    this.replaceList(name, Number(count) < 0 ? kept.reverse() : kept)
    return removed
  }

  /**
   * Add elements to a set
   * @param {string} name - Key name
   * @param {...*} values - Elements to add
   * @returns {Promise<number>} The number of new elements added
   */
  async sadd(name, ...values) {
    this.ensureType(name, 'set')
    let count = 0
    const insert = database.prepare('INSERT OR IGNORE INTO store_sets(name,value) VALUES(?,?)')
    for(const value of values) count += insert.run(name, toText(value)).changes
    return count
  }

  /**
   * Remove elements from a set
   * @param {string} name - Key name
   * @param {...*} values - Elements to remove
   * @returns {Promise<number>} The number of elements removed
   */
  async srem(name, ...values) {
    this.assertType(name, 'set')
    let count = 0
    const remove = database.prepare('DELETE FROM store_sets WHERE name=? AND value=?')
    for(const value of values) count += remove.run(name, toText(value)).changes
    this.removeKeyIfEmpty(name, 'store_sets')
    return count
  }

  /**
   * Read all set elements
   * @param {string} name - Key name
   * @returns {Promise<string[]>} All set elements
   */
  async smembers(name) {
    this.assertType(name, 'set')
    return database.prepare('SELECT value FROM store_sets WHERE name=? ORDER BY value').all(name).map(row => row.value)
  }

  /**
   * Check whether a value belongs to the set
   * @param {string} name - Key name
   * @param {*} value - Value
   * @returns {Promise<number>} 1 if the value belongs to the set; otherwise 0
   */
  async sismember(name, value) {
    this.assertType(name, 'set')
    return database.prepare('SELECT 1 FROM store_sets WHERE name=? AND value=?').get(name, toText(value)) ? 1 : 0
  }

  /**
   * Get the number of set elements
   * @param {string} name - Key name
   * @returns {Promise<number>} The number of set elements
   */
  async scard(name) {
    this.assertType(name, 'set')
    return Number(database.prepare('SELECT COUNT(*) AS count FROM store_sets WHERE name=?').get(name).count)
  }

  /**
   * Scan set elements in pages
   * @param {string} name - Key name
   * @param {number|string} [cursor=0] - Scan cursor
   * @param {...*} options - MATCH and COUNT options
   * @returns {Promise<Array>} The next cursor and the page of elements
   */
  async sscan(name, cursor = 0, ...options) {
    this.cleanup(name)
    const {count, match} = this.scanOptions(options)
    const values = (await this.smembers(name)).filter(value => !match || globToRegExp(match).test(value))
    const start = Number(cursor) || 0
    const page = values.slice(start, start + count)
    return [start + page.length >= values.length ? '0' : String(start + page.length), page]
  }

  /**
   * Add scored members to a sorted set
   * @param {string} name - Key name
   * @param {...*} args - Alternating scores and members
   * @returns {Promise<number>} The number of new members added
   */
  async zadd(name, ...args) {
    this.ensureType(name, 'zset')
    let count = 0
    const insert = database.prepare('INSERT INTO store_sorted_sets(name,value,score) VALUES(?,?,?) ON CONFLICT(name,value) DO UPDATE SET score=excluded.score')
    for(let index = 0; index < args.length; index += 2) {
      const score = Number(args[index])
      const value = toText(args[index + 1])
      if(!Number.isFinite(score) || args[index + 1] === undefined) throw new Error(`${f.tLong({en: "zadd parameter is invalid", "zh-CN": "zadd 参数无效", "zh-TW": "zadd 參數無效", es: "El parámetro de zadd no es válido", ja: "zadd のパラメーターが無効です", de: "Der zadd-Parameter ist ungültig", fr: "Le paramètre zadd n’est pas valide", ko: "zadd 매개변수가 올바르지 않습니다"})}: ${name}`)
      const exists = database.prepare('SELECT 1 FROM store_sorted_sets WHERE name=? AND value=?').get(name, value)
      insert.run(name, value, score)
      if(!exists) count++
    }
    return count
  }

  /**
   * Remove members from a sorted set
   * @param {string} name - Key name
   * @param {...*} values - Members to remove
   * @returns {Promise<number>} The number of members removed
   */
  async zrem(name, ...values) {
    this.assertType(name, 'zset')
    let count = 0
    const remove = database.prepare('DELETE FROM store_sorted_sets WHERE name=? AND value=?')
    for(const value of values) count += remove.run(name, toText(value)).changes
    this.removeKeyIfEmpty(name, 'store_sorted_sets')
    return count
  }

  /**
   * Get a sorted-set member's score
   * @param {string} name - Key name
   * @param {*} value - Value
   * @returns {Promise<string|null>} The score as a string, or null if the member does not exist
   */
  async zscore(name, value) {
    this.assertType(name, 'zset')
    const score = database.prepare('SELECT score FROM store_sorted_sets WHERE name=? AND value=?').get(name, toText(value))?.score
    return score === undefined ? null : String(score)
  }

  /**
   * Get the number of sorted-set members
   * @param {string} name - Key name
   * @returns {Promise<number>} The number of sorted-set members
   */
  async zcard(name) {
    this.assertType(name, 'zset')
    return Number(database.prepare('SELECT COUNT(*) AS count FROM store_sorted_sets WHERE name=?').get(name).count)
  }

  /**
   * Read a sorted-set index range in ascending score order
   * @param {string} name - Key name
   * @param {number} start - Start index
   * @param {number} end - End index
   * @param {string|boolean} withScores - Pass 'WITHSCORES' to include scores
   * @returns {Promise<string[]>} Members in ascending score order, interleaved with scores when requested
   */
  async zrange(name, start, end, withScores) {
    return this.zrange_(name, start, end, false, withScores)
  }

  /**
   * Read a sorted-set index range in descending score order
   * @param {string} name - Key name
   * @param {number} start - Start index
   * @param {number} end - End index
   * @param {string|boolean} withScores - Pass 'WITHSCORES' to include scores
   * @returns {Promise<string[]>} Members in descending score order, interleaved with scores when requested
   */
  async zrevrange(name, start, end, withScores) {
    return this.zrange_(name, start, end, true, withScores)
  }

  /**
   * Read a sorted-set index range in the specified sort direction
   * @param {string} name - Key name
   * @param {number} start - Start index
   * @param {number} end - End index
   * @param {boolean} reverse - Whether to sort in descending order
   * @param {string|boolean} withScores - Pass 'WITHSCORES' to include scores
   * @returns {Promise<string[]>} Members in the requested order, interleaved with scores when requested
   */
  async zrange_(name, start, end, reverse, withScores) {
    this.assertType(name, 'zset')
    const rows = database.prepare(`SELECT value,score FROM store_sorted_sets WHERE name=? ORDER BY score ${reverse ? 'DESC' : 'ASC'},value ${reverse ? 'DESC' : 'ASC'}`).all(name)
    const from = Math.max(0, Number(start) < 0 ? rows.length + Number(start) : Number(start))
    const to = Number(end) < 0 ? rows.length + Number(end) : Number(end)
    const page = to < from ? [] : rows.slice(from, to + 1)
    return String(withScores).toLowerCase() === 'withscores'
      ? page.flatMap(row => [row.value, String(row.score)])
      : page.map(row => row.value)
  }

  /**
   * Scan sorted-set members in pages
   * @param {string} name - Key name
   * @param {number|string} [cursor=0] - Scan cursor
   * @param {...*} options - MATCH and COUNT options
   * @returns {Promise<Array>} The next cursor and a flat array of member/score pairs
   */
  async zscan(name, cursor = 0, ...options) {
    this.assertType(name, 'zset')
    const {count, match} = this.scanOptions(options)
    const rows = database.prepare('SELECT value,score FROM store_sorted_sets WHERE name=? ORDER BY score,value').all(name)
      .filter(row => !match || globToRegExp(match).test(row.value))
    const start = Number(cursor) || 0
    const page = rows.slice(start, start + count)
    return [start + page.length >= rows.length ? '0' : String(start + page.length), page.flatMap(row => [row.value, String(row.score)])]
  }

  /**
   * Parse Redis scan options
   * @param {*[]} options - MATCH and COUNT options
   * @returns {object} The parsed count and match options
   */
  scanOptions(options) {
    const parsed = {count: 10, match: undefined}
    for(let index = 0; index < options.length; index += 2) {
      const option = String(options[index]).toLowerCase()
      if(option === 'count') parsed.count = Math.max(1, Number(options[index + 1]) || 10)
      if(option === 'match') parsed.match = options[index + 1]
    }
    return parsed
  }


}

const db = new DbStore()

export {databasePath}
export default db
