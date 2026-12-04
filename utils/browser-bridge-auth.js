// Host-admitted local bridge transport; bootstrap credentials never persist.

import {createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual} from 'node:crypto'
import {currentCredentialSession, hasOpenService, onOpenServiceChange, resumeEnabled} from './open-service-auth.js'

const namespace = 'fast-local-bridge-v2'
const maxPlaintext = 2 * 1024 * 1024
const maxFrame = Math.ceil((maxPlaintext + 16) / 3) * 4 + 128
const decoder = new TextDecoder('utf-8', {fatal: true})
const sessions = new Set(), usedTickets = new Map()
let credentialSession

/** Revoke established peers and consumed tickets whenever Host authorization changes. */
function synchronizeCredential() {
  const current = resumeEnabled && hasOpenService() ? currentCredentialSession() : undefined
  if(current !== credentialSession) {
    credentialSession = current
    usedTickets.clear()
    for(const session of [...sessions]) session()
  }
  return current
}

onOpenServiceChange(synchronizeCredential)

/** Require a complete canonical 32-byte hexadecimal protocol value. */
function isHex(value) {
  return typeof value === 'string' && value.length === 64 && /^[0-9a-f]{64}$/.test(value)
}

/** Compute a protocol-bound proof or directional key. */
function derive(key, purpose, hello, serverNonce) {
  return createHmac('sha256', key).update(JSON.stringify([
    purpose, hello.client, hello.peerPid, hello.ticket, hello.expires, hello.clientNonce, serverNonce,
  ])).digest()
}

/** Bind one monotonic frame counter to its GCM nonce. */
function frameIv(sequence) {
  const iv = Buffer.alloc(12)
  iv.writeBigUInt64BE(BigInt(sequence), 4)
  return iv
}

/** Bind authenticated frame metadata to its ciphertext. */
function frameAad(direction, sequence) {
  return Buffer.from(JSON.stringify([namespace, direction, sequence]), 'utf8')
}

