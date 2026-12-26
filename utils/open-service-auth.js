import {timingSafeEqual} from 'node:crypto'
import grpc from '@grpc/grpc-js'
import {getCredentialToken, getRpcToken, reconnectResume, resumeEnabled, waitForResume} from './node-resume.js'

const legacyToken = process.env.FAST_OPEN_SERVICE_TOKEN
const header = 'x-fast-open-token'

delete process.env.FAST_OPEN_SERVICE_TOKEN
if(resumeEnabled) delete process.env.FAST_CREDENTIAL_SESSION

/** Return the currently authorized credential session. */
export function currentCredentialSession() {
  return resumeEnabled ? getCredentialToken() : process.env.FAST_CREDENTIAL_SESSION
}

/** An item operation or its browser proof may not adopt a replacement Host during transport admission. */
export function isInventorySessionRpc(payload) {
  return ['itemInventoryState', 'itemInventoryChange', 'itemInventoryMobile',
    'itemMobileProbe', 'itemMobileLogin', 'itemMobileState', 'itemMobileChange'].includes(payload?.operation) ||
    payload?.entry === 'items' && ['browserSessionEnroll', 'browserSessionContinue', 'browserSessionValidate'].includes(payload.operation)
}

/** Whether the current host session is authenticated. */
export function hasOpenService() { return !resumeEnabled || !!getRpcToken() }

/** Wait for a live authenticated host before opening a new RPC. */
export function waitForOpenService(signal, deadline) {
  return resumeEnabled ? waitForResume(signal, deadline) : Promise.resolve()
}

/** Identifies session recovery failures without hiding unrelated RPC or configuration errors. */
export function isOpenServiceReconnectError(error) {
  return resumeEnabled && (error?.code === 'HOST_SESSION_EXPIRED' ||
    error?.code === grpc.status.UNAUTHENTICATED && error.details === 'Open service authentication required' ||
    !hasOpenService() && [grpc.status.CANCELLED, grpc.status.UNAVAILABLE].includes(error?.code))
}

/** Observe loss or replacement of the host authentication session. */
export {onResumeChange as onOpenServiceChange, resumeEnabled} from './node-resume.js'

/** Attach the authenticated host session to every outgoing RPC. */
export function openServiceClientInterceptor(options, nextCall) {
  const abort = new AbortController()
  let request
  return new grpc.InterceptingCall(nextCall(options), {
    start(metadata, listener, next) {
      if(!resumeEnabled) {
        metadata.set(header, legacyToken)
        next(metadata, listener)
        return
      }
      waitForResume(abort.signal, options.deadline instanceof Date ? options.deadline.getTime() : options.deadline)
        .then(() => {
          if(abort.signal.aborted) return
          const token = getRpcToken()
          if(!token) throw new Error('Authentication session disconnected')
          if(['credential', 'scriptConfiguration', 'scriptPackage', 'configurationRuntime', 'deriveLocalEncryption'].includes(request?.topic)) {
            const payload = JSON.parse(request.data)
            const resumedSession = getCredentialToken()
            if(request.topic === 'configurationRuntime' && isInventorySessionRpc(payload) &&
              (!payload.session || payload.session !== resumedSession))
              throw new Error('Inventory host session changed before dispatch')
            if(request.topic === 'configurationRuntime' && payload.operation === 'registerContentItems' &&
              (!payload.session || payload.session !== resumedSession))
              throw new Error('Content host session changed before registration')
            payload.session = resumedSession
            if(!payload.session) throw new Error('Credential session disconnected')
            request.data = JSON.stringify(payload)
          }
          metadata.set(header, token)
          next(metadata, {
            ...listener,
            onReceiveStatus(status) {
              if(status.code === grpc.status.UNAUTHENTICATED &&
                status.details === 'Open service authentication required') reconnectResume(token)
              listener.onReceiveStatus(status)
            },
          })
        })
        .catch(error => listener.onReceiveStatus({code: grpc.status.CANCELLED, details: error.message, metadata: new grpc.Metadata()}))
    },
    sendMessage(message, next) {
      request = message
      next(message)
    },
    cancel(next) {
      abort.abort()
      next()
    },
  })
}

/** Require the authenticated host session before executing an RPC handler. */
export function requireOpenService(call, callback) {
  const supplied = call.metadata.get(header)
  const actual = supplied.length === 1 && typeof supplied[0] === 'string' ? Buffer.from(supplied[0]) : Buffer.alloc(0)
  const expected = Buffer.from(resumeEnabled ? getRpcToken() || '' : legacyToken)
  if(expected.length > 0 && actual.length === expected.length && timingSafeEqual(actual, expected)) return true
  callback({code: grpc.status.UNAUTHENTICATED, message: 'Open service authentication required'})
  return false
}
