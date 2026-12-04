/** Single-format backup policy: no paths, passwords, keys, or execution authority. */
import {isDeepStrictEqual} from 'node:util'
import {validateConfigValue,parseConfigType,normalizeConfigTypeName} from '../feature-metadata.js'
import {invariant} from './errors.js'
import {validateJsonValue,parseConfigYaml} from './yaml.js'
export const BACKUP_FORMAT=1
export const INACTIVE_RETENTION_MS=30*24*60*60*1000
export const DEFAULT_BACKUP_RETENTION=10
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const keys=(v,allowed)=>object(v)&&Object.keys(v).every(k=>allowed.includes(k))
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v)&&v!=='00000000-0000-0000-0000-000000000000'
const safeKey=k=>typeof k==='string'&&k.length>0&&k.length<=200&&!['__proto__','prototype','constructor'].includes(k)
const timestamp=v=>v===null||Number.isSafeInteger(v)&&v>=0&&v<=253402300799999
export const secretField=f=>(typeof f==='string'?f:f?.type)==='password'
export const fieldEvidence=f=>normalizeConfigTypeName(f.declaredType||f.type)
const sameType=(a,b)=>normalizeConfigTypeName(a)===normalizeConfigTypeName(b)
export const identityKey=r=>JSON.stringify([r.id,r.libraryId,r.relativePath])
export const sameIdentity=(a,b)=>!!a&&!!b&&a.id===b.id&&a.libraryId===b.libraryId&&a.relativePath===b.relativePath
const clone=v=>structuredClone(v)
const own=(v,k)=>Object.hasOwn(v,k)
const check=ok=>invariant(ok,'BACKUP_INVALID','The backup structure or field evidence is invalid.',422)
export function validateChoice(choice) {check(keys(choice,['enabledPreference','source'])&&typeof choice.enabledPreference==='boolean'&&['manual','restored'].includes(choice.source));return clone(choice)}
export function validateBackupMetadata(m) {
 check(keys(m,['types','inactiveFields','inactiveSince'])&&object(m.types)&&object(m.inactiveFields)&&timestamp(m.inactiveSince))
 check(Object.keys(m.types).length<=128&&Object.keys(m.inactiveFields).length<=128)
 for(const [key,type] of Object.entries(m.types))check(safeKey(key)&&typeof type==='string'&&type.length<=64&&(type==='unknown'||parseConfigType(type)!==null))
 for(const [key,since] of Object.entries(m.inactiveFields))check(safeKey(key)&&timestamp(since))
 return clone(m)
}
export const emptyBackupMetadata=()=>({types:{},inactiveFields:{},inactiveSince:null})
export function validateBackupDocument(document) {
 check(keys(document,['format','records'])&&document.format===1&&Array.isArray(document.records)&&document.records.length<=20000)
 check(Buffer.byteLength(JSON.stringify(document.records))<=4*1024*1024)
 const seen=new Set()
 for(const r of document.records) {
  check(keys(r,['id','libraryId','relativePath','enabledPreference','configuration','inactiveSince'])&&uuid(r.id)&&uuid(r.libraryId)&&!seen.has(identityKey(r)));seen.add(identityKey(r))
  check(typeof r.relativePath==='string'&&r.relativePath.length>0&&r.relativePath.length<=4096&&!/[:\\\0]/.test(r.relativePath)&&!r.relativePath.startsWith('/')&&!r.relativePath.split('/').some(p=>!p||p==='.'||p==='..'))
  check(r.enabledPreference===null||typeof r.enabledPreference==='boolean')
  const c=r.configuration
  check(keys(c,['values','aliases','yaml','types','inactiveFields'])&&object(c.values)&&object(c.aliases)&&object(c.yaml))
  validateBackupMetadata({types:c.types,inactiveFields:c.inactiveFields,inactiveSince:r.inactiveSince})
  check(Object.keys(c.values).length<=128&&Object.keys(c.yaml).length<=128&&Object.keys(c.aliases).length<=512)
  for(const [key,value] of Object.entries(c.values)){check(safeKey(key)&&own(c.types,key)&&!secretField(c.types[key]));validateJsonValue(value)}
  for(const [key,text] of Object.entries(c.yaml)){check(safeKey(key)&&own(c.values,key)&&typeof text==='string'&&Buffer.byteLength(text)<=128*1024);check(isDeepStrictEqual(parseConfigYaml(text),c.values[key]))}
  for(const [key,value] of Object.entries(c.aliases))check((key===''||typeof key==='string'&&Buffer.byteLength(key)<=2*1024*1024&&!key.includes('\0')&&!['__proto__','prototype','constructor'].includes(key))&&typeof value==='string'&&value.length<=8192&&!value.includes('\0'))
 }
 return clone(document)
}
export function fieldNeedsAdjustment(field,row) {
 if(!row)return false
 const previous=row.backupMetadata?.types?.[field.key]
 if(previous&&!sameType(previous,fieldEvidence(field)))return true
 if(!own(row.values,field.key))return false
 return secretField(field)||!validateConfigValue(field.type,row.values[field.key])
}
export function metadataForSave(feature,old,changes) {
 const m=clone(old?.backupMetadata||emptyBackupMetadata())
 for(const change of changes)if(change.op==='reset'){delete m.types[change.key];delete m.inactiveFields[change.key]}else{m.types[change.key]=fieldEvidence(feature.fields.find(f=>f.key===change.key));delete m.inactiveFields[change.key]}
 return m
}
/** Never start or advance removal on a failed/ambiguous observation. */
export function reconcileRecord(record,feature,{now=Date.now(),confirmed=false,readFailed=false}={}) {
 const next=clone(record),c=next.configuration
 if(!confirmed||readFailed||feature?.conflict)return next
 if(!sameIdentity(record,feature)){if(!feature)next.inactiveSince??=now;return next}
 next.inactiveSince=null
 const fields=new Map(feature.fields.map(f=>[f.key,f]))
 for(const key of Object.keys(c.types)){
  const f=fields.get(key)
  if(!f){c.inactiveFields[key]??=now;if(now-c.inactiveFields[key]>=INACTIVE_RETENTION_MS){delete c.values[key];delete c.yaml[key];delete c.types[key];delete c.inactiveFields[key]}}
  else if(sameType(c.types[key],fieldEvidence(f))&&(secretField(f)||own(c.values,key)&&validateConfigValue(f.type,c.values[key])))delete c.inactiveFields[key]
  else c.inactiveFields[key]=null // A type mismatch is retained until explicit adjustment, never silently converted.
 }
 return next
}
export function recordFromRow(row,feature,repository) {
 const m=clone(row.backupMetadata||emptyBackupMetadata()),values={},yaml={}
 for(const [key,value] of Object.entries(row.values)){
  const f=sameIdentity(row,feature)?feature.fields.find(f=>f.key===key):undefined
  m.types[key]??=f&&!secretField(f)?fieldEvidence(f):'unknown'
  if(secretField(m.types[key]))continue
  values[key]=clone(value);const text=repository.yaml(row.id,key);if(text!==undefined)yaml[key]=text
 }
 // Secret TYPE evidence is safe; secret contents are obtained/sealed by the Host only.
 if(sameIdentity(row,feature))for(const f of feature.fields)if(secretField(f)&&repository.secretExists(row.id,f.key))m.types[f.key]??=fieldEvidence(f)
 return {id:row.id,libraryId:row.libraryId,relativePath:row.relativePath,enabledPreference:row.choice?.enabledPreference??(row.state==='enabled'),configuration:{values,aliases:clone(row.aliases),yaml,types:m.types,inactiveFields:m.inactiveFields},inactiveSince:m.inactiveSince}
}
/** The browser gets a summary only. Submitted confirmation cannot replace this frozen plan. */
export function planBackupRestore(document,{service,secretPresence=[],now=Date.now()}={}) {
 const checked=validateBackupDocument(document),plans=[],retainedRecords=[],preview=[],secretSelections=[],seen=new Set()
 check(Array.isArray(secretPresence)&&secretPresence.length<=checked.records.length)
 for(const item of secretPresence){const r=checked.records.find(r=>sameIdentity(r,item));check(keys(item,['id','libraryId','relativePath','fields'])&&r&&!seen.has(identityKey(item))&&Array.isArray(item.fields)&&item.fields.length<=128&&new Set(item.fields).size===item.fields.length&&item.fields.every(safeKey));seen.add(identityKey(item))}
 for(const r of checked.records){
  const f=service.inventory.get(r.id),old=service.repository.read(r.id)
  if(!sameIdentity(r,f)||f.conflict||old&&!sameIdentity(r,old)){
   retainedRecords.push({...r,inactiveSince:null});preview.push({id:r.id,name:r.relativePath,status:'inactive',fields:0,secrets:0,preference:'retained-inactive'});continue
  }
  const c=r.configuration,values=clone(c.values),fields=new Map(f.fields.map(f=>[f.key,f]))
  const metadata={types:clone(c.types),inactiveFields:clone(c.inactiveFields),inactiveSince:null},adjustment=[]
  for(const key of Object.keys(c.types)){
   const field=fields.get(key)
   if(!field){metadata.inactiveFields[key]??=now;continue}
   if(!sameType(metadata.types[key],fieldEvidence(field))||own(values,key)&&(secretField(field)||!validateConfigValue(field.type,values[key]))){metadata.inactiveFields[key]=null;adjustment.push(key)}else delete metadata.inactiveFields[key]
  }
  const keepCurrent=!!old&&(!old.choice||old.choice.source==='manual')
  const choice=keepCurrent?old.choice:r.enabledPreference===null?old?.choice:{enabledPreference:r.enabledPreference,source:'restored'}
  const state=keepCurrent?old.state:old?.state==='enabled'&&choice?.enabledPreference!==false?'enabled':'disabled'
  const aliases=clone(c.aliases)
  const plan={id:r.id,libraryId:r.libraryId,relativePath:r.relativePath,expectedRevision:old?.revision||'0',row:{state,values,aliases},secrets:[],yamlChanges:[],backupMetadata:metadata,...(choice?{choice:clone(choice)}:{})}
  for(const key of new Set([...Object.keys(old?.values||{}),...Object.keys(c.yaml)]))plan.yamlChanges.push({key,text:c.yaml[key]??null})
  plans.push(plan)
  const selected=secretPresence.find(item=>sameIdentity(item,r))?.fields.filter(key=>secretField(fields.get(key))&&c.types[key]===fieldEvidence(fields.get(key)))||[]
  if(selected.length)secretSelections.push({id:r.id,libraryId:r.libraryId,relativePath:r.relativePath,fields:selected})
  preview.push({id:r.id,name:f.name||r.relativePath,status:adjustment.length?'needs-adjustment':'ready',fields:Object.keys(values).length,secrets:selected.length,adjustmentFields:adjustment,preference:keepCurrent?(old.choice?'current-manual':'current-legacy'):'backup-preference',enabledPreference:choice?.enabledPreference??(old?.state==='enabled')})
 }
 return {plans,retainedRecords,secretSelections,preview}
}
