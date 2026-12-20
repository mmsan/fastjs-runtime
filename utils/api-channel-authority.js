import {timingSafeEqual} from 'node:crypto'
import {isIP} from 'node:net'
import {performance} from 'node:perf_hooks'

const denial = (code, status) => Object.assign(new Error(code), {code, status, expose: false})
const codes = Object.freeze({forbidden: ['API_FORBIDDEN', 403], unavailable: ['API_TLS_UNAVAILABLE', 503], unauthorized: ['API_UNAUTHORIZED', 401], limited: ['API_RATE_LIMITED', 429], expired: ['API_REQUEST_EXPIRED', 408]})
const fail = key => {throw denial(...codes[key])}
const syncResult = value => {if(value && typeof value.then === 'function') fail('forbidden');return value}

/** Only the socket's actual loopback address grants the local channel. */
function transportIP(value) {
  if(typeof value !== 'string' || value !== value.trim()) return null
  if(value.includes('%')) {
    if(!/^[^%]+%[A-Za-z0-9_.-]+$/.test(value)) return null
    const address = value.slice(0, value.indexOf('%'))
    return isIP(address) === 6 ? address : null
  }
  return isIP(value) ? value : null
}

function loopback(value) {
  value = transportIP(value)
  if(!value) return false
  if(isIP(value) === 4) return value.startsWith('127.')
  if(isIP(value) !== 6) return false
  const ip = new URL('http://[' + value + ']').hostname.slice(1, -1)
  return ip === '::1' || /^::ffff:7f[0-9a-f]{2}:[0-9a-f]{1,4}$/.test(ip)
}

/** Read one native auth or Authorization header. Shared-code requests retain their narrower header limits. */
export function readApiAuthorizationToken(request, sharedCode = false) {
  const headers = request.rawHeaders
  if(!Array.isArray(headers) || headers.length % 2 || sharedCode && headers.length > 128) return null
  let bytes = 0, value
  for(let index = 0; index < headers.length; index += 2) {
    const name = headers[index], contents = headers[index + 1]
    if(typeof name !== 'string' || typeof contents !== 'string') return null
    if(sharedCode) {
      bytes += Buffer.byteLength(name) + Buffer.byteLength(contents)
      if(bytes > 8192) return null
    }
    const lower = name.toLowerCase()
    if(lower === 'auth' || lower === 'authorization') {
      if(value !== undefined) return null
      value = contents
    }
  }
  return value?.length === 43 && !/[^A-Za-z0-9_-]/.test(value) ? value : null
}

/**
 * Pure infrastructure authority. Keep this factory's mutable authority object
 * private to the runtime; expose only assertTransport to a private adapter.
 * This never loads credentials, enables TLS listeners or modifies user settings.
 */
