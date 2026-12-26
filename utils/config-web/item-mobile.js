/** Short-lived inventory access on the existing LAN transport. Host owns codes, sessions and all effects. */
import os from 'node:os'
import {isIPv4} from 'node:net'
import {isApiLAN, listApiLanAddresses, normalizeApiIP} from '../api-access.js'
import {invariant} from './errors.js'

/** Do not accept public, link-local, loopback or IPv6 endpoints. */
function privateAddress(value) {
  return isIPv4(value) && isApiLAN(value)
}

/** A Host reply may shorten a lease, but never install an unbounded listener. */
function validDeadline(value) {
  return Number.isSafeInteger(value) && value > Date.now() && value <= Date.now() + 3600000
}

/** Only a validated desktop request may opt into plain HTTP. No credential is cached in the listener. */
export function createItemMobile({port, invoke, isSecureRequest, tlsAddresses, refreshListeners, listenerReady, interfaces = os.networkInterfaces}) {
  let active, timer, epoch = 0, controlling = false

  /** Prefer the same assigned LAN address as the existing API certificate, without provisioning TLS. */
  function endpoints() {
    let addresses
    try { addresses = listApiLanAddresses(interfaces()).filter(privateAddress) }
    catch { return {https:'', http:''} }
    let secure
    try { secure = tlsAddresses().find(ip => addresses.includes(ip)) } catch { /* TLS remains unavailable. */ }
    const current = active?.mode === 'http' && addresses.includes(active.address) ? active.address : ''
    const plain = current || secure || addresses[0]
    return {https: secure ? 'https://' + secure + ':' + port : '', http: plain ? 'http://' + plain + ':' + port : ''}
  }

  /** Invalidate pending requests before withdrawing the optional extra listener. */
  function revoke() {
    epoch++
    clearTimeout(timer)
    const previous = active
    active = undefined
    if(previous?.mode === 'http') refreshListeners()
  }

  /** Check the original managed window without continuing its desktop lease or retaining its CSRF token. */
  function schedule(lease) {
    clearTimeout(timer)
    timer = setTimeout(async () => {
      if(active !== lease) return
      try {
        const result = await invoke('itemMobileProbe', {origin:lease.origin, peer:'', token:'', request:{}})
        if(active !== lease) return
        if(result?.active !== true || !validDeadline(result.expiresAt) || endpoints()[lease.mode] !== lease.origin) return revoke()
        lease.expiresAt = result.expiresAt
        schedule(lease)
      } catch {
        if(active === lease) revoke()
      }
    }, Math.max(1, Math.min(5000, lease.expiresAt - Date.now())))
    timer.unref()
  }

  /** Accept only the exact selected interface, protocol and incarnation, including after asynchronous reads. */
  function capture(request) {
    const lease = active
    const socket = request.socket
    const peer = normalizeApiIP(socket?.remoteAddress)
    const local = normalizeApiIP(socket?.localAddress)
    const check = () => {
      invariant(lease?.ready && lease === active && validDeadline(lease.expiresAt), 'NOT_FOUND', 'Unavailable.', 404)
      invariant(privateAddress(peer) && privateAddress(local) && socket.localPort === port && !socket.destroyed &&
        lease.origin === lease.mode + '://' + local + ':' + port &&
        (lease.mode === 'https' ? isSecureRequest(request) === true : !socket.encrypted && !isSecureRequest(request)),
      'FORBIDDEN', 'Access denied.', 403)
    }
    check()
    return {
      origin: lease.origin, check,
      /** Call one fixed Host operation. Never replay a submitted operation after an uncertain outcome. */
      async submit(operation, token, request) {
        check()
        invariant(['itemMobileLogin','itemMobileState','itemMobileChange'].includes(operation),
          'FORBIDDEN', 'Invalid mobile operation.', 403)
        const result = await invoke(operation, {origin:lease.origin, peer, token, request})
        check()
        if(operation === 'itemMobileLogin' && result?.rejected === undefined) {
          invariant(typeof result?.token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(result.token) && validDeadline(result.expiresAt),
            'UNAVAILABLE', 'Invalid mobile session.', 503)
          lease.expiresAt = result.expiresAt
        }
        return result
      },
    }
  }

  /** Desktop-only control. Neither LAN clients nor the browser choose a network address. */
  async function control(action, proof) {
    invariant(['status','http','https','off'].includes(action), 'BAD_REQUEST', 'Invalid mobile action.', 400)
    invariant(!controlling, 'CONFLICT', 'Mobile access is changing.', 409)
    controlling = true
    try {
      const urls = endpoints()
      const mobileOrigin = urls[action] || ''
      invariant(mobileOrigin || action === 'off' || action === 'status', 'UNAVAILABLE', 'No eligible listener.', 503)
      if(action !== 'status') revoke()
      const expected = epoch
      const result = await invoke('itemInventoryMobile', {...proof, request:{action, mobileOrigin}})
      invariant(expected === epoch && result && ['off','http','https'].includes(result.mode) &&
        (action === 'status' || result.mode === action), 'UNAVAILABLE', 'Mobile access unavailable.', 503)
      const {mode, code, expiresAt, connected} = result
      if(mode === 'off') {
        if(active) revoke()
      } else {
        const origin = result.mobileOrigin
        invariant(origin && origin === urls[mode] && origin === endpoints()[mode] && validDeadline(expiresAt) &&
          typeof connected === 'boolean' && (connected ? !code : typeof code === 'string' && /^[0-9]{8}$/.test(code)),
        'UNAVAILABLE', 'Mobile access changed.', 503)
        if(!active || active.origin !== origin) {
          revoke()
          active = {origin, mode, expiresAt, address:new URL(origin).hostname, ready:false}
          if(mode === 'http') refreshListeners()
        }
        const selected = active
        try {
          const ready = await listenerReady(selected.address)
          invariant(ready === true && active === selected && validDeadline(expiresAt) && endpoints()[mode] === origin,
            'UNAVAILABLE', 'Mobile listener unavailable.', 503)
        } catch(error) {
          if(active === selected) revoke()
          throw error
        }
        active.ready = true
        active.expiresAt = expiresAt
        schedule(active)
      }
      return {mode, code:mode === 'off' ? '' : code || '', expiresAt:mode === 'off' ? 0 : expiresAt,
        connected:mode !== 'off' && connected, httpsUrl:urls.https && urls.https + '/items/', httpUrl:urls.http && urls.http + '/items/'}
    } finally { controlling = false }
  }

  return Object.freeze({control, capture, revoke,
    /** HTTPS always uses the API channel's existing certificate-bound listener. */
    httpAddress() {
      return active?.mode === 'http' && validDeadline(active.expiresAt) ? active.address : null
    },
  })
}
