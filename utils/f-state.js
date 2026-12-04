import path from 'node:path'
import os from 'node:os'
import yaml from 'yaml'
import moment from 'moment'
import _ from 'lodash'
import grpc from '@grpc/grpc-js'
import exeDefinition from '../proto/exe.js'
import db from './db.js'
import {openServiceClientInterceptor} from './open-service-auth.js'
import {serviceEndpoints, onEndpointChange} from './service-endpoints.js'

const reconnectDelay = 100
const reconnectOptions = {
  'grpc.initial_reconnect_backoff_ms': reconnectDelay,
  'grpc.max_reconnect_backoff_ms': 500,
  'grpc.max_send_message_length': 32 * 1024 * 1024,
  // Configuration effects have a bounded 8 MiB request / response budget plus protocol framing.
  'grpc.max_receive_message_length': 16 * 1024 * 1024,
  interceptors: [openServiceClientInterceptor],
}
export let exe = globalThis.exe = new exeDefinition.Exe(`127.0.0.1:${serviceEndpoints.CSHARP}`, grpc.credentials.createInsecure(), reconnectOptions)
onEndpointChange(name => {
  if(name !== 'CSHARP') return
  exe.close()
  exe = globalThis.exe = new exeDefinition.Exe(`127.0.0.1:${serviceEndpoints.CSHARP}`, grpc.credentials.createInsecure(), reconnectOptions)
})

/**
 * Register the current JavaScript process with the local service
 * @param {number|string} timestamp - Process start timestamp
 * @returns {Promise<void>} Resolves after successful registration
 */
export function registerJsPid(timestamp) {
  return new Promise(resolve => {
    const register = () => {
      exe.waitForReady(Date.now() + reconnectDelay, error => {
        if(error) {
          setTimeout(register, reconnectDelay)
          return
        }
        exe.setJsPid({data: `${timestamp}:${process.pid}`}, (requestError, response) => {
          if(requestError) {
            setTimeout(register, reconnectDelay)
            return
          }
          if(!response?.ok && response?.data !== '已被更新的 Node 服务接管') {
            setTimeout(register, reconnectDelay)
            return
          }
          resolve(response || {ok: false})
        })
      })
    }
    register()
  })
  
}

moment.locale('zh-CN')

// const uuid_ = require('node-uuid')
export const {response} = (await import('express')).default

if(os.platform() === 'win32') {
  path.posix.basename = path.win32.basename
} else {
  path.posix.basename = path.posix.basename
}

// VS Code discovery is centralized in f-file.js; explicit application settings stay authoritative.


if(!yaml._stringify) {
  yaml._stringify = yaml.stringify
}
export const _stringify = yaml._stringify

yaml.stringify = (value, opts = {}) => {
  const userReplacer = opts.replacer
  const replacer = (key, v) => {
    if(typeof v === 'string' && /\s$/.test(v)) {
      return new yaml.Scalar(v, {type: 'QUOTE_DOUBLE'})
    }
    return userReplacer ? userReplacer(key, v) : v
  }
  try {
    return _stringify(value, {...opts, replacer})
  } catch (e) {
    return _stringify(toYamlSafeValue(value), {...opts, replacer})
  }
}

/**
 * Recursively convert values so circular references do not block YAML serialization
 * @param {*} value - Value to convert
 * @param {WeakSet<object>} [seen=new WeakSet()] - Set of objects already visited
 * @returns {*} Value safe to serialize
 */
export function toYamlSafeValue(value, seen = new WeakSet()) {
  if(typeof value === 'function') return 'function'
  if(typeof value === 'symbol') return value.toString()
  if(typeof value === 'bigint') return `${value}n`
  if(value === undefined) return 'undefined'
  if(value === null || typeof value !== 'object') return value
  if(value instanceof Date) return value.toISOString()
  if(Buffer.isBuffer(value)) return `[Buffer ${value.length} bytes]`
  if(typeof value.send === 'function' && typeof value.readyState === 'number') {
    return `[WebSocket readyState=${value.readyState}]`
  }
  if(seen.has(value)) return '[Circular]'
  seen.add(value)
  
  if(Array.isArray(value)) {
    return value.map(item => toYamlSafeValue(item, seen))
  }
  if(value instanceof Map) {
    return Object.fromEntries([...value.entries()].map(([key, item]) => [
      String(toYamlSafeValue(key, seen)),
      toYamlSafeValue(item, seen),
    ]))
  }
  if(value instanceof Set) {
    return [...value].map(item => toYamlSafeValue(item, seen))
  }
  
  const result = {}
  for(const key of Object.keys(value)) {
    try {
      result[key] = toYamlSafeValue(value[key], seen)
    } catch (e) {
      result[key] = `[Unserializable: ${e.message}]`
    }
  }
  return result
}

export const yml = yaml

yml.__parse = yml.parse

yml.parse = (ymlStr) => yml.__parse(ymlStr, {schema: 'yaml-1.1'})

export const pyCallbacks = {}

