import * as util from "util";
import {createRequire} from 'node:module'
import _ from "lodash";
import path from 'node:path'
import {appendFileSync, mkdirSync} from 'node:fs'
import {logRoot} from './runtime-paths.js'

const require = createRequire(import.meta.url)
let redisModule
const driver = () => redisModule ??= require('redis')


// Observe fire-and-forget calls while preserving rejection for callers that await them.
function observed(promise) {
  promise.catch(() => {})
  return promise
}

let lastDiagnostic = -Infinity
function diagnose(error) {
  if(Date.now() - lastDiagnostic < 30_000) return
  lastDiagnostic = Date.now()
  const code = /^[A-Z0-9_]+$/.test(error?.code) ? error.code : 'REDIS_UNAVAILABLE'
  // Host displays startup stderr, so optional Redis status must stay in its own bounded-rate log.
  try {
    mkdirSync(logRoot, {recursive: true})
    appendFileSync(path.join(logRoot, 'redis-status.log'), `${new Date().toISOString()} code=${code} retry=on-demand\n`, 'utf8')
  } catch { /* Optional diagnostics must not replace the original connection failure. */ }
}

function createLazyRedisClient() {
  let client
  let connecting
  let unavailable
  let retryAfter = 0
  let cancelConnect
  const listeners = []
  let proxy
  const originalError = error => error?.origin instanceof Error ? error.origin : error
  const close = () => {
    if(connecting && cancelConnect) { cancelConnect(); return }
    const active = client
    client = undefined
    if(active) active.end(true)
  }
  const ready = () => {
    if(client?.ready) return Promise.resolve(client)
    if(connecting) return connecting
    if(Date.now() < retryAfter) return Promise.reject(unavailable)
    const pending = new Promise((resolve, reject) => {
      let active
      try {
        active = driver().createClient(6379, 'localhost', {
          enable_offline_queue: false,
          connect_timeout: 1000,
          retry_strategy: ({error}) => error || new Error('Redis disconnected'),
        })
      } catch(error) {
        unavailable = error
        retryAfter = Date.now() + 1000
        reject(error)
        diagnose(error)
        return
      }
      client = active
      const fail = (error, quiet = false) => {
        if(client !== active) return
        unavailable = originalError(error)
        retryAfter = Date.now() + 1000
        client = undefined
        clearTimeout(timer)
        active.end(true)
        reject(unavailable)
        if(!quiet) diagnose(unavailable)
      }
      cancelConnect = () => {
        const error = new Error('Redis connection cancelled')
        error.code = 'NR_CLOSED'
        fail(error, true)
      }
      const timer = setTimeout(() => {
        const error = new Error('Redis readiness timed out')
        error.code = 'ETIMEDOUT'
        fail(error)
      }, 1000)
      active.on('error', fail)
      active.once('end', () => {
        const error = new Error('Redis connection closed')
        error.code = 'NR_CLOSED'
        // Redis 3 can emit end just before its error carrying the original socket cause.
        queueMicrotask(() => fail(error))
      })
      active.once('ready', () => { clearTimeout(timer); unavailable = undefined; resolve(active) })
      for(const [event, listener] of listeners) active.on(event, listener)
    })
    connecting = observed(pending.finally(() => { connecting = undefined }))
    return connecting
  }
  proxy = new Proxy({}, {
    get(target, key) {
      if(key === 'then' || typeof key === 'symbol') return undefined
      if(key === 'ready' || key === 'connected') return client?.[key] || false
      if(key === 'on' || key === 'addListener' || key === 'once') return (event, listener) => {
        if(key === 'once') {
          const original = listener
          listener = (...args) => { proxy.removeListener(event, listener); original(...args) }
          listener.listener = original
        }
        listeners.push([event, listener])
        client?.on(event, listener)
        return proxy
      }
      if(key === 'removeListener' || key === 'off') return (event, listener) => {
        for(let index = listeners.length - 1; index >= 0; index--)
          if(listeners[index][0] === event && (listeners[index][1] === listener || listeners[index][1].listener === listener)) listeners.splice(index, 1)
        client?.removeListener(event, listener)
        return proxy
      }
      if(key === 'removeAllListeners') return event => {
        for(const [registered, listener] of [...listeners])
          if(event === undefined || event === registered) proxy.removeListener(registered, listener)
        return proxy
      }
      if(key === 'end') return close
      if(key === 'quit' && !client) return callback => {
        if(callback) { callback(null, 'OK'); return }
        return Promise.resolve('OK')
      }
      // Introspect an already-loaded driver without making the driver a startup dependency.
      if(redisModule && typeof redisModule.RedisClient?.prototype[key] !== 'function') return client?.[key]
      // Reading a method never connects. Only invoking it requests a shared initialization.
      return (...args) => {
        const callback = typeof args.at(-1) === 'function' ? args.pop() : undefined
        const result = ready().then(active => new Promise((resolve, reject) => {
          if(typeof active[key] !== 'function') { reject(new TypeError(`Unsupported Redis operation: ${key}`)); return }
          if(key === 'quit') client = undefined
          active[key](...args, (error, value) => error ? reject(originalError(error)) : resolve(value))
        }))
        if(callback) { observed(result.then(value => callback(null, value), callback)); return }
        return observed(result)
      }
    },
  })
  return proxy
}

