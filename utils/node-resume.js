import {createApiPairPipe} from './api-pair-pipe.js'
import {createApiTlsPipeConsumer,createApiCaHoldChannel} from './api-tls-pipe.js'
import {createHash, randomBytes} from 'node:crypto'
import net from 'node:net'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {prepareNodeExit} from './node-exit.js'
import {serviceEndpoints, setServiceEndpoint, onEndpointChange} from './service-endpoints.js'

const explicitPipe = process.env.FAST_NODE_RESUME_PIPE
delete process.env.FAST_NODE_RESUME_PIPE
delete process.env.FAST_NODE_RESUME_INSTANCE
delete process.env.FAST_NODE_RESUME_SECRET

export const resumeEnabled = !process.env.FAST_OPEN_SERVICE_TOKEN
if(resumeEnabled && !explicitPipe && process.platform !== 'win32')
  throw new Error('Node path authentication requires Windows or an explicit FAST_NODE_RESUME_PIPE')
const pipe = explicitPipe || (resumeEnabled ? `\\\\.\\pipe\\FastGoTo.NodePath.v2.${createHash('sha256')
  .update(`${fs.realpathSync.native(path.resolve(process.argv[1])).toLowerCase()}\n${os.userInfo().username.toLowerCase()}`, 'utf8').digest('hex')}` : undefined)

export const nodeProtocolVersion = 5
let protocolMismatch

let rpcToken
let credentialToken
let socket
let attempt
let sessionReady = false
let connectedBefore = false
let retryTimer
let retryDelay = 100
const waiters = new Set()
const listeners = new Set()
const reports = new Map()
let revision = 0
let published = ''
// Installed exactly once by trusted fast.js bootstrap before loading user features.
const pairPipe = createApiPairPipe()
export const redeemApiPair = request => pairPipe.redeem(request)
export const requestApiPairLink = request => pairPipe.requestLink(request)
export const commitApiPair = request => pairPipe.commit(request)
export const leaseApiPair = request => pairPipe.lease(request)
export const cancelApiPair = request => pairPipe.cancel(request)
let tlsConsumer, caHold
let tlsOwner
export function installApiTlsConsumer(install, acquireCaFence) {
  if(tlsConsumer || typeof install !== 'function') throw new Error('API_TLS_BOOTSTRAP_ALREADY_SET')
  tlsConsumer = createApiTlsPipeConsumer({install})
  caHold = createApiCaHoldChannel(acquireCaFence)
  if(sessionReady && tlsOwner) caHold.connect(tlsOwner)
  if(sessionReady && tlsOwner) tlsConsumer.connect(tlsOwner)
  return Object.freeze({refresh: () => tlsConsumer.refresh(), revoke: () => tlsConsumer.revoke(), dispose: () => tlsConsumer.stop()})
}
const timingEnabled = process.env.FAST_SEARCH_TIMING === '1'
let failureTimings = 0

/** Reports only bounded timeout stages through the existing opt-in startup timing format. */
function traceSessionTimeout(phase, started) {
  if(!timingEnabled || failureTimings >= 8) return
  failureTimings++
  try {
    console.info(JSON.stringify({operation: 'startup', phase, thread: 'node-event-loop',
      elapsedMs: Math.max(0, Math.floor(performance.now() - started)), status: 'failed', code: 'NODE_STARTUP_FAILED'}))
  } catch {}
}

/** Confirm endpoint delivery on the same admitted pipe, bounded to the current session. */
export async function publishServiceEndpoints() {
  if(!resumeEnabled) return
  while(true) {
    await waitForResume()
    try { return await publishCurrentEndpoints() }
    catch(error) {
      if(error?.code !== 'HOST_SESSION_EXPIRED') throw error
    }
  }
}

/** Publishes endpoints before announcing readiness, so configuration cannot block its own acknowledgement. */
async function publishCurrentEndpoints() {
  if(!socket) throw Object.assign(new Error('Service endpoint session disconnected'), {code: 'HOST_SESSION_EXPIRED'})
  const ports = JSON.stringify([serviceEndpoints.NODE, serviceEndpoints.EDITOR, serviceEndpoints.HTTP])
  if(published === ports) return reports.get(revision)?.promise
  if(reports.size >= 8 || revision >= 1000000000) throw new Error('Service endpoint publication limit')
  published = ports
  const number = ++revision
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  const current = socket
  const started = timingEnabled ? performance.now() : 0
  const timer = setTimeout(() => {
    traceSessionTimeout('session-endpoint-timeout', started)
    current.destroy(new Error('Service endpoint acknowledgement timeout'))
  }, 2000)
  reports.set(number, {promise, resolve, reject, timer})
  current.write(JSON.stringify({version: 3, type: 'endpoints', revision: number,
    node: serviceEndpoints.NODE, editor: serviceEndpoints.EDITOR, http: serviceEndpoints.HTTP}) + '\n')
  return promise
}

