import {isDictionary} from './dictionary-fields.js'
// Internal database-command access; ordinary scripts continue using scoped f.db.
import {randomUUID} from 'node:crypto'
import path from 'node:path'
import {featureForId} from './feature-runtime.js'
import {createScriptDbStore, globToRegExp} from './script-db-store.js'
import {runtimeScriptDatabase} from './script-storage.js'
import {databasePath} from './runtime-paths.js'

const edits = new Map()
const managers = new WeakMap()
const readable = ['get', 'exists', 'type', 'ttl', 'hget', 'hexists', 'hlen', 'hgetall', 'hscan',
  'llen', 'lindex', 'lrange', 'smembers', 'sismember', 'scard', 'sscan',
  'zscore', 'zcard', 'zrange', 'zrevrange', 'zscan']
const writable = ['removeListIndex', 'set', 'hset', 'zadd', 'lset', 'sadd', 'rpush', 'del', 'hdel', 'zrem', 'lrem', 'srem', 'persist', 'expire']

/** Build an internal manager using explicit namespace-qualified keys and existing-only writes. */
export function createScriptDbManager(database, lookupFeature = featureForId) {
  const stores = new Map()
  database.exec('CREATE TABLE IF NOT EXISTS script_store_aliases(alias INTEGER PRIMARY KEY AUTOINCREMENT,script_id TEXT NOT NULL UNIQUE)')
  const refreshAliases = () => {
    database.prepare('INSERT OR IGNORE INTO script_store_aliases(script_id) SELECT DISTINCT script_id FROM script_store_records WHERE script_id<>? AND script_id NOT IN (SELECT script_id FROM script_store_aliases) ORDER BY script_id').run('')
  }
  const labels = () => {
    refreshAliases()
    const rows = database.prepare('SELECT script_id,alias FROM script_store_aliases ORDER BY alias').all()
    const names = rows.map(row => {
      const feature = lookupFeature(row.script_id)
      return feature ? path.basename(feature.file).replace(/\.(?:c?js|mjs)$/i, '') : row.script_id
    })
    return new Map(rows.map((row, index) => {
      const name = names[index].replace(/\s/g, character => encodeURIComponent(character))
      return [row.script_id, names.filter(value => value === names[index]).length > 1 ? name + '~' + row.alias : name]
    }))
  }
  const qualifiedKey = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:/i
  const owners = name => {
    if(qualifiedKey.test(name)) return [name]
    const names = labels()
    const matches = database.prepare('SELECT script_id,name FROM script_store_records WHERE script_id<>? AND (expires_at IS NULL OR expires_at>?)').all('', Date.now())
      .filter(row => row.name + '_' + names.get(row.script_id) === String(name))
      .map(row => row.script_id + ':' + row.name)
    if(matches.length) return matches
    const selector = /^(.*)_([1-9]\d*)$/.exec(String(name))
    const scope = selector && database.prepare('SELECT script_id FROM script_store_aliases WHERE alias=?').get(selector[2])?.script_id
    const key = scope ? selector[1] : String(name)
    const rows = database.prepare('SELECT script_id FROM script_store_records WHERE name=? AND script_id<>? AND (expires_at IS NULL OR expires_at>?) ORDER BY script_id')
      .all(key, '', Date.now())
    if(!rows.length && !scope) {
      const compact = /^(.*?)([1-9]\d*)$/.exec(String(name))
      if(compact && !compact[1].endsWith('_')) return owners(compact[1] + '_' + compact[2])
    }
    return rows.filter(row => !scope || row.script_id === scope).map(row => row.script_id + ':' + key)
  }
  const target = qualified => {
    const matches = owners(qualified)
    if(matches.length !== 1) throw new Error(matches.length ? 'Multiple scripts own this key. Select its ID from the value display.' : 'Select an existing key.')
    qualified = matches[0]
    const separator = String(qualified).indexOf(':')
    if(separator < 0) throw new Error('Select an existing namespace-qualified key.')
    const scriptId = qualified.slice(0, separator)
    if(!scriptId) throw new Error('Database management requires a script ID.')
    if(!stores.has(scriptId)) stores.set(scriptId, createScriptDbStore({database, scriptId, existingOnly: true}))
    return [stores.get(scriptId), qualified.slice(separator + 1)]
  }
  const manager = Object.fromEntries([...readable, ...writable].map(method => [method, async (qualified, ...args) => {
    if(method === 'type' || method === 'exists') {
      const matches = owners(qualified)
      if(matches.length !== 1) return method === 'type' ? (matches.length ? 'multiple' : 'none') : Number(matches.length > 0)
    }
    const [store, name] = target(qualified)
    return store[method](name, ...args)
  }]))
  manager.keys = async (pattern = '*') => {
    const names = labels()
    const matcher = globToRegExp(pattern)
    const rows = database.prepare('SELECT script_id,name FROM script_store_records WHERE script_id<>? AND (expires_at IS NULL OR expires_at>?) ORDER BY name,script_id').all('', Date.now())
    if(qualifiedKey.test(pattern)) return rows.some(row => row.script_id + ':' + row.name === pattern) ? [pattern] : []
    return rows.filter(row => matcher.test(row.name)).map(row => {
      if(isDictionary(row.script_id, row.name)) {
        const matches = owners(row.name)
        if(matches.length === 1 && matches[0] === row.script_id + ':' + row.name) return row.name
      }
      return row.name + '_' + names.get(row.script_id)
    })
  }
  manager.owners = async name => owners(name)
  manager.alias = async qualified => labels().get(qualified.slice(0, qualified.indexOf(':')))
  manager.rename = async () => { throw new Error('Database management cannot rename or create keys.') }
  return Object.freeze(manager)
}

/** Resolve the existing runtime database lazily, without opening a second database. */
export const dbManager = Object.fromEntries([...readable, ...writable, 'keys', 'owners', 'alias', 'rename'].map(method =>
  [method, (...args) => {
    const database = runtimeScriptDatabase(databasePath)
    if(!managers.has(database)) managers.set(database, createScriptDbManager(database))
    return managers.get(database)[method](...args)
  }]))

/** Bind an editor file to its original namespace and member for this runtime session. */
export function registerDatabaseEdit(type, key, member) {
  const token = key.slice(0, key.indexOf(':')) + '_' + randomUUID()
  edits.set(token, {type, key, member})
  return token
}

/** Reject stale or unrelated editor files instead of guessing their namespace. */
export function databaseEdit(token) {
  const edit = edits.get(token)
  if(!edit) throw new Error('Database edit session expired. Reopen the value from the database command.')
  return edit
}