const redisListener = createLazyRedisClient()
const redis_ = createLazyRedisClient()
// Keep literal f.t calls visible to the companion-resource scanner.
const f = {t: text => globalThis.f?.t?.(text) ?? text}

/**
 * Read a Redis string value
 * @param {string} key - Key name
 * @returns {Promise<string|null>} The string value, or null if it does not exist
 */
async function get(key) {
  if(_.isNil(key)) {
    throw new Error(f.t('key 不能为空'))
  }
  return await util.promisify(redis_.get).call(redis_, key)
}

/**
 * Read a Redis hash field
 * @param {string} hashKey - Hash key name
 * @param {string} subKey - Field name
 * @returns {Promise<string|null>} The field value, or null if it does not exist
 */
async function hget(hashKey, subKey) {
  if(_.isNil(hashKey)) {
    throw new Error(f.t('hashKey 不能为空'))
  }
  if(_.isNil(subKey)) {
    throw new Error(f.t('subKey 不能为空'))
  }
  return await util.promisify(redis_.hget).call(redis_, hashKey, subKey)
}

function normalizeNullableValue(value) {
  return value === null || value === undefined ? String(value) : value
}

/**
 * Write a Redis string value
 * @param {string} key - Key name
 * @param {*} value - Value to write
 * @param {number} [expire] - Expiration time in seconds
 * @returns {Promise<string>} Redis status
 */
async function set(key, value, expire) {
  if(_.isNil(key)) {
    throw new Error(f.t('key 不能为空'))
  }
  let result = await util.promisify(redis_.set).call(redis_, key, normalizeNullableValue(value))
  
  if(expire) {
    await util.promisify(redis_.expire).call(redis_, key, expire)
  }
  return result
}


/**
 * Delete a Redis key
 * @param {string} key - Key name
 * @returns {Promise<number>} The number of keys deleted
 */
async function del(key) {
  return await util.promisify(redis_.del).call(redis_, key)
}

/**
 * Increment a Redis key's value
 * @param {string} key - Key name
 * @returns {Promise<number>} The incremented value
 */
async function incr(key) {
  return await util.promisify(redis_.incr).call(redis_, key)
}


/**
 * Publish a message to a Redis channel
 * @param {string} key - Channel name
 * @param {*} msg - Message content
 */
function publish(key, msg) {
  return redis_.publish(key,
    msg instanceof Object || msg instanceof Array
      ? JSON.stringify(msg)
      : (msg ? msg.toString() : ''))
}


const mod = {
  /**
   * Delete a Redis key
   * @param {string} key - Key name
   * @returns {Promise<number>} The number of keys deleted
   */
  remove: del,
  del,
  redisListener,
  redis: redis_,
  publish,
  get,
  set,
  hget,
  incr,
}
const reids = new Proxy(mod, {
  get(target, key_) {
    if(key_ === 'then' || typeof key_ === 'symbol') return Reflect.get(target, key_)
    let v = target[key_]
    if(!v) {
      v = async (...args) => {
        let index = _.findIndex(args, (a, i) => a === undefined)
        if(index !== -1) {
          throw new Error(`[redis.${key_}] ${f.t('第')} ${index} ${f.t('参数为空')}`)
        }
        let indexObj = _.findIndex(args, (arg, i) => _.isObject(arg))
        if(indexObj !== -1) {
          throw new Error(`[redis.${key_}] ${f.t('第')} ${indexObj} ${f.t('参数为对象')}`)
        }
        const normalizedArgs = args.map(normalizeNullableValue)
        return await util.promisify(redis_[key_]).call(redis_, ...normalizedArgs)
      }
      mod[key_] = v
    }
    return typeof v === 'function' ? (...args) => observed(Promise.resolve().then(() => v(...args))) : v
  }
})

// endregion


export default reids;