// [processName] callbacks
export let processShowEvents = {}

export const phone = {
  _isCharging: false,
  _battery: 100,
  get battery() {
    return this._battery
  },
  set battery(v) {
    if(this._battery === v) return
    this._isCharging = _.endsWith(v.toString(), '.314')
    let isIncrement = v > this._battery
    this._battery = isIncrement ? 100 : v
    this.setStateInfo()
  },
  setStateInfo() {
    let info = ''
    if(this._battery < 35 && !this._isCharging) {
      info += '\ue604' + this._battery // 📱
    }
    
    exe.setStateInfo({data: info}, response => {
    })
  },
}

export let reactiveMap = new WeakMap()
const reactiveTargets = new WeakMap()

/**
 * Check whether a value is a plain object or an array
 * @param {*} value - Value to check
 * @returns {boolean} Whether the value can be processed recursively
 */
export function isPlainObject(value) {
  if(value === null || typeof value !== 'object') {
    return false
  }
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null || Array.isArray(value)
}

/**
 * Create a deeply reactive object
 * @param {Object} obj Original object to make reactive
 * @param {function} callback Access and change callback: (path, target, old, value, operation)
 * @param {Array<string>} currentPath Path segments for the current property (internal use)
 * @returns {Proxy} Reactive proxy
 * @param {object} [baseTarget] - Root object passed to the callback
 * @param {WeakMap} [cache] - Proxy cache for the current reactive root
 */
export function createReactive(obj, callback, currentPath = [], baseTarget, cache = new WeakMap()) {
  obj = reactiveTargets.get(obj) || obj
  if(!isPlainObject(obj) && !Array.isArray(obj)) {
    return obj
  }
  
  const pathKey = JSON.stringify(currentPath)
  let proxies = cache.get(obj)
  if(proxies?.has(pathKey)) return proxies.get(pathKey)
  const handler = {
    get(target, key, receiver) {
      if(key === '__isReactive__') {
        return true
      }
      
      baseTarget = baseTarget || target
      
      let v = Reflect.get(target, key, receiver)
      callback?.([...currentPath, String(key)], baseTarget, v, v, 'get')
      const res = Reflect.get(target, key, receiver)
      if(isPlainObject(res) || Array.isArray(res)) {
        const newPath = [...currentPath, String(key)]
        return createReactive(res, callback, newPath, baseTarget, cache)
      }
      return res
    },
    
    set(target, key, value, receiver) {
      baseTarget = baseTarget || target
      const oldValue = Reflect.get(target, key, receiver)
      if(Object.hasOwn(target, key) && Object.is(reactiveTargets.get(oldValue) || oldValue, reactiveTargets.get(value) || value)) {
        return Reflect.set(target, key, oldValue, receiver)
      }
      const success = Reflect.set(target, key, value, receiver)
      if(success) callback?.([...currentPath, String(key)], baseTarget, oldValue, value, 'set')
      return success
    },
    
    deleteProperty(target, key) {
      baseTarget = baseTarget || target
      const existed = Object.hasOwn(target, key)
      const oldValue = Reflect.get(target, key)
      const success = Reflect.deleteProperty(target, key)
      if(success && existed) {
        callback?.([...currentPath, String(key)], baseTarget, oldValue, undefined, 'delete')
      }
      return success
    },
    
    has(target, key) {
      return Reflect.has(target, key)
    },
    
    ownKeys(target) {
      return Reflect.ownKeys(target)
    }
  }
  
  const proxy = new Proxy(obj, handler)
  if(!proxies) {
    proxies = new Map()
    cache.set(obj, proxies)
  }
  proxies.set(pathKey, proxy)
  reactiveTargets.set(proxy, obj)
  reactiveMap.set(obj, proxy)
  reactiveMap.set(proxy, proxy)
  
  return proxy
}

export const types = 'i8 i16 i32 i64 f32 f64 int8 int16 int32 int64 float32 float64 int long float double u8 u16 u32 u64 uint8 uint16 uint32 uint64 byte bool char string str object obj datetime time date'

db.get('__types__')
  .then(value => value === types ? null : db.set('__types__', types))
  .catch(error => {
    f.error(error, false)
  })


/**
 * Recursively proxy an object. Reading a missing property creates an empty object to prevent
 * undefined errors when accessing nested properties
 * @param {object} target - Object to proxy
 * @returns {Proxy} Proxy that supports safe chained property reads
 */
export function createDeepProxy(target) {
  const proxyCache = new WeakMap()
  
  function wrap(obj) {
    if(obj === null || typeof obj !== 'object') return obj
    if(proxyCache.has(obj)) return proxyCache.get(obj)
    
    const proxy = new Proxy(obj, {
      get(current, key, receiver) {
        if(!Reflect.has(current, key)) {
          Reflect.set(current, key, {}, receiver)
        }
        return wrap(Reflect.get(current, key, receiver))
      },
    })
    proxyCache.set(obj, proxy)
    return proxy
  }
  
  return wrap(target)
}
