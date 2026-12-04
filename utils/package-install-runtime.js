// Internal authenticated Host coordination; never exposed to scripts or HTTP.
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {AsyncLocalStorage} from 'node:async_hooks'
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
const hash = value => value === null || typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value)
const reject = () => { throw Object.assign(new Error('Package installation runtime barrier is unavailable'), {code:'PRODUCTION_BRIDGE_UNAVAILABLE'}) }
export function createPackageInstallRuntime({plan, freeze, drain, stop, resume, refresh, generation, data}) {
  let active
  let policyMutations=0
  const policyRefresh=new AsyncLocalStorage()
  const refreshMutations=new Set(['observeIdentities','reconcileScriptIdentities','observeScriptSourceInventory'])
  let invalidation=Promise.resolve()
  const completed=new Map()
  function matches(payload) { return active && active.id === payload.installationId && active.token === payload.token && active.generation === generation() }
  return Object.freeze({
    get held() { return !!active },
    get policyRefreshActive() { return policyRefresh.getStore()===true },
    async withPolicyMutation(operation,callback) {
      if(active && !(active.phase==='completing' && policyRefresh.getStore()===true && refreshMutations.has(operation))) throw Object.assign(new Error('Package installation freezes configuration and identity changes'),{code:'PACKAGE_INSTALL_BUSY',hostRejected:true})
      policyMutations++
      try { return await callback() } finally { policyMutations-- }
    },
    capabilities() {
      return {version:1,atomicReload:true,sessionRecovery:true,...(data ? {redisData:1,packageDataSqliteRecovery:true} : {}),...(active ? {pending:{installationId:active.id,...structuredClone(active.payload),recoveryRequired:active.expired===true}} : {})}
    },
    expire() { if(active) active.expired = true },
    trackInvalidation(work) { invalidation=Promise.resolve(work) },
    validate(payload) { if(!matches(payload) || active.expired || active.phase !== 'held') reject(); return {installationId:active.id,quiescenceAcknowledged:true} },
    async begin(payload) {
      if(policyMutations) throw Object.assign(new Error('A protected configuration mutation is still in flight'),{code:'PACKAGE_INSTALL_BUSY'})
      if(typeof payload.installationId !== 'string' || !/^[a-f0-9]{32}$/i.test(payload.installationId) || !uuid(payload.libraryId) || typeof payload.destinationRoot !== 'string' || !path.isAbsolute(payload.destinationRoot) || !Array.isArray(payload.files) || !payload.files.length || payload.files.length > 1024 || payload.files.some(file => typeof file !== 'string' || !file || file.length > 1024 || /[\\:\x00-\x1f]/.test(file) || path.posix.isAbsolute(file) || file.split('/').some(part=>!part || part === '.' || part === '..'))) reject()
      if(Object.hasOwn(payload,'receiptSha256') && !hash(payload.receiptSha256) || Object.hasOwn(payload,'beforeHashes') && (!payload.beforeHashes || typeof payload.beforeHashes !== 'object' || Array.isArray(payload.beforeHashes) || Object.keys(payload.beforeHashes).length !== new Set(payload.files).size || Object.keys(payload.beforeHashes).some(file=>!payload.files.includes(file) || !hash(payload.beforeHashes[file])))) reject()
      const hasData=Object.hasOwn(payload,'dataToken')
      if(hasData && (!data || !uuid(payload.dataToken) || typeof payload.dataDigest!=='string' || !hash(payload.dataDigest) || typeof payload.overwriteData!=='boolean') || !hasData && (Object.hasOwn(payload,'dataDigest') || Object.hasOwn(payload,'overwriteData'))) reject()
      if([...completed.values()].some(item=>item.installationId===payload.installationId)) reject()
      const signature = JSON.stringify([payload.receiptSha256,payload.beforeHashes && [...Object.keys(payload.beforeHashes)].sort().map(file=>[file,payload.beforeHashes[file]]),payload.libraryId.toLowerCase(),path.resolve(payload.destinationRoot).toLowerCase(),[...new Set(payload.files)].sort(),payload.dataDigest,payload.overwriteData])
      if(active) {
        // Recovery is authorized only after Host has verified its durable source/receipt transaction.
        if(active.id !== payload.installationId || active.signature !== signature) reject()
        if(active.phase==='preparing' && !active.expired && active.generation===generation() && active.preparation) return active.preparation
        if(active.phase!=='held') reject()
        if(active.generation !== generation() || active.expired) {active.refreshed=false;active.plan.socketStarted=false;active.token=randomUUID()}
        active.generation = generation(); active.expired = false
        return {installationId:active.id,token:active.token,quiescenceAcknowledged:true,affectedFiles:active.plan.existingFeatures || active.plan.features}
      }
      const preparationGeneration=generation()
      const dataPlan=hasData ? data.hold(payload) : undefined
      let selected
      try {
        selected=plan({...payload,...(dataPlan ? {dataOwners:[...new Set(dataPlan.records.map(record=>record.scriptId))]} : {})})
      } catch(error) {
        if(dataPlan && preparationGeneration===generation()) data.discard(dataPlan,payload.installationId)
        throw error
      }
      active = {payload:{libraryId:payload.libraryId,destinationRoot:payload.destinationRoot,files:[...payload.files],...(Object.hasOwn(payload,'receiptSha256')?{receiptSha256:payload.receiptSha256}:{}),...(payload.beforeHashes?{beforeHashes:{...payload.beforeHashes}}:{}),...(hasData ? {dataToken:payload.dataToken,dataDigest:payload.dataDigest,overwriteData:payload.overwriteData} : {})},id:payload.installationId,signature,token:randomUUID(),generation:generation(),phase:'preparing',plan:selected,dataPlan,stopped:[]}
      const current = active
      const work=(async()=>{
        try {
          freeze(selected)
          await drain(selected)
          if(current.expired || current.generation !== generation()) reject()
          await stop(selected,current.stopped)
          if(current.expired || current.generation !== generation()) reject()
          current.phase = 'held'
          return {installationId:current.id,token:current.token,quiescenceAcknowledged:true,affectedFiles:selected.existingFeatures || selected.features}
        } catch(error) {
          if(!current.expired && current.generation === generation()) {
            try {
              try { if(current.dataPlan) data.discard(current.dataPlan,current.id) }
              finally { await resume(selected,false,current.stopped) }
            } finally { freeze(null); active = undefined }
          } else current.phase = 'held'
          throw error
        } finally {current.preparation=undefined}
      })()
      current.preparation=work
      return work
    },
    async complete(payload) {
      const key=JSON.stringify([payload.installationId,payload.token,generation(),payload.committed])
      if(completed.has(key)) return structuredClone(completed.get(key))
      if(!matches(payload) || active.expired || typeof payload.committed !== 'boolean') reject()
      if(active.completion) { if(active.completingCommit!==payload.committed)reject();return active.completion }
      if(active.phase !== 'held') reject()
      const current = active
      current.phase = 'completing';current.completingCommit=payload.committed
      const work=(async()=>{
        let reloadAttempted=false
        try {
          await invalidation
          if(current.expired || current.generation !== generation()) reject()
          if(!payload.committed && current.dataPlan) data.discard(current.dataPlan,current.id)
          if(payload.committed && current.dataPlan && !current.dataResult) current.dataResult=data.apply(current.dataPlan,current.id)
          if(payload.committed && !current.refreshed) { reloadAttempted=true;await policyRefresh.run(true,()=>refresh(current.plan)); current.refreshed = true }
          if(current.expired || current.generation !== generation()) reject()
          reloadAttempted=true
          const resumed = await resume(current.plan,payload.committed,current.stopped)
          const warnings=Array.isArray(resumed)?resumed:resumed?.warnings || []
          const reloadFailed=!Array.isArray(resumed) && resumed?.reloadFailed===true
          if(current.expired || current.generation !== generation()) reject()
          const result={installationId:current.id,reloaded:payload.committed && !reloadFailed,reloadFailed,affectedFiles:current.plan.features,warnings:[...new Set(warnings || [])].slice(0,32).map(value=>String(value).slice(0,300)),...(current.dataResult ? {data:current.dataResult} : {})}
          completed.set(key,structuredClone(result))
          while(completed.size>32)completed.delete(completed.keys().next().value)
          freeze(null); active = undefined
          return result
        } catch(error) {
          current.phase='held'
          if(payload.committed && reloadAttempted && !current.expired && current.generation===generation()) throw Object.assign(new Error('Package source was committed but runtime reload failed'),{code:'PACKAGE_RELOAD_FAILED'})
          throw error
        }
        finally { current.completion=undefined }
      })()
      current.completion=work
      return work
    }
  })
}
