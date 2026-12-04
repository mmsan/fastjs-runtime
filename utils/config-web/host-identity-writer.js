/** Authenticated asynchronous Host source writer. No browser input or filesystem writes. */
import {createHash} from 'node:crypto'
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)
const relative=value=>typeof value==='string'&&value.length>0&&value.length<=4096&&!/[:\\\0]/.test(value)&&!value.split('/').some(part=>!part||part==='.'||part==='..')
function rejected(code){return Object.assign(new Error('The guarded identity writer rejected this source.'),{code,identityWriteRejected:true})}
export function createHostIdentityWriter({host,call,now=Date.now}) {
  let observation
  const supported=()=>host.connected&&host.productionReady&&host.capabilities.sourceIdentityRepair===true
  return Object.freeze({
    /** Whether this Host can prove the original owner of a duplicate ID. */
    get supportsDuplicateInventory() {
      return supported()&&host.capabilities.sourceIdentityRepairOwners===true
    },
    async observeInventory({entries,verifiedFeatures=[]}) {
      observation=undefined
      if(!supported())return {available:false}
      const generation=host.generation
      const result=await call('observeScriptSourceInventory',{entries,verifiedFeatures})
      if(generation!==host.generation||!supported())throw rejected('IDENTITY_REPAIR_WRITER_UNAVAILABLE')
      if(typeof result?.inventoryToken!=='string'||!/^[a-zA-Z0-9_-]{32,256}$/.test(result.inventoryToken)||!Number.isSafeInteger(result.observed)||result.observed!==entries.length)throw rejected('IDENTITY_REPAIR_OBSERVATION_INVALID')
      const owners=result.owners??[]
      if(!Array.isArray(owners)||owners.length>entries.length||new Set(owners.map(owner=>owner?.id)).size!==owners.length||owners.some(owner=>!owner||Object.keys(owner).length!==4||
        !entries.some(entry=>['id','libraryId','relativePath','sourceSha256'].every(key=>entry[key]===owner[key]))))throw rejected('IDENTITY_REPAIR_OBSERVATION_INVALID')
      observation={generation,token:result.inventoryToken}
      return {available:true,owners}
    },
    async commit(request) {
      if(!supported()||!observation||observation.generation!==host.generation)throw rejected('IDENTITY_REPAIR_WRITER_UNAVAILABLE')
      const edit=request.identityEdit
      if(!edit||edit.byteLength!==22||!Number.isSafeInteger(edit.byteOffset)||edit.byteOffset<0||!/^[A-Za-z0-9]{22}$/.test(edit.replacement)||!uuid(request.id)||!uuid(request.previousId)||!uuid(request.libraryId)||!relative(request.relativePath))throw rejected('IDENTITY_REPAIR_FORMAT_UNSUPPORTED')
      const candidate=request.candidate,owner=request.owner,pkg=request.package
      for(const target of [candidate,owner,pkg])if(!Buffer.isBuffer(target?.expectedBytes)||target.expectedBytes.length>2*1024*1024||hash(target.expectedBytes)!==target.expectedSha256)throw rejected('IDENTITY_REPAIR_SOURCE')
      if(pkg.expectedBytes.length>1024*1024)throw rejected('IDENTITY_REPAIR_SOURCE')
      const oldToken=candidate.expectedBytes.subarray(edit.byteOffset,edit.byteOffset+22).toString('ascii')
      if(!/^[A-Za-z0-9]{22}$/.test(oldToken))throw rejected('IDENTITY_REPAIR_FORMAT_UNSUPPORTED')
      const replacement=Buffer.from(candidate.expectedBytes);replacement.write(edit.replacement,edit.byteOffset,22,'ascii')
      if(!replacement.equals(request.replacementBytes))throw rejected('IDENTITY_REPAIR_SOURCE')
      const ownerRelative=owner.file.startsWith(owner.root+'/')?owner.file.slice(owner.root.length+1):owner.file.startsWith(owner.root+'\\')?owner.file.slice(owner.root.length+1).replaceAll('\\','/'):null
      if(!relative(ownerRelative))throw rejected('IDENTITY_REPAIR_SOURCE')
      const generation=host.generation,token=observation.token
      let result
      try {
        result=await call('repairScriptCopyIdentity',{inventoryToken:token,
          owner:{id:request.previousId,libraryId:request.libraryId,relativePath:ownerRelative,sourceSha256:owner.expectedSha256,sourceBase64:owner.expectedBytes.toString('base64')},
          candidate:{id:request.previousId,libraryId:request.libraryId,relativePath:request.relativePath,sourceSha256:candidate.expectedSha256,sourceBase64:candidate.expectedBytes.toString('base64')},
          package:{libraryId:request.libraryId,sourceSha256:pkg.expectedSha256,sourceBase64:pkg.expectedBytes.toString('base64')},
          edit:{offset:edit.byteOffset,oldToken,newToken:edit.replacement,newId:request.id},authorizationExpiresAt:now()+10000})
      } catch(error) {
        if(['IDENTITY_REPAIR_WRITER_UNAVAILABLE','IDENTITY_REPAIR_FORMAT_UNSUPPORTED','IDENTITY_REPAIR_REJECTED','IDENTITY_REPAIR_SOURCE_CHANGED','IDENTITY_REPAIR_BARRIER_PENDING'].includes(error?.code))throw rejected(error.code)
        throw Object.assign(new Error('The source identity write outcome is unknown.'),{code:'IDENTITY_REPAIR_OUTCOME_UNKNOWN'})
      }
      if(generation!==host.generation||result?.committed!==true||result.id!==request.id||result.libraryId!==request.libraryId||result.relativePath!==request.relativePath||result.sourceSha256!==hash(replacement))throw Object.assign(new Error('The source identity write outcome is unknown.'),{code:'IDENTITY_REPAIR_OUTCOME_UNKNOWN'})
      return {committed:true,file:candidate.file,id:result.id,sourceSha256:result.sourceSha256}
    }
  })
}