onEndpointChange(name => {
  if(name !== 'CSHARP' && socket) publishServiceEndpoints().catch(() => {})
})

/** Return the current authenticated RPC token, if connected. */
export function getRpcToken() { return sessionReady ? rpcToken : undefined }

/** Return the current credential session, if connected. */
export function getCredentialToken() { return sessionReady ? credentialToken : undefined }

/** Notify consumers when authenticated availability changes. */
export function onResumeChange(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Re-admits only the rejected session; a late RPC failure cannot revoke its replacement. */
export function reconnectResume(token) {
  if(!socket || !token || rpcToken !== token) return
  const current = socket
  disconnect(current)
  current.destroy()
}

/** Wait until the host has admitted this process and confirmed its session. */
export function waitForResume(signal, deadline) {
  const hasDeadline = Number.isFinite(deadline)
  if(signal?.aborted || (hasDeadline && deadline <= Date.now())) return Promise.reject(new Error('Authentication wait cancelled'))
  if(protocolMismatch) return Promise.reject(protocolMismatch)
  if(sessionReady) return Promise.resolve()
  // ponytail: bounded in-memory waiters; durable task queues belong to the task owner.
  if(waiters.size >= 1024) return Promise.reject(new Error('Too many pending host requests'))
  return new Promise((resolve, reject) => {
    const waiter = {resolve, reject}
    let timer
    const finish = error => {
      waiters.delete(waiter)
      signal?.removeEventListener('abort', abort)
      clearTimeout(timer)
      error ? reject(error) : resolve()
    }
    const abort = () => finish(new Error('Authentication wait cancelled'))
    waiter.resolve = () => finish()
    waiter.reject = error => finish(error)
    waiters.add(waiter)
    signal?.addEventListener('abort', abort, {once: true})
    if(hasDeadline) timer = setTimeout(abort, Math.max(0, deadline - Date.now()))
    if(sessionReady) waiter.resolve()
  })
}

/** Retries promptly after disconnect, with a short bounded backoff while Host is absent. */
function scheduleRetry() {
  if(retryTimer || !resumeEnabled) return
  retryTimer = setTimeout(() => {
    retryTimer = undefined
    connect()
  }, protocolMismatch ? 3000 : retryDelay)
  retryDelay = Math.min(retryDelay * 2, 500)
  retryTimer.unref()
}

function hasKeys(value, names) {
  return Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name))
}

/** Revokes the lost session while retaining bounded callers waiting for the next admission. */
function disconnect(current) {
  if(socket !== current) return
  const wasReady = sessionReady
  sessionReady = false
  caHold?.disconnect(tlsOwner)
  tlsConsumer?.disconnect()
  pairPipe.disconnect()
  tlsOwner = undefined
  socket = undefined
  rpcToken = undefined
  credentialToken = undefined
  setServiceEndpoint('CSHARP', 0)
  published = ''
  revision = 0
  for(const report of reports.values()) {
    clearTimeout(report.timer)
    report.reject(Object.assign(new Error('Service endpoint session disconnected'), {code: 'HOST_SESSION_EXPIRED'}))
  }
  reports.clear()
  if(wasReady) for(const listener of listeners) listener()
  scheduleRetry()
}

