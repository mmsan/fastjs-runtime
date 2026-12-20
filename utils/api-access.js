import {isIP} from 'node:net'

/** Normalize transport addresses; scope IDs are accepted only from socket/interface/Host data. */
export function normalizeApiIP(value, allowScope = false) {
  if(typeof value !== 'string' || value !== value.trim()) return null
  if(value.includes('%')) {
    if(!allowScope || !/^[^%]+%[a-zA-Z0-9_.-]+$/.test(value)) return null
    value = value.slice(0, value.indexOf('%'))
    if(isIP(value) !== 6) return null
  }
  const family = isIP(value)
  if(family === 4) return value
  if(family !== 6) return null
  const canonical = new URL('http://[' + value + ']').hostname.slice(1, -1)
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(canonical)
  if(mapped) {
    const high = parseInt(mapped[1], 16), low = parseInt(mapped[2], 16)
    return [high >> 8, high & 255, low >> 8, low & 255].join('.')
  }
  return canonical
}

export function isApiLoopback(value) {
  const ip = normalizeApiIP(value, true)
  return ip === '::1' || !!ip?.startsWith('127.')
}

export function isApiLAN(value) {
  const ip = normalizeApiIP(value)
  return !!ip && (/^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(?:1[6-9]|2\d|3[01])\./.test(ip) || /^f[cd][0-9a-f]{2}:/.test(ip))
}

/** List the unique private addresses assigned to local interfaces. */
export function listApiLanAddresses(interfaces) {
  const addresses = new Set()
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      const ip = normalizeApiIP(entry.address, true)
      if (!entry.internal && isApiLAN(ip)) addresses.add(ip)
    }
  }
  return [...addresses].sort()
}

/** A whole octet may be '*'; reject partial octets, leading zeroes and shorthand. */
export function apiIPv4Pattern(value) {
  if(typeof value !== 'string' || value === '*' || !value.includes('*')) return null
  const parts = value.split('.')
  return parts.length === 4 && parts.every(part => part === '*' || /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255) ? parts : null
}

/** Any invalid member invalidates the entire policy, even beside an explicit '*'. */
export function apiIPList(value) {
  if(!Array.isArray(value) || value.length > 256) return null
  const rules = []
  for(const member of value) {
    if(member === '*') {rules.push('*');continue}
    const ip = normalizeApiIP(member)
    if(ip) {rules.push(ip);continue}
    if(apiIPv4Pattern(member)) {rules.push(member);continue}
    return null
  }
  return new Set(rules)
}

/** '*' includes every valid IPv4 and IPv6 source, not just private addresses. */
export function apiIPMatches(rules, address) {
  const ip = normalizeApiIP(address, true)
  if(!ip || !rules) return false
  if(rules.has('*') || rules.has(ip)) return true
  if(isIP(ip) !== 4) return false
  const octets = ip.split('.')
  for(const rule of rules) {
    const pattern = apiIPv4Pattern(rule)
    if(pattern?.every((part, index) => part === '*' || part === octets[index])) return true
  }
  return false
}

export function isApiRequestBoundaryAllowed(request) {
  // IP grants never disable browser-origin or Host protections.
  if(request.origin || (request.fetchSite && request.fetchSite !== 'none')) return false
  if(request.host !== undefined) {
    const match = /^(?:\[([0-9a-fA-F:]+(?:%[a-zA-Z0-9_.-]+)?)\]|([0-9.]+|localhost)):(\d+)$/.exec(request.host)
    if(!match || Number(match[3]) !== request.localPort) return false
    const host = match[1] || match[2]
    if(host === 'localhost') {
      if(!isApiLoopback(request.remoteAddress)) return false
    } else {
      const address = normalizeApiIP(host, true)
      if(!address || (address !== normalizeApiIP(request.localAddress, true) && !(isApiLoopback(address) && isApiLoopback(request.remoteAddress)))) return false
    }
  }
  return true
}

export function isApiRequestAllowed(request, allowedIPs) {
  if(!isApiRequestBoundaryAllowed(request)) return false
  const ip = normalizeApiIP(request.remoteAddress, true)
  const rules = apiIPList(allowedIPs)
  return !!ip && rules !== null && (isApiLoopback(ip) || apiIPMatches(rules, ip))
}
