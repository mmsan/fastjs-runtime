/** Non-secret discovery history. This never changes enablement or approves source bytes. */
import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {isConfigValuePresent} from '../feature-metadata.js'

const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)
const identity=feature=>feature.id

/** A new script needs attention only for required fields without a usable default. */
export function needsConfigurationPrompt(feature, missingFields) {
  const candidates = feature.fields.filter(field => field.required === true &&
    !(field.hasDefaultValue ?? isConfigValuePresent(field.type, field.defaultValue)))
  if (!candidates.length) return false
  if (!missingFields) return true
  const missing = missingFields(feature)
  return candidates.some(field => missing.includes(field.key))
}

export function createConfigurationDiscovery({file,refresh,openConfiguration,missingFields,onWarning=()=>{},now=Date.now,settleMs=550}={}) {
  const known=new Map(),probes=new Map()
  let seeded=false,timer,disposed=false,delivery=Promise.resolve(),latest=new Map()
  try {
    if(file&&fs.existsSync(file)) {
      const bytes=fs.readFileSync(file)
      if(bytes.length>4*1024*1024)throw Error()
      const data=JSON.parse(bytes)
      if(data.format!==1||data.seeded!==true||!Array.isArray(data.entries)||data.entries.length>20000)throw Error()
      for(const item of data.entries) {
        if(!uuid(item.id)||!uuid(item.libraryId)||typeof item.prompted!=='boolean'||known.has(identity(item)))throw Error()
        known.set(identity(item),{id:item.id,libraryId:item.libraryId,prompted:item.prompted})
      }
      seeded=true
    }
  }catch {known.clear();onWarning('DISCOVERY_HISTORY_UNAVAILABLE')}
  function persist() {
    if(!file)return
    const temporary=file+'.'+randomUUID()+'.tmp'
    try {
      fs.mkdirSync(path.dirname(file),{recursive:true})
      fs.writeFileSync(temporary,JSON.stringify({format:1,seeded:true,entries:[...known.values()]})+'\n',{flag:'wx'})
      fs.renameSync(temporary,file)
    }catch {onWarning('DISCOVERY_HISTORY_WRITE_FAILED')}
    finally {try{fs.unlinkSync(temporary)}catch{}}
  }
  function retry() {
    if(timer||disposed)return
    timer=setTimeout(()=>{timer=undefined;if(!disposed)Promise.resolve(refresh?.()).catch(()=>{})},settleMs)
    timer.unref?.()
  }
  async function observe(features,{initial=false}={}) {
    if(disposed)return {configurationIds:[]}
    const valid=features.filter(feature=>uuid(feature.id)&&uuid(feature.libraryId)&&!feature.conflict&&Array.isArray(feature.fields)&&/^[a-f0-9]{64}$/.test(feature.sourceRevision||''))
    const counts=new Map();for(const feature of valid)counts.set(feature.id,(counts.get(feature.id)||0)+1)
    const current=valid.filter(feature=>counts.get(feature.id)===1)
    latest=new Map(current.map(feature=>[identity(feature),feature]))
    // First rollout records the pre-existing inventory; later cold starts still discover new IDs.
    if(initial&&!seeded) {
      for(const feature of current)known.set(identity(feature),{id:feature.id,libraryId:feature.libraryId,prompted:true})
      seeded=true;persist();return {configurationIds:[]}
    }
    seeded=true
    const present=new Set(current.map(identity))
    for(const key of probes.keys())if(!present.has(key))probes.delete(key)
    let changed=false
    for(const feature of current) {
      const key=identity(feature)
      if(known.has(key))continue
      const previous=probes.get(key)
      if(!previous||previous.sourceRevision!==feature.sourceRevision) {
        probes.set(key,{sourceRevision:feature.sourceRevision,observedAt:now()});retry();continue
      }
      if(now()-previous.observedAt<settleMs){retry();continue}
      known.set(key,{id:feature.id,libraryId:feature.libraryId,prompted:!needsConfigurationPrompt(feature)})
      probes.delete(key);changed=true
    }
    if(changed)persist()
    const work=async()=>{
      if(disposed)return {configurationIds:[]}
      const eligible=[]
      let settled=false
      for(const feature of latest.values()) {
        const record=known.get(identity(feature))
        if(record?.prompted!==false)continue
        // Recheck queued and previously failed prompts against the latest inventory.
        if(needsConfigurationPrompt(feature,missingFields))eligible.push(feature)
        else {
          record.prompted=true
          settled=true
        }
      }
      if(settled)persist()
      const ids=eligible.map(feature=>feature.id)
      if(!ids.length||typeof openConfiguration!=='function')return {configurationIds:[]}
      // One page carries the whole batch; closing it keeps every default and enablement choice.
      await openConfiguration(ids)
      for(const feature of eligible)known.get(identity(feature)).prompted=true
      persist();return {configurationIds:ids}
    }
    const pending=delivery.then(work,work);delivery=pending.catch(()=>{})
    try{return await pending}catch {onWarning('DISCOVERY_PROMPT_UNAVAILABLE');return {configurationIds:[]}}
  }
  return {observe,dispose(){disposed=true;clearTimeout(timer);probes.clear()}}
}
