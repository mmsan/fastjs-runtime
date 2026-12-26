/** Same-port integration seam. No listener/dev server is created here. */
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {ConfigSessions,createConfigMiddleware} from './http.js'
import {isConfigValuePresent} from '../feature-metadata.js'
import {ConfigError,invariant} from './errors.js'
import {randomUUID} from 'node:crypto'
export function mountConfigWeb(app,{service,host,origins,legacyOrigins=[],sessionAuthority,staticRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../config-web-dist')}) {
  invariant(app&&typeof app.use==='function'&&Array.isArray(app.middleware),'KOA_REQUIRED','Use the existing runtime Koa application.',503)
  const sessions=new ConfigSessions({ticketTtlMs:30000})
  const middleware=createConfigMiddleware({service,sessions,origins,legacyOrigins,staticRoot,dedicatedOrigin:true,sessionAuthority})
  const revoke=()=>sessions.revokeAll()
  host.on('generation',revoke)
  // Establish isolation before existing parsers/routes instead of aborting runtime startup.
  app.middleware.unshift(middleware)
  return {
    /** Called only by the authenticated host RPC closure; never register this as an HTTP route. */
    issueHostLaunch(origin,scriptId,initialReviewIds,initialFieldKey,windowManaged=false,nativeRecovery=false,entry){
      invariant(entry===undefined||entry==='apiDevices'||entry==='items'&&windowManaged,'INVALID_OPERATION','Invalid configuration entry.')
      if(scriptId!==undefined)service.details(scriptId)
      if(initialFieldKey!==undefined)service.locate({id:scriptId,idEncoding:'uuid',fieldKey:initialFieldKey})
      for(const id of initialReviewIds||[])service.feature(id)
      const ticket=sessions.issueBootstrapTicket(origin,{initialScriptId:scriptId,initialReviewIds,initialFieldKey,windowManaged,...(entry?{entry}:{})})
      const request={type:'open-request',requestId:randomUUID(),...(scriptId?{id:scriptId}:{}),...(initialFieldKey?{fieldKey:initialFieldKey}:{}),...(initialReviewIds?{reviewIds:initialReviewIds}:{}),...(nativeRecovery?{nativeRecovery:true}:{}),...(entry?{entry}:{})}
      // Dedicated windows navigate through their own bootstrap. Never redirect
      // or publish a cross-tool open request into existing script configuration pages.
      if(entry === undefined) {sessions.publishLaunch(request);service.emit?.('change',request)}
      // A chosen feature is carried as non-secret client navigation AFTER exchange; authorization comes only from ticket.
      return {bootstrapUrl:origin+'/config/bootstrap#ticket='+encodeURIComponent(ticket),scriptId:scriptId||null}
    },
    dispose(){host.off('generation',revoke);middleware.dispose();sessions.dispose()}
  }
}
/**
 * Candidate replacement for the OLD C# scriptConfiguration storage call.
 * Runtime inventory is owned by JS; descriptors received from consumers do not become authority.
 * Callers supply existing-host generation and a vault reader bound to the admitted Node process.
 * This internal provider is NEVER attached to /api/config and never serializes secrets to the webpage.
 */
export function createRuntimeConfigurationProvider({service,readExecutionSecrets,openById}) {
  return async payload=>{
    invariant(['synchronize','snapshot','open'].includes(payload?.operation),'INVALID_OPERATION','Unknown runtime configuration operation.')
    const generation=service.host.generation??0
    service.assertGeneration(generation)
    if(payload.operation==='open') {
      const normalize=value=>process.platform==='win32'?path.resolve(value).toLowerCase():path.resolve(value)
      const file=typeof payload.file==='string'?normalize(payload.file):undefined
      const hasId=payload.id!==undefined
      const matches=[...service.inventory.values()].filter(f=>
        (file!==undefined||hasId)&&(file===undefined||normalize(f.file)===file)&&(!hasId||f.id===payload.id))
      const byId=service.unidentified?.has(payload.id)?payload.id:undefined
      const byFile=file!==undefined?service.unidentified?.byFile(payload.file):undefined
      const draft=matches.length===0&&(hasId&&file!==undefined?byId&&byId===byFile?byId:undefined:hasId?byId:byFile)
      invariant(matches.length===1||draft,'IDENTITY_INVALID','Open configuration requires one registered script or file view.')
      const id=draft||matches[0].id
      if(draft)service.unidentified.validate(draft)
      if(payload.fieldKey!==undefined)service.locate({id,idEncoding:'uuid',fieldKey:payload.fieldKey})
      await openById(id,payload.fieldKey)
      service.assertGeneration(generation)
      return {opened:true}
    }
    const features=[]
    for(const feature of service.inventory.values()) {
      const detail=service.details(feature.id),values={},secretFields=[],missingRequiredFields=[...detail.script.missingRequiredFields]
      if(detail.script.state==='enabled' && !missingRequiredFields.length) {
        for(const field of detail.fields) {
          if(field.isSecret) {if(field.hasValue)secretFields.push(field.key)}
          else if(field.hasOverride)values[field.key]=structuredClone(field.value)
        }
        if(secretFields.length) {
          invariant(typeof readExecutionSecrets==='function','VAULT_UNAVAILABLE','The existing vault execution bridge is unavailable.',503)
          const secrets=await readExecutionSecrets({id:feature.id,fields:secretFields,generation})
          service.assertGeneration(generation)
          invariant(secrets&&typeof secrets==='object'&&!Array.isArray(secrets)&&Object.keys(secrets).every(key=>secretFields.includes(key)),'VAULT_RESPONSE_INVALID','Invalid existing-vault response.',503)
          for(const key of secretFields)invariant(typeof secrets[key]==='string','VAULT_RESPONSE_INVALID','Missing existing-vault value.',503)
          for(const key of secretFields)if(feature.fields.find(field=>field.key===key)?.required&&(!isConfigValuePresent('password',secrets[key]) || !secrets[key].trim()))missingRequiredFields.push(key)
          if(!missingRequiredFields.length)Object.assign(values,secrets)
        }
      }
      const configurationState=detail.script.configurationState==='needs-adjustment'?'needs-adjustment':missingRequiredFields.length?'needs-configuration':'ready'
      features.push({configurationState,missingRequiredFields,adjustmentFields:detail.script.adjustmentFields||[],id:feature.id,file:feature.file,libraryId:feature.libraryId,relativePath:feature.relativePath,state:detail.script.state,values:configurationState==='ready'?values:{},secretFields:configurationState==='ready'?secretFields:[]})
    }
    for(const {feature,script} of service.unidentified?.executionEntries?.()||[]) {
      features.push({id:null,identityState:'missing',unassignedIdentity:true,file:feature.file,root:feature.root,libraryId:feature.libraryId,relativePath:feature.relativePath,
        sourceRevision:feature.sourceRevision,sourceObject:feature.sourceObject,state:script.state,configurationState:script.configurationState,
        missingRequiredFields:[...script.missingRequiredFields],adjustmentFields:[...(script.adjustmentFields||[])],values:{},secretFields:[]})
    }
    service.assertGeneration(generation)
    return {features}
  }
}