function connect() {
  if(!resumeEnabled || socket || attempt) return
  const current = net.createConnection(pipe)
  attempt = current
  const nonce = randomBytes(32).toString('hex')
  let phase = 0
  let input = ''
  let pendingSession
  const started = timingEnabled ? performance.now() : 0
  const timeout = setTimeout(() => {
    traceSessionTimeout('session-handshake-timeout', started)
    current.destroy(new Error('Node resume handshake timeout'))
  }, 2000)
  const send = value => current.write(JSON.stringify(value) + '\n')
  current.on('connect', () => send({version: nodeProtocolVersion, pid: process.pid, clientNonce: nonce, resumed: connectedBefore}))
  current.on('data', chunk => {
    input += chunk.toString('utf8')
    if(Buffer.byteLength(input) > (phase === 2 ? 32768 : 8192) && !input.includes('\n')) return current.destroy(new Error('Node resume line too long'))
    while(input.includes('\n')) {
      const index = input.indexOf('\n')
      const line = input.slice(0, index)
      input = input.slice(index + 1)
      if(Buffer.byteLength(line) > (phase === 2 ? 32768 : 8192)) return current.destroy(new Error('Invalid Node resume phase'))
      let reply
      try { reply = JSON.parse(line) } catch { return current.destroy(new Error('Invalid Node resume JSON')) }
      if(!reply || typeof reply !== 'object' || Array.isArray(reply)) return current.destroy(new Error('Invalid Node resume JSON'))
      if(phase === 0 && reply.type === 'protocolMismatch') {
        if(!hasKeys(reply, ['type', 'hostVersion', 'nodeVersion', 'pid', 'clientNonce']) ||
          !Number.isInteger(reply.hostVersion) || reply.hostVersion < 1 || reply.hostVersion > 1000000 ||
          reply.hostVersion === nodeProtocolVersion || reply.nodeVersion !== nodeProtocolVersion ||
          reply.pid !== process.pid || reply.clientNonce !== nonce || input.length)
          return current.destroy(new Error('Invalid Node protocol error'))
        const repeated = protocolMismatch?.hostVersion === reply.hostVersion
        protocolMismatch = Object.assign(new Error('Host/Node protocol mismatch; recompile or update the main program and Node runtime'), {code: 'PROTOCOL_MISMATCH', hostVersion: reply.hostVersion})
        clearTimeout(timeout)
        if(!repeated) console.error(JSON.stringify({operation: 'node-protocol', status: 'mismatch', hostVersion: reply.hostVersion, nodeVersion: nodeProtocolVersion}))
        for(const waiter of [...waiters]) waiter.reject(protocolMismatch)
        current.destroy()
        // A startup candidate has no work to preserve. An already serving runtime retains its tasks without authority.
        if(!connectedBefore) process.exit(78)
        return
      }
      if(phase === 2) {
        if(socket !== current) return current.destroy(new Error('Expired Node resume connection'))
        if(caHold?.accept(reply,tlsOwner)) continue
        if(pairPipe.accept(reply, tlsOwner)) continue
        if(tlsConsumer?.accept(reply, tlsOwner)) continue
        if(!hasKeys(reply, ['version', 'type', 'revision']) || reply.version !== 3 || reply.type !== 'endpointsReady' ||
          !Number.isInteger(reply.revision) || !reports.has(reply.revision) || socket !== current)
          return current.destroy(new Error('Invalid service endpoint acknowledgement'))
        const report = reports.get(reply.revision)
        reports.delete(reply.revision)
        clearTimeout(report.timer)
        report.resolve()
        continue
      }
      if(reply.action === 'stop') {
        if(!hasKeys(reply, ['version', 'action', 'pid', 'clientNonce']) ||
          reply.version !== nodeProtocolVersion || reply.pid !== process.pid || reply.clientNonce !== nonce)
          return current.destroy(new Error('Invalid Node resume stop'))
        if(input.length) return current.destroy(new Error('Unexpected Node resume data'))
        clearTimeout(timeout)
        prepareNodeExit('stop').then(() => process.exit(0), () => {
          console.error('JavaScript exit cleanup failed during Node stop')
          process.exit(1)
        })
        return
      }
      if(phase === 0 && (!hasKeys(reply, ['version', 'pid', 'clientNonce', 'token', 'credential', 'hostPort']) ||
        !Number.isInteger(reply.hostPort) || reply.hostPort < 1 || reply.hostPort > 65535 || reply.version !== nodeProtocolVersion || reply.pid !== process.pid || reply.clientNonce !== nonce ||
        typeof reply.token !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(reply.token) ||
        typeof reply.credential !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(reply.credential)))
        return current.destroy(new Error('Invalid Node resume session'))
      if(input.length) return current.destroy(new Error('Unexpected Node resume data'))
      if(phase === 0) {
        pendingSession = reply
      }
      phase = 2
      protocolMismatch = undefined
      clearTimeout(timeout)
      attempt = undefined
      socket = current
      rpcToken = pendingSession.token
      credentialToken = pendingSession.credential
      setServiceEndpoint('CSHARP', pendingSession.hostPort)
      publishCurrentEndpoints().then(() => {
        if(socket !== current) return
        sessionReady = true
        tlsOwner = Object.freeze({send: value => {
          if(socket !== current || !sessionReady) throw new Error('API_TLS_SESSION_EXPIRED')
          send(value)
        }, close: () => current.destroy()})
        tlsConsumer?.connect(tlsOwner)
        caHold?.connect(tlsOwner)
        pairPipe.connect(tlsOwner)
        connectedBefore = true
        retryDelay = 100
        for(const waiter of [...waiters]) waiter.resolve()
        for(const listener of listeners) listener()
      }).catch(() => current.destroy())
    }
    if(Buffer.byteLength(input) > (phase === 2 ? 32768 : 8192)) current.destroy(new Error('Node resume line too long'))
  })
  current.on('error', () => {})
  current.on('close', () => {
    clearTimeout(timeout)
    if(attempt === current) attempt = undefined
    disconnect(current)
    scheduleRetry()
  })
}

connect()
