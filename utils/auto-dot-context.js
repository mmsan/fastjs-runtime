import {AsyncLocalStorage} from 'node:async_hooks'

const autoDotContext = new AsyncLocalStorage()

export function currentAutoDotToken() { return autoDotContext.getStore()?.token }
export function withAutoDotExecution(token, action) {
  const valid = typeof token === 'string' && /^[1-9][0-9]{0,18}$/.test(token)
  return autoDotContext.run(valid ? {token, pending: new Set()} : undefined, action)
}
export function trackAutoDotWork(work) {
  const scope = autoDotContext.getStore()
  if(scope) {
    const pending = Promise.resolve(work)
    scope.pending.add(pending)
    pending.then(() => scope.pending.delete(pending), () => { scope.failed = true; scope.pending.delete(pending) })
  }
  return work
}
export async function drainAutoDotWork() {
  const scope = autoDotContext.getStore()
  if(!scope) return
  while(scope.pending.size) await Promise.all([...scope.pending])
  if(scope.failed) throw new Error('Input delivery failed')
}


