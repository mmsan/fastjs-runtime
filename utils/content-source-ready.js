/** Scheduling hints only; registration still requires a fresh authenticated Host lease. */
let nodeReady = false, hostSession
const waiters = new Set()
function drain() { for(const waiter of [...waiters]) waiter.check() }
export function markContentNodeReady() {
  nodeReady = true
  drain()
}
export function resetContentHostReady() {
  hostSession = undefined
  for(const waiter of [...waiters]) waiter.cancel(new Error('Content startup host session changed'))
}
export function markContentHostReady(ready, session) {
  if(ready === true && typeof session === 'string' && session) { hostSession = session; drain() }
}
export function waitContentSourceReady(signal, session) {
  return new Promise((resolve, reject) => {
    const waiter = {check() { if(nodeReady && hostSession === session) finish() }, cancel: error => finish(error)}
    function finish(error) { waiters.delete(waiter); signal.removeEventListener('abort', abort); error ? reject(error) : resolve() }
    function abort() { finish(signal.reason || new Error('Content startup cancelled')) }
    if(signal.aborted) return abort()
    waiters.add(waiter); signal.addEventListener('abort', abort, {once: true}); waiter.check()
  })
}
