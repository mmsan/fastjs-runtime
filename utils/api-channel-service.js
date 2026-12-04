import {performance} from 'node:perf_hooks'
import {X509Certificate, createPrivateKey} from 'node:crypto'
import {createApiProtocolServer} from './api-protocol-server.js'
import {createApiChannelAuthority} from './api-channel-authority.js'
import {isApiRequestBoundaryAllowed, normalizeApiIP, isApiLoopback} from './api-access.js'

const unavailable = () => Object.assign(new Error('API TLS unavailable'), {code: 'API_TLS_UNAVAILABLE', status: 503})
const uniqueHeader = (request, name) => {
  let count = 0
  for(let i = 0; i < (request.rawHeaders?.length || 0); i += 2) if(request.rawHeaders[i].toLowerCase() === name) count++
  return count === 1
}

/** Isolated service factory. No file reads, token creation, settings or implicit registration. */
export function createApiChannelService({onTLSChange = () => {}} = {}) {
  const servers = new Set(), requests = new WeakMap(), failures = new Map()
  let material = null, certificate = null, tlsAddress = null, publicCa = null, deviceStore = null, generation = 0, closed = false, pending = 0
  let authority
  const failureWindow = peer => {
    const now = performance.now()
    for(const [key, value] of failures) if(now - value.started >= 60000) failures.delete(key)
    const value = failures.get(peer)
    if(value?.count >= 20 || !value && failures.size >= 256) throw Object.assign(new Error('API busy'), {code:'API_RATE_LIMITED',status:429})
    return value
  }
  const failedDeviceCode = peer => {
    const value = failureWindow(peer) || {started: performance.now(), count: 0}
    value.count++
    failures.set(peer, value)
  }
  const bounded = async (callback, onLate) => {
    if(pending >= 8) throw Object.assign(new Error('API busy'), {code:'API_RATE_LIMITED',status:429})
    pending++
    let expired = false, deadline
    // Retain the work slot until the underlying read settles, even after timeout.
    const work = Promise.resolve().then(callback).then(value => {
      if(expired) {onLate?.(value);throw unavailable()}
      return value
    }).finally(() => {pending--})
    try {
      return await Promise.race([work, new Promise((_, reject) => {
        deadline = setTimeout(() => {expired = true;reject(unavailable())}, 5000)
        deadline.unref()
      })])
    } finally {clearTimeout(deadline)}
  }
  const disable = () => {
    generation++
    authority.disableTLS()
    material?.key.fill(0)
    material = null; certificate = null; tlsAddress = null; publicCa = null; deviceStore = null
    for(const server of servers) {try {server.setTLS(null)} catch {server.closeAllConnections()}}
    try {onTLSChange()} catch {}
  }
  const configured = () => {
    if(closed || !material) return false
    if(!authority.isTLSConfigured() || Date.now() < Date.parse(certificate.validFrom) || Date.now() >= Date.parse(certificate.validTo)) {disable();return false}
    return true
  }
  const boundary = request => {
      const socket = request.socket
      if(!uniqueHeader(request, 'host')) return false
      const headers = request.headers || {}
      if(!isApiRequestBoundaryAllowed({remoteAddress: socket.remoteAddress, localAddress: socket.localAddress,
        localPort: socket.localPort, host: headers.host, origin: headers.origin, fetchSite: headers['sec-fetch-site']})) return false
      // Certificate validity and destination identity also apply to local TLS.
      if(socket.encrypted) {
        if(!configured()) return false
        const ip = normalizeApiIP(socket.localAddress, true)
        if(!ip || tlsAddress && ip !== tlsAddress || !certificate.checkIP(ip)) return false
      }
      return true
    }
  authority = createApiChannelAuthority({
    isTlsSocket: socket => {
      if(socket?.encrypted && !configured()) return false
      return [...servers].some(server => server.isSecureRequest({socket}))
    },
    requestBoundary: boundary,
    httpAllowed: request => requests.get(request)?.httpAllowed() === true,
  })
  const timer = setInterval(() => {if(material) configured()}, 1000)
  timer.unref()
  return Object.freeze({
    createServer(handler, options) {
      if(closed) throw unavailable()
      const server = createApiProtocolServer(handler, {...options, admitTLS(socket) {
        if(!configured()) return false
        const address = normalizeApiIP(socket.localAddress, true)
        return !!address && (!tlsAddress || address === tlsAddress) && !!certificate.checkIP(address)
      }})
      servers.add(server)
      server.once('close', () => servers.delete(server))
      if(configured()) server.setTLS(material)
      return server
    },
    authorize(request, options) {
      if(closed || requests.has(request) || typeof options?.httpAllowed !== 'function') throw unavailable()
      requests.set(request, options)
      const finish = grant => {
        try {
          const cap = authority.authorize(request, {...options, deviceGrant: grant,
            onRevoke() {grant?.dispose();requests.delete(request);options.onRevoke?.()}
          })
          return Object.freeze({...cap,
            async refresh() {
              cap.check()
              if(grant) {
                try {await bounded(() => grant.refresh())} catch {cap.cancel();grant.dispose();throw Object.assign(new Error('API access denied'), {code:'API_FORBIDDEN',status:403})}
              }
              cap.check()
            },
            dispose() {cap.dispose();grant?.dispose();requests.delete(request)}
          })
        } catch(error) {grant?.dispose();requests.delete(request);throw error}
      }
      if(!isApiLoopback(request.socket?.remoteAddress) && request.socket?.encrypted && deviceStore) {
        const store = deviceStore, epoch = generation
        return (async () => {
          let grant
          try {
            if(!configured() || ![...servers].some(server=>server.isSecureRequest(request))) throw unavailable()
            if(!boundary(request)) throw Object.assign(new Error('API access denied'),{code:'API_FORBIDDEN',status:403})
            const active = options.assertActive?.()
            if(active === false || active && typeof active.then === 'function') throw unavailable()
            if(!uniqueHeader(request,'authorization') || !/^Bearer [A-Za-z0-9_-]{43}$/.test(request.headers?.authorization || '') || typeof options.api !== 'string' || !options.api) throw Object.assign(new Error('API authorization denied'),{code:'API_UNAUTHORIZED',status:401})
            const peer = normalizeApiIP(request.socket.remoteAddress, true)
            if(!peer) throw unavailable()
            failureWindow(peer)
            try {
              grant = await bounded(() => store.acquire(request.headers.authorization.slice(7), options.api), value => value?.dispose())
            } catch(error) {
              if(!['API_RATE_LIMITED','API_TLS_UNAVAILABLE'].includes(error?.code)) failedDeviceCode(peer)
              throw error
            }
            if(store !== deviceStore || epoch !== generation || !configured()) throw unavailable()
            return finish(grant)
          } catch(error) {
            grant?.dispose();requests.delete(request)
            if(['API_RATE_LIMITED','API_TLS_UNAVAILABLE','API_FORBIDDEN'].includes(error?.code)) throw error
            throw Object.assign(new Error('API authorization denied'),{code:'API_UNAUTHORIZED',status:401})
          }
        })()
      }
      return finish(null)
    },
    assertTransport: transport => authority.assertTransport(transport),
    isTLSConfigured: configured,
    isSecureRequest(request) {
      if(!configured() || ![...servers].some(server => server.isSecureRequest(request))) return false
      const ip = normalizeApiIP(request.socket?.localAddress, true)
      return !!ip && (!tlsAddress || ip === tlsAddress) && !!certificate.checkIP(ip)
    },
    pairingTransport(request) {
      const pairBoundary=()=>uniqueHeader(request,'host') && isApiRequestBoundaryAllowed({remoteAddress:request.socket.remoteAddress,localAddress:request.socket.localAddress,localPort:request.socket.localPort,host:request.headers.host})
      if(!configured() || !pairBoundary() || ![...servers].some(server=>server.isSecureRequest(request))) throw unavailable()
      const epoch=generation, address=normalizeApiIP(request.socket.localAddress,true), peer=normalizeApiIP(request.socket.remoteAddress,true)
      if(!address || !peer || address!==tlsAddress || address==='127.0.0.2' || request.headers.host!==(address.includes(':')?'['+address+']':address)+':'+request.socket.localPort)throw unavailable()
      return Object.freeze({peer,address,epoch, checkEpoch(){if(epoch!==generation || !configured())throw unavailable()}, check(){
        if(epoch!==generation || !configured() || !pairBoundary() || ![...servers].some(server=>server.isSecureRequest(request)))throw unavailable()
      }})
    },
    deviceGuide(port) {
      if(!configured() || !publicCa || !tlsAddress || !Number.isInteger(port) || port < 1 || port > 65535) return {}
      const host = tlsAddress.includes(':') ? '[' + tlsAddress + ']' : tlsAddress
      return Object.freeze({guideUrl: 'http://' + host + ':' + port + '/connect', caFingerprint: new X509Certificate(publicCa).fingerprint256})
    },
    publicState(request) {
      if(!configured() || !publicCa || !tlsAddress || normalizeApiIP(request.socket?.localAddress, true) !== tlsAddress) return {}
      const port = request.socket.localPort
      if(!Number.isInteger(port) || port < 1 || port > 65535) return {}
      const host = tlsAddress.includes(':') ? '[' + tlsAddress + ']' : tlsAddress
      return Object.freeze({caPem: publicCa, httpsOrigin: 'https://' + host + ':' + port, tlsReady: true, authorizationReady: !!deviceStore})
    },
    tlsAddresses() {
      if(!configured()) return []
      if(tlsAddress) return [tlsAddress]
      return [...new Set((certificate.subjectAltName || '').split(', ').flatMap(item => {
        if(!item.startsWith('IP Address:')) return []
        const ip = normalizeApiIP(item.slice(11))
        return ip && certificate.checkIP(ip) ? [ip] : []
      }))]
    },
    /** Infrastructure-only explicit configuration. Existing clipboard codes are NOT imported. */
    configureTLS({authorizationCode, deviceGrants, address, ca, cert, key, assertOwner} = {}) {
      disable()
      if(closed) throw unavailable()
      let next
      try {
        if(!(typeof cert === 'string' || Buffer.isBuffer(cert)) || !(typeof key === 'string' || Buffer.isBuffer(key))) throw unavailable()
        if(Buffer.byteLength(cert) > 65536 || Buffer.byteLength(key) > 65536) throw unavailable()
        const parsed = new X509Certificate(cert)
        if(parsed.ca || !Number.isFinite(Date.parse(parsed.validTo)) || Date.now() < Date.parse(parsed.validFrom) || Date.now() >= Date.parse(parsed.validTo)) throw unavailable()
        let verifiedCa = null
        if(ca !== undefined) {
          if(!(typeof ca === 'string' || Buffer.isBuffer(ca)) || Buffer.byteLength(ca)>16384) throw unavailable()
          const text = ca.toString()
          if(!/^\s*-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----\s*$/.test(text)) throw unavailable()
          const root = new X509Certificate(text)
          if(!root.ca || !root.verify(root.publicKey) || !parsed.checkIssued(root) || !parsed.verify(root.publicKey) || Date.now()<Date.parse(root.validFrom) || Date.now()>=Date.parse(root.validTo)) throw unavailable()
          verifiedCa = root.toString()
        }
        const selectedAddress = address === undefined ? null : normalizeApiIP(address)
        if(address !== undefined && (!selectedAddress || ['0.0.0.0','::'].includes(selectedAddress) || !parsed.checkIP(selectedAddress))) throw unavailable()
        const privateKey = createPrivateKey(key)
        if(!parsed.checkPrivateKey(privateKey)) throw unavailable()
        next = {cert: Buffer.from(cert), key: Buffer.from(key)}
        if(deviceGrants) {
          if(authorizationCode !== undefined || typeof deviceGrants.acquire !== 'function') throw unavailable()
          authority.configureDeviceTLS({assertOwner})
        } else authority.configureTLS({authorizationCode, assertOwner})
        for(const server of servers) server.setTLS(next)
        material = next; certificate = parsed; tlsAddress = selectedAddress; publicCa = verifiedCa; deviceStore = deviceGrants || null
        const epoch = generation
        try {onTLSChange()} catch {}
        return Object.freeze({dispose() {if(epoch === generation) disable()}})
      } catch {
        next?.key.fill(0)
        disable()
        throw unavailable()
      }
    },
    disableTLS: disable,
    close() {
      if(closed) return
      closed = true
      clearInterval(timer)
      disable();authority.close()
      for(const server of servers) {server.close();server.closeAllConnections()}
      servers.clear();failures.clear()
    },
  })
}

