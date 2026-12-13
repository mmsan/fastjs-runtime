/** In-memory file views. A view reference is never a feature ID or a database key. */
import {randomBytes,createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import path from 'node:path'
import {ConfigService} from './service.js'
import {readConfigSource} from './inventory.js'
import {ensureFeatureId,parseFeatureSource} from '../feature-metadata.js'
import {invariant} from './errors.js'
import {parseConfigYaml} from './yaml.js'
const modelId='00000000-0000-0000-0000-000000000001'
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
export const isFileViewReference=value=>typeof value==='string'&&/^draft_[A-Za-z0-9_-]{32}$/.test(value)
export function createUnidentifiedConfiguration({service,roots,assignIdentity,refresh,host}) {
  const entries=new Map(),locations=new Map()
  let operation=Promise.resolve()
  let mutationActive=false
  const previewHost=Object.assign(Object.create(host),{on:()=>{}})
  const model=feature=>new ConfigService({host:previewHost,scheduleValidator:service.scheduleValidator,inventory:[{...feature,id:modelId}],repository:{read:()=>undefined,rows:()=>[],yaml:()=>undefined,secretExists:()=>false}})
  function entry(ref){const item=entries.get(ref);invariant(item,'NOT_FOUND','The file view has expired. Reopen configuration.',404);return item}
  function current(item) {
    const source=readConfigSource(item.feature.file,item.feature.root)
    const expected=item.attempt&&source.sha256===item.attempt.sha256?item.attempt:item.feature
    invariant((expected.sourceObject===undefined||source.object===expected.sourceObject)&&source.sha256===(expected.sourceRevision||expected.sha256),'SOURCE_CHANGED','The script changed. Reload before saving or exporting.',409)
    return source
  }
  const sameFile=(left,right)=>{
    if(typeof left!=='string'||typeof right!=='string')return false
    const normalize=value=>process.platform==='win32'?path.resolve(value).toLowerCase():path.resolve(value)
    return normalize(left)===normalize(right)
  }
  function storageEntry(identity) {
    invariant(identity?.kind==='script'&&identity.language==='javascript'&&identity.scriptId===null&&typeof identity.entryFile==='string'&&typeof identity.libraryId==='string'&&typeof identity.relativePath==='string'&&/^[a-f0-9]{64}$/.test(identity.sourceRevision||''),'IDENTITY_INVALID','A registered missing-ID script is required for storage.',409)
    const matches=[...locations.values()].map(entry).filter(item=>sameFile(item.feature.file,identity.entryFile)&&item.feature.libraryId===identity.libraryId&&item.feature.relativePath===identity.relativePath)
    invariant(matches.length===1,'IDENTITY_INVALID','Choose one registered missing-ID script for storage.',409)
    const item=matches[0],feature=item.feature
    invariant(feature.id===null&&!feature.conflict&&feature.sourceRevision===identity.sourceRevision&&
      (identity.projectRoot===undefined||sameFile(identity.projectRoot,feature.root))&&
      (identity.sourceObject===undefined||identity.sourceObject===feature.sourceObject),'IDENTITY_CONFLICT','The storage source identity changed.',409)
    current(item)
    return item
  }
  function details(ref) {
    const item=entry(ref)
    if(item.promotedId){const result=service.details(item.promotedId);return {...result,promotedFrom:ref}}
    const result=model(item.feature).details(modelId)
    return {...result,revision:'0:'+item.feature.sourceRevision.slice(0,24),script:{...result.script,id:ref,displayId:'',idEncoding:'file',identityState:'missing'},editor:{available:false,label:'External editor',reason:'Save configuration before using the external configuration editor.'},identityState:'missing',isNewConfiguration:true}
  }
  function substantive(item,body) {
    invariant(body&&typeof body==='object'&&Object.keys(body).every(key=>['revision','changes','state','aliases','mainAlias','childAliases'].includes(key)),'INVALID_CHANGES','Invalid save properties.')
    invariant(body.revision===details(item.ref).revision,'REVISION_CONFLICT','The file view changed. Reload before saving.',409)
    const validator=model(item.feature)
    const plan=validator.makePlan(modelId,{...body,revision:validator.details(modelId).revision})
    const changes=body.changes.filter(change=>{
      const field=item.feature.fields.find(field=>field.key===change.key)
      if(change.op==='reset')return false
      if(field.type==='password')return field.hasDefaultValue===true||change.value!==''
      return !Object.hasOwn(field,'defaultValue')||!isDeepStrictEqual(change.value,field.defaultValue)
    })
    const meaningful=changes.length>0||plan.row.state!=='enabled'||Object.keys(plan.row.aliases).length>0
    return {meaningful,body:{...body,changes}}
  }
  async function promote(item,context={}) {
    context.assertAuthorized?.()
    if(item.promotedId){current(item);return item.promotedId}
    const source=current(item)
    if(item.attempt&&source.sha256===item.attempt.sha256) {
      const parsed=parseFeatureSource(source.text)
      invariant(parsed.id===item.attempt.id&&!parsed.diagnostics.length,'IDENTITY_CONFLICT','The written identity cannot be confirmed.',409)
    } else {
      const rewrite=ensureFeatureId(source.text,item.attempt?.token)
      invariant(rewrite.changed,'IDENTITY_CONFLICT','An existing identity must not be replaced.',409)
      invariant(!service.inventory.has(rewrite.id),'IDENTITY_CONFLICT','The generated identity is already registered.',409)
      const replacement=Buffer.from(rewrite.source,'utf8')
      const token=/^\/\/ @id ([0-9A-Za-z]{22})$/m.exec(rewrite.source)?.[1]
      const annotation=/\/\/ @id [0-9A-Za-z]{22}(?:\r\n|\n|\r)/.exec(rewrite.source)
      const length=replacement.length-source.bytes.length
      const offset=Buffer.byteLength(rewrite.source.slice(0,annotation.index),'utf8')-(length-Buffer.byteLength(annotation[0],'utf8'))
      const inserted=replacement.subarray(offset,offset+length)
      invariant(offset>=0&&Buffer.concat([source.bytes.subarray(0,offset),inserted,source.bytes.subarray(offset)]).equals(replacement),'IDENTITY_CONFLICT','Only an identity annotation may be inserted.',409)
      item.attempt={id:rewrite.id,token,sha256:hash(replacement),sourceEdit:{offset,text:inserted.toString('utf8')}}
      const receipt=await assignIdentity({feature:item.feature,expected:source,offset,inserted,id:rewrite.id,token,context})
      const written=readConfigSource(item.feature.file,item.feature.root)
      invariant(written.sha256===item.attempt.sha256&&written.object.split(':')[1]===receipt?.sourceFileId,'IDENTITY_WRITE_OUTCOME_UNKNOWN','The identity write must be checked before retrying.',409)
      item.attempt.sourceObject=written.object
    }
    context.assertAuthorized?.()
    await refresh()
    const found=service.inventory.get(item.attempt.id)
    invariant(found&&!found.conflict&&found.libraryId===item.feature.libraryId&&found.relativePath===item.feature.relativePath&&found.sourceRevision===item.attempt.sha256,'IDENTITY_CONFLICT','The new identity is not uniquely registered.',409)
    invariant(!service.repository.read(found.id),'REVISION_CONFLICT','Configuration appeared during the identity write. Reload before saving.',409)
    item.promotedId=found.id
    item.promotedRevision=service.details(found.id).revision
    return found.id
  }
  const queued=work=>{const task=operation.then(async()=>{mutationActive=true;try{return await work()}finally{mutationActive=false}},async()=>{mutationActive=true;try{return await work()}finally{mutationActive=false}});operation=task.catch(()=>{});return task}
  return Object.freeze({
    has:ref=>entries.has(ref),
    get mutationActive(){return mutationActive},
    whenIdle:()=>operation,
    setInventory(features) {
      const active=new Set()
      for(const feature of features||[]) {
        const location=feature.libraryId+'\0'+feature.relativePath.toLowerCase();active.add(location)
        let ref=locations.get(location),item=ref&&entries.get(ref)
        if(item?.attempt&&feature.sourceRevision!==item.feature.sourceRevision&&feature.sourceRevision!==item.attempt.sha256)item=undefined
        if(!item){ref='draft_'+randomBytes(24).toString('base64url');item={ref,feature};entries.set(ref,item);locations.set(location,ref)}
        else if(!item.attempt)item.feature=feature
      }
      // Promotion receipts remain retryable for the current session. Unrelated stale paths expire.
      for(const [location,ref] of locations)if(!active.has(location)&&!entries.get(ref)?.attempt){locations.delete(location);entries.delete(ref)}
      invariant(entries.size<=20000,'INVENTORY_LIMIT','Too many in-memory file views.',422)
    },
    summaries:()=>[...locations.values()].filter(ref=>{const item=entry(ref);return !item.promotedId&&!service.inventory.has(item.attempt?.id)}).map(ref=>details(ref).script),
    searchNames(ref) {
      const feature=entries.get(ref)?.feature
      return feature?[feature.name,...(feature.searchNames||[])]:[]
    },
    // Only this read-only registered inventory supplies missing-ID runtime descriptors.
    executionEntries:()=>[...locations.values()].map(entry).filter(item=>!item.promotedId&&!service.inventory.has(item.attempt?.id)).map(item=>{
      current(item)
      const detail=details(item.ref)
      return {feature:structuredClone(item.feature),script:detail.script}
    }),
    byFile:file=>[...locations.values()].find(ref=>path.resolve(entry(ref).feature.file).toLowerCase()===path.resolve(file).toLowerCase()),
    details,
    locate(ref,fieldKey){const result=details(ref);invariant(fieldKey===undefined||result.fields.some(f=>f.key===fieldKey),'NOT_FOUND','The requested field is unavailable.',404);return {id:result.script.id,script:result.script,...(fieldKey?{fieldKey}:{})}},
    save(ref,body,context={}) {return queued(async()=>{
      const item=entry(ref);context.assertAuthorized?.();current(item)
      if(item.promotedId){invariant((body.revision===item.originalRevision||body.revision===item.promotedRevision)&&service.details(item.promotedId).revision===item.promotedRevision,'REVISION_CONFLICT','Configuration changed after the identity write. Reload before saving.',409);return service.save(item.promotedId,{...body,revision:item.promotedRevision},context)}
      const delta=substantive(item,body)
      if(!delta.meaningful)return {...details(ref),noChange:true}
      item.originalRevision=body.revision
      const id=await promote(item,context)
      const result=await service.save(id,{...delta.body,revision:service.details(id).revision},context)
      return {...result,promotedFrom:ref}
    })},
    parseYaml(ref,body,context={}){return model(entry(ref).feature).parseYaml(modelId,body,context)},
    saveYaml(ref,body,context={}){const key=body.key??body.fieldKey;this.parseYaml(ref,{...body,key},context);return this.save(ref,{revision:body.revision,changes:[{key,op:'set',value:parseConfigYaml(body.text),yamlText:body.text}]},context)},
    ensureForExport(ref,context={}){return queued(()=>promote(entry(ref),context))},
    ensureForStorage(identity,context={}){return queued(async()=>{
      context.assertAuthorized?.()
      const item=storageEntry(identity)
      const before=details(item.ref).script
      invariant(before.state==='enabled'&&before.configurationState==='ready','IDENTITY_CONFLICT','The script is not ready for storage.',409)
      const scriptId=await promote(item,context),source=current(item)
      const after=service.details(scriptId).script
      invariant(after.state==='enabled'&&after.configurationState==='ready','IDENTITY_CONFLICT','The promoted script is not ready for storage.',409)
      invariant(item.attempt?.sourceEdit&&typeof item.attempt.token==='string','IDENTITY_WRITE_OUTCOME_UNKNOWN','The source identity insertion cannot be confirmed.',409)
      return {file:item.feature.file,libraryId:item.feature.libraryId,relativePath:item.feature.relativePath,
        previousSourceRevision:item.feature.sourceRevision,sourceRevision:source.sha256,
        previousSourceObject:item.feature.sourceObject,sourceObject:source.object,
        scriptId,sourceId:item.attempt.token,sourceEdit:{...item.attempt.sourceEdit}}
    })},
    validate(ref){current(entry(ref));return entry(ref).feature},
    clear(){entries.clear();locations.clear()},
  })
}
