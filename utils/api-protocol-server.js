import net from 'node:net'
import http from 'node:http'
import https from 'node:https'

const methods = new Set(['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'CONNECT', 'OPTIONS', 'TRACE', 'PATCH'])

/**
 * Same-address HTTP/1 + TLS HTTP/1 transport. This grants no API authority.
 * The returned net.Server retains listen/address/error/close semantics.
 * Only isSecureRequest(request), never headers or request properties, proves TLS.
 */
export function createApiProtocolServer(handler, options = {}) {
  if(typeof handler !== 'function') throw new TypeError('An HTTP handler is required')
  const bounded = (name, fallback, min, max) => {
    const value = options[name] ?? fallback
    if(!Number.isInteger(value) || value < min || value > max) throw new TypeError('Invalid transport limit')
    return value
  }
  const classifyTimeout = bounded('classifyTimeout', 5000, 20, 10000)
  const headersTimeout = bounded('headersTimeout', 10000, 20, 30000)
  const requestTimeout = bounded('requestTimeout', 30000, 20, 120000)
  const connectionLifetime = bounded('connectionLifetime', 60000, 20, 300000)
  const maxHeaderSize = bounded('maxHeaderSize', 8192, 256, 65536)
  const maxConnections = bounded('maxConnections', 32, 1, 1024)
  const sockets = new Set(), tlsSockets = new Set(), pending = new Set()
  const evidence = new WeakMap()
  const headerDeadlines = new WeakMap(), activeRequests = new WeakMap()
  let tlsServer = null, epoch = 0, closed = false

  const clearHeaders = socket => {
    const current = headerDeadlines.get(socket)
    if(!current) return
    clearTimeout(current.timer)
    socket.removeListener('close', current.cleanup)
    headerDeadlines.delete(socket)
  }
  const armHeaders = socket => {
    clearHeaders(socket)
    const timer = setTimeout(() => socket.destroy(), headersTimeout)
    timer.unref()
    const cleanup = () => clearHeaders(socket)
    headerDeadlines.set(socket, {timer, cleanup})
    socket.once('close', cleanup)
  }
  const serve = (request, response) => {
    if(closed) return request.socket.destroy()
    clearHeaders(request.socket)
    const socket = request.socket
    activeRequests.set(socket, (activeRequests.get(socket) || 0) + 1)
    const timeout = setTimeout(() => request.socket.destroy(), requestTimeout)
    timeout.unref()
    let settled = false
    const finished = () => {
      if(settled) return
      settled = true
      clearTimeout(timeout)
      const remaining = Math.max(0, (activeRequests.get(socket) || 1) - 1)
      activeRequests.set(socket, remaining)
      if(!remaining && !socket.destroyed) armHeaders(socket)
    }
    response.once('finish', finished)
    response.once('close', finished)
    try {
      Promise.resolve(handler(request, response)).catch(() => {
        if(response.destroyed || response.writableEnded) return
        if(response.headersSent) return response.destroy()
        response.writeHead(503, {'Connection': 'close', 'Cache-Control': 'no-store'})
        response.end()
      })
    } catch {
      if(!response.headersSent) response.writeHead(503, {'Connection': 'close', 'Cache-Control': 'no-store'})
      response.end()
    }
  }
  const configureHTTP = (server, trackPlainHeaders = false) => {
    server.headersTimeout = headersTimeout
    server.requestTimeout = requestTimeout
    server.keepAliveTimeout = 1000
    server.timeout = requestTimeout
    server.maxRequestsPerSocket = 100
    server.on('clientError', (_error, socket) => socket.destroy())
    if(trackPlainHeaders) server.on('connection', armHeaders)
    return server
  }
  const plain = configureHTTP(http.createServer({maxHeaderSize}, serve), true)
  const server = net.createServer({pauseOnConnect: true}, socket => {
    if(closed) return socket.destroy()
    sockets.add(socket)
    const life = setTimeout(() => socket.destroy(), connectionLifetime)
    life.unref()
    socket.setTimeout(requestTimeout, () => socket.destroy())
    socket.on('error', () => socket.destroy())
    socket.once('close', () => {clearTimeout(life);sockets.delete(socket);tlsSockets.delete(socket)})
    const parts = []
    let length = 0, selected = false
    const timer = setTimeout(() => finish(null), classifyTimeout)
    timer.unref()
    const finish = target => {
      if(selected) return
      selected = true
      clearTimeout(timer)
      socket.removeListener('readable', classify)
      pending.delete(cancel)
      if(!target || closed || socket.destroyed) return socket.destroy()
      // Only the bounded consumed prefix is restored. Unread bytes stay buffered.
      socket.unshift(Buffer.concat(parts, length))
      if(target === tlsServer) tlsSockets.add(socket)
      target.emit('connection', socket)
      socket.resume()
    }
    const cancel = () => finish(null)
    pending.add(cancel)
    const classify = () => {
      while(length < 16) {
        const next = socket.read(1)
        if(next === null) return
        parts.push(next);length++
        const prefix = Buffer.concat(parts, length)
        if(prefix[0] === 0x16) {
          if(length < 5) continue
          const size = prefix.readUInt16BE(3)
          // Only a TLS handshake record can enter TLS. A failure never retries HTTP.
          if(prefix[1] !== 3 || prefix[2] > 3 || size < 1 || size > 18432 || !tlsServer ||
            options.admitTLS && !options.admitTLS(socket)) return finish(null)
          return finish(tlsServer)
        }
        if(next[0] === 0x20) {
          const method = prefix.subarray(0, -1).toString('ascii')
          return finish(methods.has(method) ? plain : null)
        }
        if(next[0] < 0x41 || next[0] > 0x5a) return finish(null)
      }
      finish(null)
    }
    socket.once('close', cancel)
    socket.on('readable', classify)
    classify()
  })
  server.maxConnections = maxConnections
  server.dropMaxConnection = true

  const revokeTLS = () => {
    epoch++
    tlsServer = null
    for(const socket of tlsSockets) socket.destroy()
    tlsSockets.clear()
  }
  server.setTLS = material => {
    if(closed) throw new Error('Transport closed')
    if(material == null) {revokeTLS();return}
    let replacement
    try {
      if(!material.cert || !material.key) throw new TypeError('TLS certificate and key required')
      replacement = configureHTTP(https.createServer({
        cert: material.cert, key: material.key, ca: material.ca,
        minVersion: 'TLSv1.2', ALPNProtocols: ['http/1.1'],
        handshakeTimeout: classifyTimeout, maxHeaderSize,
      }, serve))
    } catch(error) {
      revokeTLS()
      throw Object.assign(new Error('Invalid TLS material'), {code: 'API_TLS_UNAVAILABLE'})
    }
    revokeTLS()
    const generation = epoch
    replacement.prependListener('secureConnection', socket => {
      if(closed || tlsServer !== replacement) return socket.destroy()
      evidence.set(socket, generation)
      // TLS parser receives a new socket object; bound the first HTTP header here.
      armHeaders(socket)
    })
    replacement.on('tlsClientError', (_error, socket) => socket.destroy())
    tlsServer = replacement
  }
  server.isSecureRequest = request => !!tlsServer && evidence.get(request?.socket) === epoch && request.socket.encrypted === true
  server.closeAllConnections = () => {for(const socket of sockets) socket.destroy()}
  const close = server.close.bind(server)
  server.close = callback => {
    closed = true
    for(const cancel of [...pending]) cancel()
    revokeTLS()
    plain.closeAllConnections()
    return close(callback)
  }
  if(options.tls != null) server.setTLS(options.tls)
  return server
}