export function createApiChannelAuthority({isTlsSocket, requestBoundary, httpAllowed,
  now = () => performance.now(), maxActiveRequests = 8, requestLifetimeMs = 30000,
  failedAttemptsPerWindow = 20, attemptWindowMs = 60000, maxAttemptPeers = 256} = {}) {
  for(const callback of [isTlsSocket, requestBoundary, httpAllowed, now]) if(typeof callback !== 'function') throw new TypeError('Required synchronous authority callback')
  for(const value of [maxActiveRequests, requestLifetimeMs, failedAttemptsPerWindow, attemptWindowMs, maxAttemptPeers]) if(!Number.isSafeInteger(value) || value < 1) throw new TypeError('Invalid authority resource bound')
  const capabilities = new WeakMap(), active = new Set(), attempts = new Map()
  let configuration = null, epoch = 0, closed = false

  const release = record => {
    if(!record.live) return false
    record.live = false
    clearTimeout(record.timer)
    active.delete(record)
    capabilities.delete(record.transport)
    return true
  }
  const revoke = (record, reason = 'forbidden') => {
    if(!release(record)) return
    record.controller.abort(denial(...codes[reason]))
    try {record.onRevoke?.()} catch {}
  }
  const removeTLS = () => {
    epoch++
    configuration?.expected?.fill(0)
    configuration = null
    for(const record of [...active]) if(record.channel === 'https') revoke(record)
  }
  const assertOwner = config => {
    try {if(syncResult(config.assertOwner()) === false) throw Error()} catch {
      if(configuration === config) removeTLS()
      fail('unavailable')
    }
  }
  const assertBoundary = request => {
    try {if(syncResult(requestBoundary(request)) !== true) fail('forbidden')} catch {fail('forbidden')}
  }
  const secureSocket = socket => {
    let secure
    try {secure = syncResult(isTlsSocket(socket)) === true} catch {fail('unavailable')}
    // encrypted is never sufficient proof, but unknown encrypted sockets must
    // not fall back into the plaintext/IP channel when provenance is missing.
    if(socket?.encrypted === true && !secure) fail('unavailable')
    return secure
  }
  const assertHTTP = request => {
    try {if(syncResult(httpAllowed(request)) !== true) fail('forbidden')} catch {fail('forbidden')}
  }
  const registerFailure = peer => {
    const time = now()
    for(const [key, state] of attempts) if(time - state.start >= attemptWindowMs) attempts.delete(key)
    let state = attempts.get(peer)
    if(!state) {
      if(attempts.size >= maxAttemptPeers) fail('limited')
      state = {start: time, count: 0};attempts.set(peer, state)
    }
    if(++state.count > failedAttemptsPerWindow) fail('limited')
    fail('unauthorized')
  }

  function authorize(request, {assertActive, onRevoke, deviceGrant} = {}) {
    if(closed) fail('unavailable')
    if(typeof assertActive !== 'function' || onRevoke !== undefined && typeof onRevoke !== 'function') throw new TypeError('Request lifetime callbacks required')
    const socket = request?.socket
    if(!socket || socket.destroyed || request.aborted || !transportIP(socket.remoteAddress)) fail('forbidden')
    assertBoundary(request)
    const secure = secureSocket(socket)
    const local = loopback(socket.remoteAddress)
    const channel = local ? 'local' : secure ? 'https' : 'http'
    let config = null
    if(channel === 'https') {
      config = configuration
      if(!config) fail('unavailable')
      assertOwner(config)
      if(config.deviceScoped) {
        try {if(!deviceGrant || syncResult(deviceGrant.check()) !== true) fail('unauthorized')} catch {registerFailure(socket.remoteAddress)}
      } else {
        const token = readApiAuthorizationToken(request, true)
        const supplied = token === null ? null : Buffer.from(token, 'base64url')
        const matches = supplied?.length === 32 && supplied.toString('base64url') === token && timingSafeEqual(supplied, config.expected)
        supplied?.fill(0)
        if(!matches) registerFailure(socket.remoteAddress)
      }
    } else if(channel === 'http') assertHTTP(request)
    if(active.size >= maxActiveRequests) fail('limited')
    const controller = new AbortController()
    const transport = Object.freeze({channel, secure, remoteAddress: socket.remoteAddress, localAddress: socket.localAddress, localPort: socket.localPort,
      host: typeof request.headers?.host === 'string' ? request.headers.host : '',
      origin: typeof request.headers?.origin === 'string' ? request.headers.origin : '',
      fetchSite: typeof request.headers?.['sec-fetch-site'] === 'string' ? request.headers['sec-fetch-site'] : '',
      isJson: /^application\/json(?:\s*;.*)?$/i.test(request.headers?.['content-type'] || '')})
    const record = {request, socket, channel, secure, config, epoch, assertActive, onRevoke, controller,
      transport, live: true, expires: now() + requestLifetimeMs, timer: null}
    const check = () => {
      try {
      if(!record.live || closed || !active.has(record)) fail('forbidden')
      if(now() >= record.expires) {revoke(record, 'expired');fail('expired')}
      if(request.socket !== socket || socket.destroyed || request.aborted || socket.remoteAddress !== transport.remoteAddress || socket.localAddress !== transport.localAddress || socket.localPort !== transport.localPort) {revoke(record);fail('forbidden')}
      assertBoundary(request)
      if(secureSocket(socket) !== secure) {revoke(record);fail('forbidden')}
      try {if(syncResult(assertActive()) === false) fail('forbidden')} catch {revoke(record);fail('forbidden')}
      if(channel === 'local') {if(!loopback(socket.remoteAddress)) {revoke(record);fail('forbidden')}}
      else if(channel === 'http') assertHTTP(request)
      else {
        if(configuration !== config || epoch !== record.epoch) {revoke(record);fail('forbidden')}
        assertOwner(config)
        if(config.deviceScoped) {
          try {if(syncResult(deviceGrant.check()) !== true) fail('forbidden')} catch {fail('forbidden')}
        }
      }
      return true
      } catch(error) {revoke(record);throw error}
    }
    record.check = check
    const view = Object.freeze({channel, secure, check, signal: controller.signal})
    record.view = view
    capabilities.set(transport, record);active.add(record)
    record.timer = setTimeout(() => revoke(record, 'expired'), requestLifetimeMs)
    record.timer.unref?.()
    try {check()} catch(error) {revoke(record);throw error}
    return Object.freeze({transport, check, signal: controller.signal, cancel: () => revoke(record), dispose: () => {release(record)}})
  }

  return Object.freeze({authorize,
    assertTransport(transport) {
      const record = transport && capabilities.get(transport)
      if(!record) fail('forbidden')
      record.check()
      return record.view
    },
    configureDeviceTLS({assertOwner: owner} = {}) {
      if(closed) fail('unavailable')
      removeTLS()
      if(typeof owner !== 'function') throw new TypeError('Managed device authorization owner required')
      const config = {deviceScoped: true, assertOwner: owner}
      assertOwner(config)
      configuration = config
      return Object.freeze({dispose() {if(configuration === config) removeTLS()}})
    },
    configureTLS({authorizationCode, assertOwner: owner} = {}) {
      if(closed) fail('unavailable')
      // A failed replacement must never retain a stale working credential.
      removeTLS()
      if(typeof owner !== 'function' || typeof authorizationCode !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(authorizationCode)) throw new TypeError('Dedicated generated API authorization code required')
      const expected = Buffer.from(authorizationCode, 'base64url')
      if(expected.length !== 32 || expected.toString('base64url') !== authorizationCode) {expected.fill(0);throw new TypeError('Dedicated generated API authorization code required')}
      const config = {expected, assertOwner: owner}
      try {assertOwner(config)} catch(error) {expected.fill(0);throw error}
      configuration = config
      return Object.freeze({dispose() {if(configuration === config) removeTLS()}})
    },
    disableTLS: removeTLS,
    isTLSConfigured() {
      if(closed || !configuration) return false
      const config = configuration
      try {assertOwner(config);return configuration === config} catch {return false}
    },
    close() {
      if(closed) return
      closed = true;removeTLS()
      for(const record of [...active]) revoke(record)
      attempts.clear()
    },
  })
}