// The production singleton intentionally has no exported credential setter.
// Activating a managed dedicated-code provider requires a separate approved step.
const service = createApiChannelService()
export const createApiChannelServer = (handler, options) => service.createServer(handler, options)
export const authorizeApiRequest = (request, options) => service.authorize(request, options)
export const assertApiTransport = transport => service.assertTransport(transport)
export const isApiTLSConfigured = () => service.isTLSConfigured()
export const closeApiChannelService = () => service.close()

export const getApiTLSAddresses = () => service.tlsAddresses()

let hostConsumerInstalled = false
/** One-time trusted startup composition; never register this as a browser/API route. */
export function bindApiDeviceTlsConsumer(install, getProvider, onChange = () => {}) {
  if(hostConsumerInstalled || typeof install !== 'function' || typeof getProvider !== 'function') throw unavailable()
  hostConsumerInstalled = true
  const changed = () => {try {onChange()} catch {}}
  const registration = install((material, assertPipeOwner) => {
    if(typeof assertPipeOwner !== 'function' || !normalizeApiIP(material?.address)) throw unavailable()
    const provider = getProvider()
    const assertOwner = () => {
      const result = assertPipeOwner()
      if(result === false || result && typeof result.then === 'function' || getProvider() !== provider) throw unavailable()
    }
    assertOwner()
    const current = service.configureTLS({deviceGrants: provider.grants, cert: material.cert, key: material.key, address: material.address, ca: material.ca, assertOwner})
    changed()
    return () => {current.dispose();changed()}
  })
  return Object.freeze({
    refresh: (...args) => registration.refresh(...args),
    revoke() {service.disableTLS();registration.revoke?.();changed()},
    dispose() {service.disableTLS();registration.dispose();changed()},
  })
}

export const isApiSecureRequest = request => service.isSecureRequest(request)
export const getApiConnectState = request => service.publicState(request)

export const getApiDeviceGuide = port => service.deviceGuide(port)

export const getApiPairingTransport = request => service.pairingTransport(request)