/** Authenticate one admitted browser/editor socket and encrypt subsequent application sends. */
export function createBridgeSession(ws, req) {
  const origin = /^chrome-extension:\/\/([a-p]{32})$/.exec(req?.headers?.origin || '')
  const browser = req?.url === '/ws1'
  const rawSend = ws.send.bind(ws)
  const authorizedSession = synchronizeCredential()
  const deadline = Date.now() + 5000
  let authenticated = false, disposed = false, hello, serverNonce, bootstrapKey, receiveKey, sendKey
  let receiveSequence = 0, sendSequence = 0, queued = 0, queuedBytes = 0
  let pending = Promise.resolve()
  const timer = setTimeout(fail, 5000)
  timer.unref?.()
  sessions.add(fail)

  /** Revoke this session and erase its retained key buffers. */
  function dispose() {
    disposed = true
    authenticated = false
    clearTimeout(timer)
    sessions.delete(fail)
    bootstrapKey?.fill(0)
    receiveKey?.fill(0)
    sendKey?.fill(0)
  }

  /** Reject transport failures without exposing secret material in close reasons. */
  function fail() {
    if(disposed) return
    dispose()
    try {
      ws.close(1008, 'Local bridge authentication failed')
    } catch {
      // A socket already closed by its peer needs no further effects.
    }
  }

  /** Preserve WebSocket send callbacks while enforcing session-bound encryption. */
  ws.send = function(data, options, callback) {
    try {
      if(disposed || !authenticated || !authorizedSession || synchronizeCredential() !== authorizedSession ||
        sendSequence >= Number.MAX_SAFE_INTEGER || ws.bufferedAmount > maxFrame * 2) throw new Error()
      const plaintext = Buffer.isBuffer(data) ? data : Buffer.from(data)
      if(plaintext.length > maxPlaintext) throw new Error()
      const sequence = ++sendSequence
      const cipher = createCipheriv('aes-256-gcm', sendKey, frameIv(sequence))
      cipher.setAAD(frameAad('serverToClient', sequence))
      const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]).toString('base64')
      return rawSend(JSON.stringify({type: 'bridgeFrame', sequence, ciphertext}), options, callback)
    } catch {
      fail()
      throw new Error('Local bridge send failed')
    }
  }

  /** Process a handshake or authenticated frame after earlier wire messages finish. */
  function acceptNext(raw) {
    if(disposed) return null
    if(!authorizedSession || synchronizeCredential() !== authorizedSession ||
      browser && !origin || !browser && req?.headers?.origin || !authenticated && Date.now() >= deadline) throw new Error()
    const text = typeof raw === 'string' ? raw : decoder.decode(raw)
    if(Buffer.byteLength(text) > (authenticated ? maxFrame : 16 * 1024)) throw new Error()
    const message = JSON.parse(text)
    if(!message || typeof message !== 'object' || Array.isArray(message)) throw new Error()
    if(!hello) {
      const now = Date.now()
      if(message.type !== 'bridgeHello' || message.protocol !== 2 ||
        !Number.isSafeInteger(message.peerPid) || message.peerPid <= 0 ||
        !Number.isSafeInteger(message.expires) || message.expires <= now || message.expires > now + 30000 ||
        !isHex(message.clientNonce) || !isHex(message.ticket) ||
        (browser ? message.client !== `browser:${origin[1]}` : !['idea', 'vscode', 'visualstudio'].includes(message.client))) throw new Error()
      for(const [ticket, expires] of usedTickets) if(expires <= now) usedTickets.delete(ticket)
      if(usedTickets.has(message.ticket) || usedTickets.size >= 4096 || !/^[A-Za-z0-9+/]{43}=$/.test(authorizedSession)) throw new Error()
      const capability = Buffer.from(authorizedSession, 'base64')
      if(capability.length !== 32 || capability.toString('base64') !== authorizedSession) throw new Error()
      bootstrapKey = createHmac('sha256', capability).update(JSON.stringify([
        namespace, message.client, message.peerPid, message.ticket, message.expires,
      ])).digest()
      capability.fill(0)
      hello = message
      serverNonce = randomBytes(32).toString('hex')
      const proof = derive(bootstrapKey, 'server', hello, serverNonce).toString('hex')
      rawSend(JSON.stringify({type: 'bridgeChallenge', protocol: 2, serverNonce, proof}), error => {
        if(error) fail()
      })
      return null
    }
    if(!authenticated) {
      if(Date.now() >= hello.expires || message.type !== 'bridgeProof' || !isHex(message.proof)) throw new Error()
      const expected = derive(bootstrapKey, 'client', hello, serverNonce)
      if(!timingSafeEqual(expected, Buffer.from(message.proof, 'hex'))) throw new Error()
      const now = Date.now()
      for(const [ticket, expires] of usedTickets) if(expires <= now) usedTickets.delete(ticket)
      if(now >= hello.expires || now >= deadline || usedTickets.has(hello.ticket) || usedTickets.size >= 4096) throw new Error()
      usedTickets.set(hello.ticket, hello.expires)
      receiveKey = derive(bootstrapKey, 'clientToServer', hello, serverNonce)
      sendKey = derive(bootstrapKey, 'serverToClient', hello, serverNonce)
      bootstrapKey.fill(0)
      ws.bridgeClient = hello.client
      ws.bridgePeerPid = hello.peerPid
      authenticated = true
      clearTimeout(timer)
      ws.send(JSON.stringify({type: 'bridgeReady'}))
      return null
    }
    if(message.type !== 'bridgeFrame' || !Number.isSafeInteger(message.sequence) ||
      message.sequence !== receiveSequence + 1 || typeof message.ciphertext !== 'string' ||
      message.ciphertext.length > Math.ceil((maxPlaintext + 16) / 3) * 4) throw new Error()
    const ciphertext = Buffer.from(message.ciphertext, 'base64')
    if(ciphertext.length < 16 || ciphertext.toString('base64') !== message.ciphertext) throw new Error()
    const decipher = createDecipheriv('aes-256-gcm', receiveKey, frameIv(message.sequence))
    decipher.setAAD(frameAad('clientToServer', message.sequence))
    decipher.setAuthTag(ciphertext.subarray(-16))
    const plaintext = Buffer.concat([decipher.update(ciphertext.subarray(0, -16)), decipher.final()])
    if(plaintext.length > maxPlaintext) throw new Error()
    const result = JSON.parse(decoder.decode(plaintext))
    if(!result || typeof result !== 'object' || Array.isArray(result) ||
      ['bridgeHello', 'bridgeChallenge', 'bridgeProof', 'bridgeReady', 'bridgeFrame'].includes(result.type)) throw new Error()
    receiveSequence = message.sequence
    return result
  }

  return {
    get authenticated() {
      return authenticated && synchronizeCredential() === authorizedSession
    },
    /** Queue bounded frames in wire order; failed sessions never release plaintext. */
    accept(raw) {
      if(disposed) return Promise.resolve(null)
      const size = typeof raw === 'string' ? Buffer.byteLength(raw) : raw?.byteLength
      if(!Number.isSafeInteger(size) || size > maxFrame || ++queued > 32 || (queuedBytes += size) > maxFrame * 2) {
        fail()
        return Promise.resolve(null)
      }
      pending = pending.then(() => acceptNext(raw)).catch(() => {
        fail()
        return null
      }).finally(() => {
        queued--
        queuedBytes -= size
      })
      return pending
    },
    dispose,
  }
}
