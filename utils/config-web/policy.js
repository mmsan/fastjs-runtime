/** Runtime-owned authorization/discovery/package policy; host remains a fixed effect and trust-custody boundary. */
import {invariant} from './errors.js'
import {createConfigurationDiscovery,needsConfigurationPrompt} from './configuration-discovery.js'
const sameReceipt=(a,b)=>a&&b&&['id','libraryId','relativePath','installId','packageSha256','installedAt'].every(key=>a[key]===b[key])
export function createConfigurationPolicyHooks({service,getInstallReceipt,call,discoveryFile,refreshRuntime,openConfiguration}) {
  const missingFields=feature=>service.configuration(feature).missingRequiredFields
  const discovery=createConfigurationDiscovery({file:discoveryFile,missingFields,refresh:refreshRuntime,openConfiguration,onWarning:code=>globalThis.f?.log?.(code,true)})
  getInstallReceipt ??= typeof call==='function'?async target=> (await call('getInstallReceipt',target)).receipt:undefined
  async function approveBatch({ids,expectedRevisions,receipts},context={}) {
    const generation=service.host.generation??0
    service.assertGeneration(generation)
    invariant(Array.isArray(ids)&&ids.length>0&&ids.length<=20000&&new Set(ids).size===ids.length,'INVALID_BATCH','Invalid enable selection.')
    context.assertAuthorized?.()
    context.assertAuthorized?.()
    service.assertGeneration(generation)
    return service.saveBatch(ids.map(id=>({id,revision:expectedRevisions?.[id],state:'enabled',changes:[]})),{...context})
  }
  function packageIdentityBlockers({libraryId,scripts}) {
    const validId=value=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)&&value!=='00000000-0000-0000-0000-000000000000'
    const validPath=value=>typeof value==='string'&&value.length>0&&value.length<=4096&&!/[:\\\0]/.test(value)&&!value.startsWith('/')&&!value.split('/').some(part=>!part||part==='.'||part==='..')
    invariant(validId(libraryId)&&Array.isArray(scripts)&&scripts.length>0&&scripts.length<=1024&&new Set(scripts.map(s=>s.id)).size===scripts.length,'INVALID_PACKAGE','Invalid package identity snapshot.')
    const blockers=[]
    for(const script of scripts) {
      invariant(script&&typeof script==='object'&&!Array.isArray(script)&&validId(script.id)&&validPath(script.relativePath)&&Object.keys(script).every(key=>['id','relativePath','title'].includes(key)),'INVALID_PACKAGE','Invalid package script identity.')
      const row=service.repository.read(script.id)
      if(row&&(row.libraryId!==libraryId||row.relativePath!==script.relativePath))blockers.push({id:script.id,code:'IDENTITY_CONFLICT'})
    }
    return blockers
  }
  async function disableForPackageOverwrite({files}) {
    const work=async()=>{
      invariant(Array.isArray(files)&&files.length>0&&files.length<=20000&&files.every(file=>typeof file==='string'),'INVALID_PACKAGE','Invalid overwritten scripts.')
      const generation=service.host.generation??0
      service.assertGeneration(generation)
      for(const file of files) {
        const matches=[...service.inventory.values()].filter(feature=>feature.file===file)
        invariant(matches.length===1&&!matches[0].conflict,'IDENTITY_CONFLICT','Cannot establish every overwritten identity.',409)
        const feature=matches[0],row=service.repository.read(feature.id)
        if(row)invariant(row.libraryId===feature.libraryId&&row.relativePath===feature.relativePath,'IDENTITY_CONFLICT','Overwrite identity conflicts with retained configuration.',409)
      }
      // The installer boundary remains blocked until it can establish quiescence. It must not
      // persist a disabled state: that state belongs exclusively to the user's manual choice.
      return {disabled:[],quiescenceAcknowledged:false,installationBlocked:true,warnings:[]}
    }
    const operation=service.operation.then(work,work);service.operation=operation.catch(()=>{});return operation
  }
  async function reviewInstalled({files,receipts}) {
    const generation=service.host.generation??0;service.assertGeneration(generation)
    invariant(Array.isArray(files)&&Array.isArray(receipts)&&files.length===receipts.length&&files.length>0&&files.length<=1024&&typeof getInstallReceipt==='function','INVALID_PACKAGE','Invalid installed-script review.')
    const ids=[]
    for(const file of files){
      const matches=[...service.inventory.values()].filter(f=>f.file===file)
      invariant(matches.length===1&&!matches[0].conflict,'IDENTITY_CONFLICT','Installed script identity is unavailable.',409)
      const feature=matches[0],expected=receipts.find(receipt=>receipt.id===feature.id)
      const saved=await getInstallReceipt({id:feature.id,libraryId:feature.libraryId,relativePath:feature.relativePath})
      service.assertGeneration(generation)
      invariant(sameReceipt(expected,saved),'INSTALL_RECEIPT_CHANGED','Installation receipt changed. Review it again.',409)
      ids.push(feature.id)
    }
    await discovery.observe([...service.inventory.values()])
    return {ids,requiresExplicitApproval:false,openConfigurationId:null,configurationIds:ids.filter(id=>needsConfigurationPrompt(service.feature(id),missingFields))}
  }

  function resolveSchedule({file,sourceCron}) {
    const feature=[...service.inventory.values()].find(f=>f.file===file)
    if(!String(sourceCron??'').startsWith('${'))return sourceCron
    invariant(feature&&feature.cronField&&sourceCron==='${'+feature.cronField+'}','CRON_INVALID','Invalid whole-value schedule reference.',422)
    const row=service.repository.read(feature.id),field=feature.fields.find(f=>f.key===feature.cronField)
    invariant(!feature.conflict&&(!row||row.libraryId===feature.libraryId&&row.relativePath===feature.relativePath),'IDENTITY_CONFLICT','Schedule identity conflicts with retained configuration.',409)
    const value=row&&Object.hasOwn(row.values,feature.cronField)?row.values[feature.cronField]:field?.defaultValue
    invariant(typeof service.scheduleValidator==='function','CRON_VALIDATOR_UNAVAILABLE','Runtime schedule validation is unavailable.',503)
    return service.scheduleValidator(value)
  }
  return {approveBatch,packageIdentityBlockers,disableForPackageOverwrite,reviewInstalled,resolveSchedule,
    onInventory:(features,context)=>discovery.observe(features,context),
    dispose(){discovery.dispose()}}
}
