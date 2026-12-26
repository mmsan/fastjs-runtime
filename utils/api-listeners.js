import http from 'node:http'
import os from 'node:os'
import {isIP} from 'node:net'
import {isApiLoopback, isApiLAN, normalizeApiIP, apiIPList, apiIPv4Pattern} from './api-access.js'

/** Route-independent listener selection; source authorization remains per request. */
export function apiInterfaceMatches(item, peers) {
  const address = normalizeApiIP(item.address, true)
  // The input is a union of independently validated API policies. The
  // per-API 256-entry cap must not accidentally become a global listener cap.
  if(!Array.isArray(peers)) return false
  const rules = new Set()
  for(const peer of peers) {
    const parsed = apiIPList([peer])
    if(!parsed) return false
    for(const rule of parsed) rules.add(rule)
  }
  if(item.internal || !address || isApiLoopback(address) || address === '0.0.0.0' || address === '::' || !rules?.size) return false
  // A permitted peer may arrive through a router, VPN or another subnet. Never
  // infer the receiving interface from the source-IP rule. Bind assigned
  // addresses individually and retain the unified gate on every request.
  return [...rules].some(rule => {
    if(rule === '*') return true
    const pattern = apiIPv4Pattern(rule)
    if(pattern) return pattern[0] !== '127'
    return !isApiLoopback(rule)
  })
}

/** Preserve the scope for link-local binding; matching uses normalized addresses. */
export function apiInterfaceBindAddress(item) {
  const address = normalizeApiIP(item.address, true)
  if(!address) return null
  if(isIP(address) === 6 && /^fe[89ab][0-9a-f]:/.test(address)) {
    if(item.address.includes('%')) return item.address
    if(Number.isInteger(item.scopeid) && item.scopeid > 0) return address + '%' + item.scopeid
    return null
  }
  return address
}

/** Keep discovery stable. Additional listeners never fall back to another port. */
export function createApiListeners({port, handler, allowedIPs, tlsAddresses = () => [], itemHttpAddress = () => null,
  createServer = handler => http.createServer(handler), report = () => {}}) {
  const servers = new Map(), failures = new Set()
  let stopped = false, itemsOnly = null
  const refresh = () => {
    if(stopped) return
    let peers = []
    try { peers = allowedIPs() } catch {}
    let secureAddresses = new Set()
    try {secureAddresses = new Set(tlsAddresses().map(address => normalizeApiIP(address)).filter(Boolean))} catch {}
    const itemAddress = itemHttpAddress()
    const wanted = new Set(['::1'])
    let interfaces = {}
    try {if(peers.length || secureAddresses.size || itemAddress) interfaces = os.networkInterfaces(); failures.delete('interfaces')} catch {
      if(!failures.has('interfaces')) {failures.add('interfaces');report()}
    }
    itemsOnly = null
    for(const addresses of Object.values(interfaces)) for(const item of addresses || []) {
      if(apiInterfaceMatches(item, peers) || !item.internal && secureAddresses.has(normalizeApiIP(item.address, true))) {
        const address = apiInterfaceBindAddress(item)
        if(address) wanted.add(address)
        else if(!failures.has('scope')) {failures.add('scope');report()}
      } else if(itemAddress && !item.internal && item.address === itemAddress && isIP(itemAddress) === 4 && isApiLAN(itemAddress)) {
        itemsOnly = itemAddress
        wanted.add(itemAddress)
      }
    }
    for(const address of failures) if(!['interfaces', 'scope'].includes(address) && !wanted.has(address)) failures.delete(address)
    for(const [address, server] of servers) if(!wanted.has(address)) {
      servers.delete(address)
      server.close()
      server.closeAllConnections()
    }
    for(const address of wanted) if(!servers.has(address)) {
      // A listener added solely for item management must never expose API, pairing, or configuration routes.
      const server = createServer((request, response) => {
        if(!stopped && servers.get(address) === server && (itemsOnly !== address || request.url?.startsWith('/items/')))
          return handler(request, response)
        response.writeHead(404, {'Cache-Control':'no-store', 'Connection':'close'})
        response.end()
      })
      servers.set(address, server)
      server.on('error', () => {
        if(servers.get(address) === server) servers.delete(address)
        server.close()
        if(!failures.has(address)) {failures.add(address);report()}
      })
      server.listen({port, host: address, ipv6Only: true})
    }
  }
  // Reconcile interface changes. Per-request policy checks revoke access
  // immediately even before the next bounded listener reconciliation.
  const timer = setInterval(refresh, 2000)
  timer.unref()
  refresh()
  /** Confirm the exact bound socket before the PC displays a mobile login code. */
  async function readyForItems(address) {
    const server = servers.get(address)
    if(stopped || !server) return false
    if(!server.listening) await new Promise(resolve => {
      const timeout = setTimeout(finish, 1500)
      const events = ['listening', 'error', 'close']
      function finish() {
        clearTimeout(timeout)
        for(const event of events) server.removeListener(event, finish)
        resolve()
      }
      for(const event of events) server.once(event, finish)
    })
    if(stopped || servers.get(address) !== server || !server.listening) return false
    const bound = server.address()
    return bound?.address === address && bound.port === port
  }
  return {refresh, readyForItems, close() {
    stopped = true
    clearInterval(timer)
    for(const server of servers.values()) {server.close();server.closeAllConnections()}
    servers.clear()
  }}
}
