import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'

const fail = () => { throw new Error('API_DEVICE_AUTHORIZATION_DENIED') }
const validConnectedAt = value => Number.isSafeInteger(value) && value > 0 && value <= 253402300799999
const hash = token => createHash('sha256').update(token).digest()
const validToken = token => typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) && Buffer.from(token, 'base64url').toString('base64url') === token
const tokenId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const validDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
/** Resolve the matching credential inside its device scope without revealing its digest. */
function credentialMatches(device, digest) {
  const entries = device.tokens ?? [device]
  return entries.some(entry => timingSafeEqual(digest, Buffer.from(entry.digest, 'hex')))
}
/** Host-owned adapter. Not an HTTP router. All callbacks are trusted injected code.
 * Persistence must atomically compare expectedRevision, authenticate storage and protect application data.
 * No bearer is returned to Vue/logs/list. deliverSecret invokes native one-time UX.
 */
export function createDeviceGrantStore({ load, save, confirm, deliverSecret, allowedApis, supportsZeroScope = () => false, supportsTokens = () => false }) {
  for (const cb of [load, save, confirm, deliverSecret, allowedApis, supportsZeroScope]) if (typeof cb !== 'function') throw new TypeError('Required trusted callback')
  let busy = false, disabled = false, epoch = 0
  const leases = new Set()
  const invalidate = () => { epoch++; for (const lease of leases) lease.dispose() }
  async function read() {
    if (disabled) fail()
    const data = await load()
    if (!data || !Number.isSafeInteger(data.revision) || data.revision < 0 || !Array.isArray(data.devices) || data.devices.length > 100) fail()
    if (data.version !== undefined && ![1,2,3].includes(data.version)) fail()
    const ids = new Set()
    for (const d of data.devices) {
      if (!d || typeof d.id !== 'string' || ids.has(d.id) || typeof d.name !== 'string' || !d.name.trim() || d.name.length > 80 || !Number.isSafeInteger(d.revision) || !Array.isArray(d.apis) || (!d.apis.length && supportsZeroScope() !== true) || !d.apis.every(x => typeof x === 'string')) fail()
      if (d.tokens === undefined) {
        if (!validDigest(d.digest) || d.tokenCreatedAt !== undefined && !validConnectedAt(d.tokenCreatedAt)) fail()
      } else if (supportsTokens() !== true || d.digest !== undefined || d.tokenCreatedAt !== undefined ||
        !Array.isArray(d.tokens) || d.tokens.length > 32 ||
        d.tokens.some(t => !t || typeof t.id !== 'string' || !tokenId.test(t.id) || !validDigest(t.digest) ||
          t.createdAt !== undefined && !validConnectedAt(t.createdAt) || Object.keys(t).some(key => !['id','digest','createdAt'].includes(key))) ||
        new Set(d.tokens.map(t => t.id)).size !== d.tokens.length || new Set(d.tokens.map(t => t.digest)).size !== d.tokens.length) fail()
      if (d.category !== undefined && !['iphone','ipad','android','windows','macos','linux','unknown'].includes(d.category)) fail()
      if (d.paused !== undefined && typeof d.paused !== 'boolean' || data.version === 1 && d.paused !== undefined || data.version >= 2 && typeof d.paused !== 'boolean') fail()
      ids.add(d.id)
    }
    return structuredClone(data)
  }
  function scopes(values) {
    const known = allowedApis()
    if (!Array.isArray(known) || !Array.isArray(values) || !values.length || values.length > 100 || new Set(values).size !== values.length || values.some(x => typeof x !== 'string' || x === '*' || !known.includes(x))) fail()
    return [...values].sort()
  }
  return Object.freeze({
    /** Host MUST call when storage ownership/session is lost or an external writer changes grants. */
    invalidate,
    async acquire(token, api) {
      if (!validToken(token) || typeof api !== 'string' || leases.size >= 256) fail()
      const digest = hash(token), initialEpoch = epoch
      try {
        const data = await read()
        const record = data.devices.find(d => d.paused !== true && credentialMatches(d, digest) && d.apis.includes(api))
        const permitted = () => { const known = allowedApis(); return Array.isArray(known) && known.includes(api) }
        if (!record || epoch !== initialEpoch || leases.size >= 256 || !permitted()) fail()
        let live = true, lease
        const check = () => {
          try { if (!live || disabled || epoch !== initialEpoch || !permitted()) fail(); return true }
          catch(error) { lease?.dispose(); throw error }
        }
        lease = Object.freeze({
          check,
          async refresh() {
            check()
            try {
              const latest = await read()
              check()
              const next = latest.devices.find(d => d.paused !== true && d.id === record.id && d.revision === record.revision && credentialMatches(d, digest) && d.apis.includes(api))
              if (!next) fail()
              return true
            } catch (error) { lease.dispose(); throw error }
          },
          dispose() { live = false; digest.fill(0); leases.delete(lease) }
        })
        leases.add(lease)
        return lease
      } catch(error) { digest.fill(0); throw error }
    },
    async list() {
      const data = await read()
      return {revision: String(data.revision), devices: data.devices.map(d => ({
        id: d.id, name: d.name, category: d.category ?? 'unknown', ...(validConnectedAt(d.connectedAt) ? {connectedAt: d.connectedAt} : {}),
        apis: [...d.apis], paused: d.paused === true, revision: String(d.revision),
        ...(supportsTokens() === true ? {tokens: (d.tokens ?? [{id: d.id, createdAt: d.tokenCreatedAt}]).map(({id, createdAt}) =>
          ({id, ...(createdAt === undefined ? {} : {createdAt})}))} : {})
      }))}
    },
    /** Called for every HTTPS request and again after awaits. Never cache positive grants. */
    async authorize(token, api) { if (!validToken(token) || typeof api !== 'string') return false; try { const digest = hash(token); const data = await read(); return data.devices.some(d => d.paused !== true && credentialMatches(d, digest) && d.apis.includes(api) && allowedApis().includes(api)) } catch { return false } },
    async change(action, request) {
      if (busy || disabled || !['create', 'rotate', 'revoke', 'rename', 'scopes', 'pause', 'resume'].includes(action)) fail()
      busy = true
      try {
        const initialEpoch = epoch
        const data = await read(), record = data.devices.find(d => d.id === request.id)
        if (data.version === 3 || data.devices.some(d => d.tokens !== undefined)) fail()
        if (epoch !== initialEpoch) fail()
        if (action === 'create' ? request.revision !== String(data.revision) : !record || request.revision !== String(record.revision)) fail()
        if (action === 'pause' && record.paused === true || action === 'resume' && record.paused !== true) fail()
        const name = ['create', 'rename'].includes(action) ? String(request.name ?? '').trim() : record.name
        if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) fail()
        if (action === 'scopes' && (Object.keys(request).length !== 4 || Object.keys(request).some(key => !['id','apis','revision','operationId'].includes(key)))) fail()
        if (['pause','resume'].includes(action) && (Object.keys(request).length !== 3 || Object.keys(request).some(key => !['id','revision','operationId'].includes(key)))) fail()
        const apis = ['create', 'scopes'].includes(action) ? scopes(request.apis) : [...record.apis]
        if (action === 'create' && data.devices.length >= 100) fail()
        // A deny/cancel must not mutate, generate a token or open a new listener.
        const accepted = await confirm(Object.freeze({ action, name, apis: [...apis], ...(['scopes','pause','resume'].includes(action) ? {id:record.id} : {}), ...(action === 'scopes' ? {oldApis:[...record.apis]} : {}) }))
        if (epoch !== initialEpoch) fail()
        if (accepted !== true) return { cancelled: true }
        const latest = await read(); if (epoch !== initialEpoch || latest.revision !== data.revision) fail()
        if (action === 'scopes') scopes(apis)
        let token
        if (action === 'pause' && data.version !== 2) { data.version = 2; for (const device of data.devices) device.paused = false }
        if (action === 'rename') { record.name = name; record.revision++ }
        else if (action === 'scopes') { record.apis = apis; record.revision++ }
        else if (['pause','resume'].includes(action)) { record.paused = action === 'pause'; record.revision++ }
        else if (action === 'revoke') data.devices = data.devices.filter(d => d.id !== record.id)
        else { token = randomBytes(32).toString('base64url'); const next = { id: record?.id ?? randomUUID(), name, ...(record?.category ? { category: record.category } : {}), ...(data.version === 2 || record?.paused !== undefined ? {paused:record?.paused === true} : {}), ...(!record ? { connectedAt: Date.now() } : validConnectedAt(record.connectedAt) ? { connectedAt: record.connectedAt } : {}), apis, digest: hash(token).toString('hex'), revision: (record?.revision ?? 0) + 1 }; data.devices = [...data.devices.filter(d => d.id !== next.id), next] }
        data.revision++
        // An uncertain persistence result disables this instance until Host reloads verified storage.
        invalidate()
        try { await save(data, latest.revision) } catch { disabled = true; invalidate(); fail() }
        invalidate()
        if (token) { try { await deliverSecret({ name, token }) } catch { throw new Error('API_DEVICE_SECRET_DELIVERY_FAILED_ROTATE_REQUIRED') } }
        return { cancelled: false }
      } finally { busy = false }
    }
  })
}
