/** Fixed Host backup operations. Only the selected directory is exposed for display; no backup file path, password, key, or stored secret. */
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {ConfigError,invariant} from './errors.js'
import {DEFAULT_BACKUP_RETENTION,secretField,fieldEvidence,sameIdentity,identityKey,recordFromRow,validateBackupDocument,planBackupRestore,reconcileRecord,INACTIVE_RETENTION_MS} from './backup-policy.js'
const clone=value=>structuredClone(value)
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const keys=(value,allowed)=>object(value)&&Object.keys(value).every(key=>allowed.includes(key))
const states=new Set(['ready','setup-required','unlock-required','recovery-required','unavailable'])
const statusErrors={BACKUP_RESTORE_RECOVERY_REQUIRED:'BACKUP_RESTORE_RECOVERY_REQUIRED',BACKUP_RESTORE_PENDING:'BACKUP_RESTORE_PENDING',BACKUP_DATA_INVALID:'BACKUP_INVALID',BACKUP_CUSTODY_INVALID:'BACKUP_INVALID',BACKUP_STORAGE_UNAVAILABLE:'BACKUP_WRITE_FAILED',BACKUP_PUBLISH_FAILED:'BACKUP_WRITE_FAILED',BACKUP_STATE_CHANGED:'BACKUP_WRITE_FAILED',BACKUP_NOT_CONFIGURED:'BACKUP_SETUP_REQUIRED',IDENTITY_SCAN_INCOMPLETE:'BACKUP_INVALID',TRUST_REVIEW_PENDING:'BACKUP_INVALID',COMMIT_OUTCOME_UNKNOWN:'COMMIT_OUTCOME_UNKNOWN',BACKUP_WRITE_FAILED:'BACKUP_WRITE_FAILED',BACKUP_INVALID:'BACKUP_INVALID',BACKUP_RECONCILE_FAILED:'BACKUP_RECONCILE_FAILED',BACKUP_UNLOCK_REQUIRED:'BACKUP_UNLOCK_REQUIRED',BACKUP_SETUP_REQUIRED:'BACKUP_SETUP_REQUIRED',REVISION_CONFLICT:'BACKUP_RECONCILE_FAILED'}
const retryableBackupReads=new Set(['BACKUP_STATUS_READ_FAILED','CONFIGURATION_NOT_READY','PRODUCTION_BRIDGE_UNAVAILABLE','REVISION_CONFLICT'])
const failure=error=>['BACKUP_UNLOCK_REQUIRED','BACKUP_SETUP_REQUIRED','BACKUP_INVALID','REVISION_CONFLICT','HOST_SESSION_EXPIRED','COMMIT_OUTCOME_UNKNOWN','BACKUP_RESTORE_RECOVERY_REQUIRED','BACKUP_RESTORE_PENDING'].includes(error?.code)?error.code:'BACKUP_WRITE_FAILED'
const unavailable=()=>({format:1,state:'unavailable',directorySelected:false,pending:false,defaultRetention:10})
export class BackupCoordinator {
 constructor({service,repository,host,call,refresh,coalesceMs=300,now=Date.now}){Object.assign(this,{service,repository,host,call,refresh,coalesceMs,now});this.previews=new Map();this.lastStatus=unavailable();this.lastError=null;this.disposed=false;this.running=null;this.retryDelay=1000}
 available(){return this.host.capabilities?.backup===true&&this.host.connected!==false&&!this.disposed}
 checkContext(context){this.host.assertMutationAllowed?.();context.assertAuthorized?.();this.service.assertGeneration(this.host.generation);invariant(Number.isSafeInteger(context.authorizationExpiresAt)&&context.authorizationExpiresAt>this.now(),'HOST_SESSION_EXPIRED','Reopen configuration before continuing.',401)}
 hasRestoreBarrier(){return this.host.hasPendingRestore?.()===true||[...this.previews.values()].some(item=>['retryable','unknown'].includes(item.state))}
 async status(){
  if(!this.available())return unavailable()
  const started=Date.now(),diagnostics=process.env.FAST_CONFIG_BACKUP_DIAGNOSTICS==='1'
  let category='transport',code='BACKUP_STATUS_READ_FAILED'
  const log=stage=>{try{console.warn(`BACKUP-STATUS stage=${stage};code=${stage==='begin'?'PENDING':code};category=${category};elapsedMs=${Math.min(60000,Math.max(0,Date.now()-started))}`)}catch{}}
  if(diagnostics)log('begin')
  try {
   let result
   try{result=await this.call('backupStatus')}catch(error){
    if(['HOST_SESSION_EXPIRED','SESSION_EXPIRED','GENERATION_CHANGED'].includes(error?.code)){category='session';code='HOST_SESSION_EXPIRED';throw error}
    throw new ConfigError('BACKUP_STATUS_READ_FAILED','Could not read backup status.',503)
   }
   category='validation'
   invariant(keys(result,['format','state','masterPasswordConfigured','directorySelected','directoryPath','pending','pendingSnapshot','defaultRetention','lastError'])&&result.format===1&&states.has(result.state)&&typeof result.directorySelected==='boolean'&&typeof result.pending==='boolean'&&result.defaultRetention===10,'BACKUP_STATUS_READ_FAILED','Invalid backup status.',503)
   invariant(result.directoryPath===undefined||(result.directorySelected&&typeof result.directoryPath==='string'&&result.directoryPath.length>0&&result.directoryPath.length<=32000&&!/[\u0000-\u001f\u007f-\u009f]/.test(result.directoryPath)),'BACKUP_STATUS_READ_FAILED','Invalid backup directory metadata.',503)
   invariant(result.lastError==null||typeof result.lastError==='string'&&Object.hasOwn(statusErrors,result.lastError),'BACKUP_STATUS_READ_FAILED','Invalid backup status error.',503)
   if(result.masterPasswordConfigured!=null)invariant(typeof result.masterPasswordConfigured==='boolean','BACKUP_STATUS_READ_FAILED','Invalid master password metadata.',503)
   if(result.lastError){
    category='publisher';code=result.lastError
    if(code==='COMMIT_OUTCOME_UNKNOWN')throw new ConfigError(code,'The backup outcome remains unknown.',503)
    log('error')
   }
   const configured=result.directorySelected&&result.state==='ready'
   if(!configured)this.lastError=null
   const error=(result.lastError?statusErrors[result.lastError]:null)||(configured?this.lastError:null)
   this.lastStatus={format:1,state:result.state,...(typeof result.masterPasswordConfigured==='boolean'?{masterPasswordConfigured:result.masterPasswordConfigured}:{}),directorySelected:result.directorySelected,...(result.directoryPath!==undefined?{directoryPath:result.directoryPath}:{}),pending:configured&&result.pending,defaultRetention:10,...(error?{lastError:error}:{}),...(configured&&this.rotationWarning?{rotationWarning:true}:{})}
   if(diagnostics){category='success';code='OK';log('end')}
   return clone(this.lastStatus)
  }catch(error){log('error');throw error}
 }
 async stageDirectory(context){
  this.checkContext(context);invariant(this.available()&&this.host.capabilities?.backupDirectoryDraft===true,'BACKUP_DIRECTORY_UNAVAILABLE','This Host does not support saving a directory draft.',503)
  const generation=this.host.generation,result=await this.call('stageBackupDirectory',{authorizationExpiresAt:context.authorizationExpiresAt})
  this.service.assertGeneration(generation);context.assertAuthorized?.()
  invariant(keys(result,['cancelled','directoryDraftId','directoryPath'])&&typeof result.cancelled==='boolean'&&(result.cancelled||typeof result.directoryDraftId==='string'&&/^[0-9a-f-]{36}$/.test(result.directoryDraftId)&&typeof result.directoryPath==='string'&&result.directoryPath.length>0&&result.directoryPath.length<=32000&&!/[\u0000-\u001f\u007f-\u009f]/.test(result.directoryPath)),'BACKUP_INVALID','Invalid backup directory draft.',503)
  return result
 }
 async saveSettings(directoryDraftId,context){
  this.checkContext(context);invariant(this.available()&&this.host.capabilities?.backupDirectoryDraft===true,'BACKUP_DIRECTORY_UNAVAILABLE','This Host does not support saving a directory draft.',503)
  invariant(typeof directoryDraftId==='string'&&/^[0-9a-f-]{36}$/.test(directoryDraftId),'BACKUP_INVALID','Invalid directory draft.',400)
  const generation=this.host.generation,result=await this.call('saveBackupDirectory',{directoryDraftId,authorizationExpiresAt:context.authorizationExpiresAt})
  this.service.assertGeneration(generation);context.assertAuthorized?.();invariant(keys(result,['saved'])&&result.saved===true,'BACKUP_INVALID','Invalid settings acknowledgement.',503)
  this.lastError=null;this.rotationWarning=false
  const status=await this.status();this.service.emit('change',{type:'backup-status',status})
  // Saving directory settings does not enqueue a backup; existing automatic tasks keep their own schedule.
  return {saved:true,status}
 }
 async chooseDirectory(context){this.checkContext(context);invariant(this.available(),'BACKUP_UNAVAILABLE','The fixed backup bridge is unavailable.',503);const generation=this.host.generation;const result=await this.call('chooseBackupDirectory',{authorizationExpiresAt:context.authorizationExpiresAt});this.service.assertGeneration(generation);context.assertAuthorized?.();invariant(keys(result,['cancelled','directorySelected'])&&typeof result.cancelled==='boolean'&&(result.cancelled||typeof result.directorySelected==='boolean'),'BACKUP_INVALID','Invalid directory selection.',503);const status=await this.status();if(!result.cancelled)this.schedule();return {...result,directorySelected:status.directorySelected,status}}
 async unlock(context){this.checkContext(context);invariant(this.available(),'BACKUP_UNAVAILABLE','The fixed backup bridge is unavailable.',503);const generation=this.host.generation;const result=await this.call('openRecoverySetup',{authorizationExpiresAt:context.authorizationExpiresAt});this.service.assertGeneration(generation);context.assertAuthorized?.();invariant(keys(result,['cancelled','state'])&&typeof result.cancelled==='boolean'&&states.has(result.state),'BACKUP_INVALID','Invalid native recovery result.',503);const status=await this.status();if(!result.cancelled)this.schedule();return {...result,status}}
 async managePassword(context){this.checkContext(context);invariant(this.available()&&this.host.capabilities?.backupPasswordManagement===true,'BACKUP_UNAVAILABLE','The fixed backup bridge is unavailable.',503);const generation=this.host.generation;const result=await this.call('manageRecoveryPassword',{authorizationExpiresAt:context.authorizationExpiresAt});this.service.assertGeneration(generation);context.assertAuthorized?.();invariant(keys(result,['cancelled','state'])&&typeof result.cancelled==='boolean'&&states.has(result.state),'BACKUP_INVALID','Invalid native recovery result.',503);const status=await this.status();if(!result.cancelled)this.schedule();return {...result,status}}
 document(){
  const records=this.repository.rows().map(row=>recordFromRow(row,this.service.inventory.get(row.id),this.repository)),ids=new Set(records.map(identityKey))
  // Retained identities never overwrite a live identity. Host custody retains unmatched secret records separately.
  for(const record of this.repository.retainedRecords||[])if(!ids.has(identityKey(record))){records.push(clone(record));ids.add(identityKey(record))}
  records.sort((a,b)=>identityKey(a).localeCompare(identityKey(b)))
  return validateBackupDocument({format:1,records})
 }
 /** Queues a fresh automatic attempt for the current Host generation. */
 queueFlush(delay,generation){
  clearTimeout(this.timer)
  this.timer=setTimeout(()=>{
   this.timer=null
   if(this.host.generation===generation)void this.flush().catch(()=>{})
  },delay)
  this.timer.unref?.()
 }
 /** Retries with backoff unless fresh work is already scheduled or the Host session changed. */
 retryFlush(generation){
  if(this.timer||!this.available()||this.hasRestoreBarrier()||this.host.generation!==generation)return
  this.queueFlush(this.retryDelay,generation)
  this.retryDelay=Math.min(this.retryDelay*2,300000)
 }
 schedule(){
  if(!this.available()||this.hasRestoreBarrier()||this.lastStatus.state!=='ready'||!this.lastStatus.directorySelected)return
  this.lastStatus={...this.lastStatus,pending:true}
  this.service.emit('change',{type:'backup-status',status:clone(this.lastStatus)})
  this.queueFlush(this.coalesceMs,this.host.generation)
 }
 async resume(){if(!this.available())return;try{const status=await this.status();if(status.pending)this.schedule()}catch{}}
 async flush(context){
  if(context)this.checkContext(context)
  invariant(!this.hasRestoreBarrier(),'BACKUP_RESTORE_PENDING','Resolve the pending restoration first.',409)
  invariant(this.available(),'BACKUP_UNAVAILABLE','The fixed backup bridge is unavailable.',503)
  const generation=this.host.generation
  if(this.running){await this.running;const state=await this.status();if(!state.pending)return state}
  clearTimeout(this.timer);this.timer=null
  this.running=(async()=>{
   let attempted=false
   try {
    const state=await this.status()
    if(!state.pending&&!context){
     // Host publication can finish before this timer; converge the previously emitted pending state.
     this.retryDelay=1000
     this.service.emit('change',{type:'backup-status',status:state})
     return {...state,saved:false}
    }
    invariant(state.state==='ready'&&state.directorySelected,!state.directorySelected||state.state==='setup-required'?'BACKUP_SETUP_REQUIRED':state.state==='unlock-required'?'BACKUP_UNLOCK_REQUIRED':state.state==='recovery-required'?'BACKUP_RESTORE_RECOVERY_REQUIRED':'BACKUP_UNAVAILABLE','Select a directory and unlock through the native recovery window.',503)
    // Refresh reads current committed state; never replays a failed/unknown configuration save.
    await this.refresh?.()
    invariant(this.available()&&this.host.generation===generation,'HOST_SESSION_EXPIRED','The Host session changed.',401)
    invariant(!this.hasRestoreBarrier(),'BACKUP_RESTORE_PENDING','Resolve the pending restoration first.',409)
    if(context)this.checkContext(context)
    const snapshot=this.repository.snapshot,document=this.document()
    attempted=true
    const result=await this.call('sealBackupSnapshot',{expectedSnapshot:snapshot,document,keepCount:DEFAULT_BACKUP_RETENTION,...(context&&this.host.capabilities?.backupDirectoryDraft===true?{force:true,authorizationExpiresAt:context.authorizationExpiresAt}:{})})
    invariant(keys(result,['saved','snapshot','backupId','rotationWarning'])&&typeof result.saved==='boolean'&&(result.rotationWarning===undefined||typeof result.rotationWarning==='boolean')&&result.snapshot===snapshot&&(result.backupId===undefined||typeof result.backupId==='string'&&result.backupId.length<=100),'BACKUP_INVALID','Invalid backup acknowledgement.',503)
    this.lastError=null;this.retryDelay=1000;this.rotationWarning=result.rotationWarning===true
    const status=await this.status();this.service.emit('change',{type:'backup-status',status});if(status.pending)this.schedule()
    return {...status,saved:result.saved}
   }catch(error){
    if(!attempted){
     if(!context&&retryableBackupReads.has(error?.code))this.retryFlush(generation)
     throw error
    }
    this.lastError=failure(error)
    this.service.emit('change',{type:'backup-status',status:{...this.lastStatus,pending:true,lastError:this.lastError}})
    if(['BACKUP_WRITE_FAILED','REVISION_CONFLICT'].includes(this.lastError))this.retryFlush(generation)
    if(this.lastError==='BACKUP_WRITE_FAILED'&&error?.code!=='BACKUP_WRITE_FAILED')throw new ConfigError('BACKUP_WRITE_FAILED','Could not write the encrypted backup. Check the selected directory.',503)
    throw error
   }
  })().finally(()=>{this.running=null})
  return this.running
 }
 async reconcile(observation){
  if(!this.available()||!observation?.confirmed||this.reconciling||this.service.mutationActive||this.hasRestoreBarrier())return
  this.reconciling=true
  try {
   const plans=[],retainedSecretSelections=[],now=this.now(),retained=[],active=this.service.inventory
   const canObserve=record=>observation.libraries?.includes(record.libraryId)&&!observation.issues?.some(issue=>(!issue.libraryId||issue.libraryId===record.libraryId)&&(issue.relativePath===record.relativePath||record.relativePath.startsWith(issue.relativePath+'/')))
   for(const row of this.repository.rows()) {
    const record=recordFromRow(row,active.get(row.id),this.repository)
    const next=reconcileRecord(record,active.get(row.id),{now,confirmed:canObserve(record)})
    if(next.inactiveSince!==null&&now-next.inactiveSince>=INACTIVE_RETENTION_MS&&canObserve(record)&&!active.has(row.id))next.configuration={values:{},aliases:{},yaml:{},types:{},inactiveFields:{}}
    const c=next.configuration,metadata={types:c.types,inactiveFields:c.inactiveFields,inactiveSince:next.inactiveSince}
    if(!isDeepStrictEqual(row.values,c.values)||!isDeepStrictEqual(row.aliases,c.aliases)||!isDeepStrictEqual(row.backupMetadata,metadata)) {
     const yamlChanges=Object.keys(row.values).filter(key=>!Object.hasOwn(c.values,key)).map(key=>({key,text:null}))
     plans.push({id:row.id,libraryId:row.libraryId,relativePath:row.relativePath,expectedRevision:row.revision,row:{state:row.state,values:c.values,aliases:c.aliases},secrets:[],yamlChanges,backupMetadata:metadata,retiredSecretResets:Object.keys(row.backupMetadata?.types||{}).filter(key=>secretField(row.backupMetadata.types[key])&&!Object.hasOwn(metadata.types,key))})
    }
   }
   for(const record of this.repository.retainedRecords||[]) {
    const feature=active.get(record.id),next=reconcileRecord(record,feature,{now,confirmed:canObserve(record)})
    if(next.inactiveSince!==null&&now-next.inactiveSince>=INACTIVE_RETENTION_MS&&canObserve(record)&&!feature)continue
    // Reappearance requires the same immutable identity and successful type validation.
    // Do not overwrite a newly configured row while resolving an older pending record.
    if(canObserve(record)&&sameIdentity(record,feature)&&!feature.conflict&&!this.repository.read(record.id)){
     const restored=planBackupRestore({format:1,records:[next]},{service:this.service,now})
     if(restored.preview[0]?.status==='ready'){plans.push(...restored.plans);continue}
    }
    retained.push(next)
   }
   for(const item of this.repository.retainedSecretPresence||[]){
    const feature=active.get(item.id)
    if(!sameIdentity(item,feature)||feature.conflict||!canObserve(item))continue
    const row=this.repository.read(item.id),plan=plans.find(plan=>sameIdentity(plan,item))
    const metadata=plan?.backupMetadata||row?.backupMetadata
    const fields=item.fields.filter(key=>{const field=feature.fields.find(field=>field.key===key);return secretField(field)&&metadata?.types[key]===fieldEvidence(field)&&!this.repository.secretExists(item.id,key)})
    if(!fields.length)continue
    if(!plan){if(!sameIdentity(row,item))continue;plans.push({id:row.id,libraryId:row.libraryId,relativePath:row.relativePath,expectedRevision:row.revision,row:{state:row.state,values:row.values,aliases:row.aliases},secrets:[],yamlChanges:[],backupMetadata:metadata})}
    retainedSecretSelections.push({id:item.id,libraryId:item.libraryId,relativePath:item.relativePath,fields})
   }
   const retainedChanged=!isDeepStrictEqual(retained,this.repository.retainedRecords||[])
   if(plans.length||retainedChanged){await this.repository.commit(plans,{...(retainedChanged?{retainedRecords:retained}:{}),...(retainedSecretSelections.length?{retainedSecretSelections}:{})});this.schedule();for(const plan of plans)this.service.emit('change',{type:'changed',id:plan.id})}
  }finally{this.reconciling=false}
 }
 async preview(context){
  invariant(!this.hasRestoreBarrier(),'BACKUP_RESTORE_PENDING','Resolve the pending restoration first.',409)
  this.checkContext(context);invariant(this.available(),'BACKUP_UNAVAILABLE','The fixed backup bridge is unavailable.',503)
  await this.refresh?.();this.checkContext(context)
  const expectedSnapshot=this.repository.snapshot,generation=this.host.generation
  const result=await this.call('openBackupPreview',{expectedSnapshot,authorizationExpiresAt:context.authorizationExpiresAt})
  this.service.assertGeneration(generation);this.checkContext(context)
  invariant(object(result)&&typeof result.cancelled==='boolean'&&(result.nativeConfirmed===undefined||typeof result.nativeConfirmed==='boolean')&&
    (result.mainSettingsRestored===undefined||result.cancelled===true&&typeof result.mainSettingsRestored==='boolean'),'BACKUP_INVALID','Invalid backup preview.',503)
  if(result.cancelled)return {cancelled:true,...(result.mainSettingsRestored===undefined?{}:{mainSettingsRestored:result.mainSettingsRestored})}
  invariant(keys(result,['cancelled','previewId','format','document','secretPresence','expectedSnapshot','nativeConfirmed'])&&result.format===1&&typeof result.previewId==='string'&&result.previewId.length<=128&&result.expectedSnapshot===expectedSnapshot&&this.repository.snapshot===expectedSnapshot,'REVISION_CONFLICT','Configuration changed. Preview the backup again.',409)
  const planned=planBackupRestore(result.document,{service:this.service,secretPresence:result.secretPresence,now:this.now()})
  const token=randomUUID(),deadline=Math.min(context.authorizationExpiresAt,this.now()+5*60*1000)
  for(const [id,item] of this.previews)if(['preview','completed'].includes(item.state)&&item.deadline<=this.now())this.previews.delete(id)
  invariant(this.previews.size<8,'BACKUP_LIMIT','Close an existing backup preview first.',429)
  const bindings=[...this.service.inventory.values()].map(feature=>[feature.id,this.service.revision(feature,this.repository.read(feature.id))])
  this.previews.set(token,{...planned,hostPreviewId:result.previewId,expectedSnapshot,generation,deadline,bindings,state:'preview',authorizationBinding:context.authorizationBinding})
  return {cancelled:false,previewId:token,format:1,expiresAt:deadline,...(result.nativeConfirmed===undefined?{}:{nativeConfirmed:result.nativeConfirmed}),records:clone(planned.preview),warnings:['恢复只覆盖此备份包含的配置和密钥；未包含的现有密钥保留。','现有人工启停选择优先；旧记录来源未知时保守保留当前选择。启用偏好不会授予执行权限。','未知身份和已删除字段保持未生效；确认解析移除后保留 30 天。类型改变的覆盖值需要手动调整。']}
 }
 async finishRestore(previewId,pending,revisions){
  try{await this.call('closeBackupPreview',{previewId:pending.hostPreviewId})}catch{}
  this.schedule()
  for(const item of revisions)this.service.emit('change',{type:'changed',id:item.id,revision:item.revision})
  let warnings=[]
  try{await this.service.host.notifyBackupRestored?.(revisions)}catch{warnings=['配置已恢复；运行时刷新失败，请重新载入。']}
  pending.completedResult={committed:true,restored:revisions.length,retained:pending.retainedCommit.length,warnings}
  pending.state='completed'
  return clone(pending.completedResult)
 }
 pending(previewId,context){
  this.checkContext(context)
  const pending=this.previews.get(previewId)
  invariant(pending&&pending.deadline>this.now()&&pending.authorizationBinding===context.authorizationBinding,'BACKUP_PREVIEW_EXPIRED','Preview the backup again.',409)
  this.service.assertGeneration(pending.generation)
  return pending
 }
 async confirm({previewId,confirmed},context){
  invariant(confirmed===true&&typeof previewId==='string','BACKUP_CONFIRM_REQUIRED','Review and explicitly confirm this backup.',400)
  const pending=this.pending(previewId,context)
  if(pending.state==='completed')return clone(pending.completedResult)
  invariant(['preview','retryable'].includes(pending.state),'BACKUP_RESTORE_PENDING','Resolve the pending restoration; do not repeat it.',409)
  const retry=pending.state==='retryable';pending.state='busy'
  const work=async()=>{
   try {
    this.pending(previewId,context)
    if(!retry){
     await this.refresh?.()
     const bindings=[...this.service.inventory.values()].map(feature=>[feature.id,this.service.revision(feature,this.repository.read(feature.id))])
     invariant(pending.expectedSnapshot===this.repository.snapshot&&isDeepStrictEqual(bindings,pending.bindings),'REVISION_CONFLICT','Configuration or declarations changed. Preview again.',409)
     const incomingIds=new Set(pending.retainedRecords.map(identityKey)),restoredIds=new Set(pending.plans.map(identityKey))
     pending.retainedCommit=[...(this.repository.retainedRecords||[]).filter(r=>!incomingIds.has(identityKey(r))&&!restoredIds.has(identityKey(r))),...pending.retainedRecords]
    }
    // A known rolled-back Stage attempt is replayed byte-for-byte, without a preliminary old-root Inspect.
    const result=await this.repository.commit(pending.plans,{...context,authorizationExpiresAt:Math.min(context.authorizationExpiresAt,pending.deadline),retainedRecords:pending.retainedCommit,restorePreviewId:pending.hostPreviewId,secretSelections:pending.secretSelections,restoreRetry:retry,restoreExpectedSnapshot:pending.expectedSnapshot})
    return await this.finishRestore(previewId,pending,result)
   }catch(error){
    if(error?.code==='BACKUP_RESTORE_RETRYABLE'||error?.code==='COMMIT_OUTCOME_UNKNOWN'){
     pending.state=error.code==='BACKUP_RESTORE_RETRYABLE'?'retryable':'unknown'
     try{await this.service.host.invalidateBackupRestore?.()}catch{}
    }else if(retry){pending.state='unknown'}
    else{this.previews.delete(previewId);try{await this.call('closeBackupPreview',{previewId:pending.hostPreviewId})}catch{}}
    throw error
   }
  }
  const operation=this.service.operation.then(work,work);this.service.operation=operation.catch(()=>{});return operation
 }
 async resolve(previewId,context){
  const work=()=>this.resolvePending(previewId,context)
  const operation=this.service.operation.then(work,work);this.service.operation=operation.catch(()=>{});return operation
 }
 async resolvePending(previewId,context){
  const pending=this.pending(previewId,context)
  if(pending.state==='completed')return {status:'committed',result:clone(pending.completedResult)}
  invariant(pending.state==='unknown'||pending.state==='retryable','BACKUP_RESTORE_PENDING','Only an attempted restoration can be resolved.',409)
  // Fail closed while resolution is in flight, including malformed or lost replies.
  pending.state='unknown'
  const result=await this.call('resolveBackupRestore',{previewId:pending.hostPreviewId,authorizationExpiresAt:Math.min(context.authorizationExpiresAt,pending.deadline)})
  this.pending(previewId,context)
  invariant(keys(result,['status','result'])&&['committed','not-committed','unknown'].includes(result.status),'BACKUP_INVALID','Invalid restore outcome response.',503)
  if(result.status==='not-committed'){invariant(result.result===undefined,'COMMIT_OUTCOME_UNKNOWN','Contradictory restore outcome response.',503);pending.state='retryable';return {status:'not-committed'}}
  if(result.status==='unknown'){invariant(result.result===undefined,'COMMIT_OUTCOME_UNKNOWN','Contradictory restore outcome response.',503);return {status:'unknown'}}
  const receipt=result.result
  invariant(object(receipt)&&Array.isArray(receipt.revisions)&&typeof this.repository.acceptCommitReceipt==='function','COMMIT_OUTCOME_UNKNOWN','The restoration result remains unknown.',503)
  const revisions=await this.repository.acceptCommitReceipt(receipt,pending.plans,pending.generation)
  return {status:'committed',result:await this.finishRestore(previewId,pending,revisions)}
 }
 async cancel(previewId){const preview=this.previews.get(previewId);invariant(!preview||['preview','completed'].includes(preview.state),'BACKUP_RESTORE_PENDING','A started restoration still needs outcome resolution.',409);this.previews.delete(previewId);if(preview)await this.call('closeBackupPreview',{previewId:preview.hostPreviewId});return {cancelled:true}}
 dispose(){this.disposed=true;clearTimeout(this.timer);this.previews.clear()}
}
