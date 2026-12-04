import {createHash} from 'node:crypto'

const unavailable = () => new Error('API_TLS_PIPE_UNAVAILABLE')
const shape = (o, fields) => Object.keys(o).length === fields.length && fields.every(k => Object.hasOwn(o, k))
/** Private bootstrap consumer. No secret-returning getter; no file, RPC or log operations. */
export function createApiTlsPipeConsumer({install, now = Date.now, schedule = setTimeout, cancel = clearTimeout}) {
  let connection, pending, nextId = 0, epoch = -1, leaseUntil = 0, currentHash, dispose, expiry, refreshTimer, stopped = false, paused = false, generation = 0
  const disable = () => {
    generation++; leaseUntil = 0; currentHash = undefined
    cancel(expiry); expiry = undefined
    const old = dispose; dispose = undefined
    try {old?.()} catch {}
  }
  const request = () => {
    if(stopped || paused || !connection || pending) return
    if(nextId >= 1000000000) {disconnect();return}
    const id = ++nextId, owner = connection
    const timer = schedule(() => {
      if(pending?.id === id) {disconnect();owner.close()}
    }, 5000)
    timer?.unref?.()
    pending = {id, timer, owner}
    try {owner.send({version: 1, type: 'apiTlsRequest', id})} catch {disconnect();owner.close()}
  }
  const disconnect = () => {
    connection = undefined; epoch = -1
    cancel(pending?.timer); pending = undefined
    cancel(refreshTimer); refreshTimer = undefined
    disable()
  }
  const later = () => {
    cancel(refreshTimer)
    refreshTimer = schedule(request, 4000); refreshTimer?.unref?.()
  }
  function accept(reply, owner) {
    if(!['apiTlsMaterial', 'apiTlsUnavailable', 'apiTlsInvalidate'].includes(reply?.type)) return false
    let key
    try {
      if(owner !== connection || stopped || reply.version !== 1 || !Number.isSafeInteger(reply.epoch) || reply.epoch < 0) throw unavailable()
      if(reply.type === 'apiTlsInvalidate') {
        if(!shape(reply, ['version','type','epoch'])) throw unavailable()
        if(reply.epoch > epoch) {epoch = reply.epoch;disable()}
        // An earlier in-flight reply is discarded; poll after its completion.
        if(!pending) request()
        return true
      }
      if(!pending || pending.owner !== owner || reply.id !== pending.id) throw unavailable()
      cancel(pending.timer); pending = undefined
      if(paused) {disable();return true}
      if(reply.epoch < epoch) {disable();later();return true}
      if(reply.epoch > epoch) {epoch = reply.epoch;disable()}
      if(reply.type === 'apiTlsUnavailable') {
        if(!shape(reply, ['version','type','id','epoch'])) throw unavailable()
        disable();later();return true
      }
      if(!shape(reply, ['version','type','id','epoch','leaseMs','address','cert','key','ca']) || reply.leaseMs !== 10000 ||
        typeof reply.ca !== 'string' || reply.ca.length > 8192 ||
        typeof reply.cert !== 'string' || reply.cert.length > 8192 || typeof reply.key !== 'string' || reply.key.length > 8192 ||
        typeof reply.address !== 'string' || reply.address.length > 64) throw unavailable()
      key = Buffer.from(reply.key, 'ascii')
      const cert = Buffer.from(reply.cert, 'ascii'), ca = Buffer.from(reply.ca, 'ascii')
      const hash = createHash('sha256').update(cert).update(ca).update(key).update(reply.address).digest('hex')
      if(now() >= leaseUntil) disable()
      leaseUntil = now() + reply.leaseMs
      if(hash !== currentHash) {
        disable(); leaseUntil = now() + reply.leaseMs
        const admitted = connection, activeGeneration = generation
        const assertOwner = () => {
          if(stopped || connection !== admitted || generation !== activeGeneration || now() >= leaseUntil) throw unavailable()
        }
        let result
        try {result = install({cert, key, ca, address: reply.address}, assertOwner)}
        catch {disable();later();return true}
        // Async installation could install stale keys after disconnect: deliberately disallowed.
        if(typeof result !== 'function') throw unavailable()
        dispose = result;currentHash = hash;assertOwner()
      }
      cancel(expiry)
      expiry = schedule(disable, reply.leaseMs);expiry?.unref?.()
      later();return true
    } catch {disconnect();owner?.close();return true}
    finally {key?.fill(0);if(reply && Object.hasOwn(reply,'key')) reply.key = undefined}
  }
  return Object.freeze({
    connect(owner) {disconnect();if(stopped)return;connection=owner;request()},
    accept, disconnect, refresh() {paused=false;request()},
    revoke() {paused=true;cancel(refreshTimer);disable()},
    stop() {stopped=true;disconnect()}
  })
}

/** Ties the native CA hold to the admitted socket independently of TLS consumer refresh or disposal. */
export function createApiCaHoldChannel(acquire, schedule=setTimeout, cancel=clearTimeout) {
  let owner, held
  const release=()=>{
    if(!held) return
    const previous=held;held=undefined;cancel(previous.timer);previous.release()
  }
  return Object.freeze({
    connect(current) {release();owner=current},
    disconnect(current) {if(owner===current){owner=undefined;release()}},
    accept(frame,current) {
      if(frame?.type!=='apiCaHold' && frame?.type!=='apiCaRelease') return false
      if(!owner || current!==owner) return true
      try {
        if(!shape(frame,['version','type','id']) || frame.version!==1 || typeof frame.id!=='string' ||
            !/^[a-f0-9]{32}$/.test(frame.id)) throw unavailable()
        if(frame.type==='apiCaRelease') {
          if(held?.id===frame.id) release()
        } else {
          const unlock=held ? undefined : acquire?.()
          if(unlock) {
            const timer=schedule(()=>{if(held?.id===frame.id && owner===current)current.close()},95000)
            timer?.unref?.()
            held={id:frame.id,release:unlock,timer}
          }
          owner.send({version:1,type:'apiCaHeld',id:frame.id,held:!!unlock})
        }
      } catch {current.close()}
      return true
    }
  })
}
