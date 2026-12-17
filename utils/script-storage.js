/** Script-facing storage. Host-internal legacy storage remains a separate import. */
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync} from 'node:fs'
import path from 'node:path'
import {dictionaryOwner} from './dictionary-fields.js'
import {createScriptDbStore} from './script-db-store.js'
import {createPeriodDataStore} from './script-period-data.js'
import {captureScriptContext, resolveScriptIdentity, scriptStorageScope} from './script-identity.js'

const methods = Object.freeze(['get', 'set', 'setex', 'incr', 'del', 'remove', 'exists', 'type', 'expire', 'persist', 'ttl',
  'rename', 'keys', 'keysWithPrefix', 'prefix', 'scan', 'clear', 'hget', 'hset', 'hdel', 'hexists', 'hlen', 'hgetall', 'hscan',
  'lpush', 'rpush', 'rpop', 'llen', 'lindex', 'lrange', 'lset', 'lrem', 'sadd', 'srem', 'smembers', 'sismember', 'scard', 'sscan',
  'zadd', 'zrem', 'zscore', 'zcard', 'zrange', 'zrevrange', 'zscan', 'atomicUpdate'])
const runtimeStores = new Map()

/** Drain all runtime-owned period objects after exit subscribers finish mutating them. */
export async function flushRuntimeScriptStorage() {
  const results = await Promise.allSettled([...runtimeStores.values()].map(storage => storage.periods.flushAll()))
  const errors = results.filter(result => result.status === 'rejected').map(result => result.reason)
  if(errors.length) throw new AggregateError(errors, 'Automatic data could not be saved before exit.')
}

/** An injected database makes synthetic verification independent of runtime startup. */
export function createScriptStorage({database, createDatabase, bucketForPeriod, oldestDailyBucket, expiresAtForDailyBucket,
  onError, now, delay} = {}) {
  if(!database && typeof createDatabase !== 'function') throw new TypeError('A database or lazy database provider is required.')
  const stores = new Map()
  let activeDatabase = database
  let lastPrunedDailyCutoff

  /** Open the project database lazily and apply daily retention once per local date. */
  function databaseForAccess() {
    activeDatabase ||= createDatabase()
    const cutoff = oldestDailyBucket?.()
    if(cutoff !== lastPrunedDailyCutoff) {
      managementStore().pruneDailyRecords(cutoff)
      lastPrunedDailyCutoff = cutoff
    }
    return activeDatabase
  }

  /** Initialize the shared schema without assigning a functional script identity. */
  function managementStore() {
    if(!stores.has('')) stores.set('', createScriptDbStore({database: activeDatabase, scriptId: '', now}))
    return stores.get('')
  }

  const storeForIdentity = identity => {
    const scope = scriptStorageScope(identity)
    const database = databaseForAccess()
    if(!stores.has(scope)) {
      stores.set(scope, createScriptDbStore({database, scriptId: scope, now}))
    }
    return stores.get(scope)
  }
  const db = Object.freeze(Object.fromEntries(methods.map(method => [method, (...args) => {
    const context = captureScriptContext()
    return resolveScriptIdentity(context).then(identity => storeForIdentity(identity)[method](...args))
  }])))
  const periods = createPeriodDataStore({storeForIdentity, bucketForPeriod, expiresAtForDailyBucket, onError, delay})
  return Object.freeze({db, periods, storeForIdentity,
    /** Initialize the shared schema without assigning a functional script identity. */
    managementDatabase() {
      const database = databaseForAccess()
      managementStore()
      return database
    },
    dispose() { periods.dispose(); if(!database) activeDatabase?.close() },
  })
}

/** Installs automatic accessors using local calendar dates and a Monday week start. */
export function installRuntimeScriptStorage(f, {databasePath} = {}) {
  if(typeof databasePath !== 'string' || !databasePath) throw new TypeError('The existing project database path is required.')
  let storage = runtimeStores.get(databasePath)
  if(!storage) storage = createScriptStorage({
    createDatabase: () => {
      mkdirSync(path.dirname(databasePath), {recursive: true})
      const database = new DatabaseSync(databasePath)
      database.exec('PRAGMA busy_timeout=5000;')
      return database
    },
    bucketForPeriod: period => period === 'today'
      ? f.moment().locale('en').format('YYYY-MM-DD') : f.moment().startOf('isoWeek').format('YYYY-MM-DD'),
    oldestDailyBucket: () => f.moment().locale('en').subtract(1, 'day').format('YYYY-MM-DD'),
    expiresAtForDailyBucket: bucket => f.moment(bucket, 'YYYY-MM-DD', 'en', true).add(2, 'days').startOf('day').valueOf(),
    onError: error => f.error(error, false),
  })
  runtimeStores.set(databasePath, storage)
  Object.defineProperties(f, {
    db: {value: storage.db, enumerable: true, configurable: true},
    dataToday: {get: () => storage.periods.get('today'), enumerable: true, configurable: true},
    dataWeek: {get: () => storage.periods.get('week'), enumerable: true, configurable: true},
  })
  Object.assign(f, {
    flushData: object => storage.periods.flush(object),
    retryDataSave: object => storage.periods.retry(object),
    dataSaveState: object => storage.periods.state(object),
    atomicDataUpdate: (object, updater) => storage.periods.update(object, updater),
  })
  return storage
}

/** Return the initialized project database for the internal database manager. */
export function runtimeScriptDatabase(databasePath) {
  const storage = runtimeStores.get(databasePath)
  if(!storage) throw new Error('Script storage has not been initialized.')
  // Initialize the existing schema without resolving or assigning a functional ID.
  return storage.managementDatabase()
}

/** Bind internal dictionary batch operations to the same resolved identity as f.db. */
export async function currentDictionaryStore(databasePath) {
  const identity = await resolveScriptIdentity()
  if(scriptStorageScope(identity) !== dictionaryOwner) throw new Error('Dictionary owner required')
  const storage = runtimeStores.get(databasePath)
  if(!storage) throw new Error('Script storage has not been initialized.')
  return storage.storeForIdentity(identity)
}
