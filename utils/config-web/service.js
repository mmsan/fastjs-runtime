/** Configuration business rules live here, in runtime. Adapters only supply bounded host/OS effects. */
import {fieldNeedsAdjustment,metadataForSave,secretField} from './backup-policy.js'
import {EventEmitter} from 'node:events'
import {normalizeHostLocale} from './locale.js'
import path from 'node:path'
import {isDeepStrictEqual} from 'node:util'
import {createHash} from 'node:crypto'
import {validateConfigValue,isConfigValuePresent,parseConfigType} from '../feature-metadata.js'
import {simpleName} from '../f-str.js'
import {canonicalFeatureId,canonicalBase62FeatureId,base62FeatureId,matchesFeatureIdQuery} from '../feature-id.js'
import {validateSchedule} from './schedule.js'
import {ConfigError, invariant} from './errors.js'
import {parseConfigYaml, checkConfigYaml, formatConfigYaml, validateJsonValue} from './yaml.js'
const isUuid = value => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value) && value !== '00000000-0000-0000-0000-000000000000'
const isSecret = field => field.type==='password'
const validField = (field,value) => validateConfigValue(field.type,value) && (typeof value!=='string' || value.length<=32768&&!value.includes('\0'))
const isYaml = field => field.type === 'yaml' || /^list</.test(field.type)
const clone = value => structuredClone(value)
const own = (object,key) => Object.hasOwn(object,key)
const onlyKeys = (object,keys) => object && typeof object === 'object' && !Array.isArray(object) && Object.keys(object).every(key=>keys.includes(key))
const safeKey = key => typeof key === 'string' && key.length > 0 && key.length <= 200 && !['__proto__','prototype','constructor'].includes(key)
export class ConfigService extends EventEmitter {
  constructor({repository, inventory = [], host, scheduleValidator = validateSchedule, displayId = base62FeatureId}) {
    super()
    this.repository = repository
    this.host = host
    this.hostMode = host.mode
    this.displayId = displayId
    this.scheduleValidator = scheduleValidator
    this.inventory = new Map()
    this.origins = new Map()
    this.operation = Promise.resolve()
    this.setInventory(inventory)
    this.localeValue = normalizeHostLocale(host.locale?.())
    host.on?.('locale', locale => {
      const next = normalizeHostLocale(locale)
      if(next === this.localeValue) return
      this.localeValue = next
      this.emit('change', {type:'locale',locale:next})
    })
    this.themeValue = host.theme?.() === 'dark' ? 'dark' : 'light'
    host.on?.('theme', theme => {
      if(!['light','dark'].includes(theme)) return
      this.themeValue = theme
      this.emit('change', {type:'theme',theme})
    })
  }
  theme() { return this.themeValue }
  locale() { return this.localeValue }
  setOrigins(entries) {
    this.origins=new Map()
    for(const entry of entries||[])if(isUuid(entry.id)&&isUuid(entry.libraryId)&&typeof entry.relativePath==='string')this.origins.set(entry.id,structuredClone(entry))
  }
  origin(feature) { const entry=this.origins.get(feature.id);if(!entry||entry.libraryId!==feature.libraryId||entry.relativePath!==feature.relativePath)return null;const origin=entry.origin;if(!origin||origin.provenance!=='unknown'||!['first-discovered','import','copy','install'].includes(origin.acquisition)||!Number.isSafeInteger(origin.firstSeen)||origin.firstSeen<0)return null;return {entryKind:Number.isSafeInteger(origin.installedAt)||origin.acquisition==='install'?'installed':'local',firstSeen:origin.firstSeen,acquiredAt:Number.isSafeInteger(origin.acquiredAt)?origin.acquiredAt:null,installedAt:Number.isSafeInteger(origin.installedAt)?origin.installedAt:null} }
  revision(feature,row) { return String(row?.revision||'0')+':'+createHash('sha256').update(JSON.stringify([feature.id,feature.libraryId,feature.relativePath,feature.fields.map(({label,description,...schema})=>schema),feature.cronField||null,feature.subcommands||[]])).digest('hex').slice(0,24) }
  assertGeneration(generation) { invariant(this.host.connected!==false && (this.host.generation??0)===generation,'HOST_SESSION_EXPIRED','The host session changed. Reconnect before saving.',401) }
  /** Only trusted runtime static discovery may call this; there is intentionally no HTTP inventory mutation. */
  setInventory(features) {
    invariant(Array.isArray(features) && features.length <= 20000,'INVENTORY_INVALID','Invalid static feature inventory.')
    const next = new Map(), duplicates = new Set()
    for(const source of features) {
      const item = clone(source)
      delete item.protectedIdentityPending
      invariant(isUuid(item.id) && isUuid(item.libraryId), 'IDENTITY_INVALID','Invalid canonical feature identity.')
      invariant(typeof item.relativePath === 'string' && item.relativePath && item.relativePath.length<=4096 && !/[:\0]/.test(item.relativePath) && !path.posix.isAbsolute(item.relativePath) && !item.relativePath.includes('\\') && !item.relativePath.split('/').some(p=>!p||p==='.'||p==='..'), 'IDENTITY_INVALID','Invalid relative feature path.')
      invariant(Array.isArray(item.fields) && item.fields.length <= 128 && new Set(item.fields.map(f=>f.key)).size === item.fields.length && item.fields.every(f=>safeKey(f.key)), 'SCHEMA_INVALID','Invalid feature schema.')
      // Secret defaults never leave the parser boundary, even when a caller passes an unexpected property.
      for(const field of item.fields) { invariant(parseConfigType(field.type)!==null&&(field.declaredType===undefined||parseConfigType(field.declaredType)!==null),'SCHEMA_INVALID','Unsupported configuration type.'); invariant(field.required===undefined||typeof field.required==='boolean','SCHEMA_INVALID','Invalid required metadata.'); invariant(field.hasDefaultValue===undefined||typeof field.hasDefaultValue==='boolean','SCHEMA_INVALID','Invalid default-presence metadata.') }
      for(const field of item.fields) if(isSecret(field)) { delete field.defaultValue; delete field.value; delete field.yamlText }
      if(next.has(item.id)) duplicates.add(item.id)
      next.set(item.id,item)
    }
    for(const id of duplicates) next.get(id).conflict = true
    this.inventory = next
  }
  feature(id) {
    invariant(isUuid(id), 'IDENTITY_INVALID','Use a canonical feature UUID.')
    const feature = this.inventory.get(id)
    invariant(feature, 'NOT_FOUND','The script is no longer available.',404)
    return feature
  }
  displayBindingMatches(feature,row) { return Boolean(row&&row.libraryId===feature.libraryId&&row.relativePath===feature.relativePath) }
  state(feature,row) {
    if(row?.state==='disabled')return 'disabled'

    if(feature.conflict||row&&!this.displayBindingMatches(feature,row))return'conflict'
    return row?.state === 'disabled' ? 'disabled' : 'enabled'
  }
  configuration(feature,row = this.repository.read(feature.id)) {
    const bound = !feature.conflict && (!row || this.displayBindingMatches(feature,row))
    const missingRequiredFields = feature.fields.filter(field => {
      if(field.required !== true) return false
      if(isSecret(field)) {
        const stored = bound && this.repository.secretExists(feature.id,field.key)
        return stored ? !(this.repository.secretValuePresent?.(feature.id,field.key) ?? true) : field.hasDefaultValue !== true
      }
      const value = bound && row && own(row.values,field.key) ? row.values[field.key] : field.defaultValue
      return !isConfigValuePresent(field.type,value)
    }).map(field => field.key)
    const adjustmentFields=feature.fields.filter(field=>fieldNeedsAdjustment(field,row)).map(field=>field.key)
    return {configurationState: adjustmentFields.length ? 'needs-adjustment' : missingRequiredFields.length ? 'needs-configuration' : 'ready', missingRequiredFields,adjustmentFields}
  }
  /** Resolves the full command title, including searchable words hidden in its display label. */
  commandTitle(feature,row) {
    const bound= !feature.conflict && this.displayBindingMatches(feature,row)
    return (bound?row.aliases?.['']:null) || feature.name || ''
  }
  summary(feature,row = this.repository.read(feature.id)) {
    const title=this.commandTitle(feature,row),fileName=path.basename(feature.relativePath)
    const name=simpleName(title,{hiddenKeywordsOnly:true}).trim() || title || fileName
    return {revision:this.revision(feature,row),id:feature.id,rootId:feature.libraryId,sourceKind:['private','public'].includes(feature.sourceKind)?feature.sourceKind:'unknown',canExportScriptPackage:feature.sourceKind==='private'&&feature.canExportScriptPackage===true&&!feature.conflict,rootLabel:typeof feature.root==='string'&&feature.root?path.resolve(feature.root):feature.rootLabel||('库 · '+feature.libraryId.slice(0,8)),displayId:this.displayId(feature.id),idEncoding:this.displayId(feature.id)===feature.id?'uuid':'base62',name,fileName,relativePath:feature.relativePath,group:feature.group || feature.relativePath.split('/')[0],state:this.state(feature,row),...this.configuration(feature,row),description:feature.description || '',fieldCount:feature.fields.length}
  }
  locate({id,idEncoding,fieldKey}={}) {
    if(this.unidentified?.has(id))return this.unidentified.locate(id,fieldKey)
    invariant(typeof id==='string'&&id.length<=64&&[undefined,'uuid','base62','legacy'].includes(idEncoding),'NOT_FOUND','The requested script locator is invalid.',404)
    let matches=[]
    if(idEncoding==='base62'){const canonical=canonicalBase62FeatureId(id);if(canonical)matches=[...this.inventory.values()].filter(f=>f.id===canonical)}
    else if(idEncoding==='uuid'||idEncoding==='legacy'){const canonical=canonicalFeatureId(id);if(canonical&&(idEncoding!=='uuid'||id.length===32||id.length===36))matches=[...this.inventory.values()].filter(f=>f.id===canonical)}
    else matches=[...this.inventory.values()].filter(f=>matchesFeatureIdQuery(f.id,id))
    invariant(matches.length===1&&(!matches[0].conflict||matches[0].protectedIdentityPending===true),'NOT_FOUND','The requested script is missing or ambiguous.',404)
    const feature=matches[0]
    invariant(fieldKey===undefined||typeof fieldKey==='string'&&feature.fields.some(f=>f.key===fieldKey),'NOT_FOUND','The requested configuration field is unavailable.',404)
    return {id:feature.id,...(fieldKey?{fieldKey}:{}),script:this.summary(feature)}
  }
  list(query = '', cursor = '', limit = 100) {
    if(query && typeof query === 'object') { ({query='',cursor='',limit=100}=query) }
    invariant(typeof query === 'string' && query.length <= 256, 'INVALID_QUERY','Search is too long.')
    limit = Math.min(200,Math.max(1,Number(limit)||100))
    const offset = cursor === '' || cursor == null ? 0 : Number(cursor)
    invariant(Number.isSafeInteger(offset) && offset >= 0,'INVALID_CURSOR','Invalid page cursor.')
    const locale=this.locale(), fold=value=>String(value??'').normalize('NFC').toLocaleLowerCase(locale)
    const term=fold(query), rows=new Map(this.repository.rows().map(row=>[row.id,row]))
    const compare=new Intl.Collator(locale,{numeric:true}).compare
    // Index presentation names only, never fields, values, credentials or subcommands.
    const searchNames=item=>{
      const feature=this.inventory.get(item.id)
      if(!feature)return this.unidentified?.searchNames?.(item.id) || []
      return [this.commandTitle(feature,rows.get(item.id)),feature.name,...(feature.searchNames||[])]
    }
    const all=[...[...this.inventory.values()].map(feature=>this.summary(feature,rows.get(feature.id))),...(this.unidentified?.summaries()||[])]
      .filter(item=>!term || matchesFeatureIdQuery(item.id,query) || [item.name,item.fileName,...searchNames(item)].some(value=>fold(value).includes(term)))
      .sort((a,b)=>compare(a.group,b.group)||compare(a.name,b.name)||(a.id<b.id?-1:a.id>b.id?1:0))
    return {items:all.slice(offset,offset+limit),nextCursor:offset+limit<all.length?String(offset+limit):null,total:all.length}
  }
  details(id) {
    if(this.unidentified?.has(id))return this.unidentified.details(id)
    const feature = this.feature(id), storedRow = this.repository.read(id), revision = this.revision(feature,storedRow)
    const bindingConflict = feature.conflict || storedRow && !this.displayBindingMatches(feature,storedRow)
    const row = bindingConflict ? undefined : storedRow
    const missing = new Set(this.configuration(feature,storedRow).missingRequiredFields)
    const fields = feature.fields.map(field => {
      const result = {key:field.key,type:field.type,required:field.required===true,isMissing:missing.has(field.key),declaredType:field.declaredType,label:field.label || field.key,description:field.description || '',isSecret:isSecret(field),hasOverride:false,needsAdjustment:fieldNeedsAdjustment(field,row)}
      if(isSecret(field)) { const stored=!bindingConflict && this.repository.secretExists(id,field.key); return {...result,hasOverride:stored,hasDefaultValue:field.hasDefaultValue===true,hasValue:stored && (this.repository.secretValuePresent?.(id,field.key) ?? true)} }
      const hasOverride = Boolean(row && own(row.values,field.key))
      if(own(field,'defaultValue')) result.defaultValue = clone(field.defaultValue)
      if(hasOverride) result.value=clone(row.values[field.key])
      else if(own(field,'defaultValue')) result.value=clone(field.defaultValue)
      result.hasOverride=hasOverride
      if(isYaml(field)) result.yamlText = (!bindingConflict ? this.repository.yaml(id,field.key) : undefined) ?? formatConfigYaml(result.value ?? null)
      return result
    })
    const firstYaml=fields.find(isYaml), state=this.state(feature,storedRow)
    return {script:this.summary(feature,storedRow),revision,isNewConfiguration:!storedRow,childAliases:(feature.subcommands||[]).map(selector=>({selector,sourceName:selector,alias:!bindingConflict&&typeof row?.aliases?.[selector]==='string'?row.aliases[selector]:null})),origin:this.origin(feature),mainAlias:!bindingConflict ? row?.aliases?.['']??null : null,fields,yaml:firstYaml?{key:firstYaml.key,text:firstYaml.yamlText,revision,diagnostics:[]}:null,editor:this.host.editorCapability?.() || {available:false,label:'External editor',reason:'Host editor bridge is not connected.'},warnings:[...(this.host.configurationRefreshWarnings?.(id)||[]),...(state==='conflict'?['Stored identity or field types conflict with current declarations. Reset or correct the affected values.']:[])],hostMode:this.hostMode}
  }
  makePlan(id, body) {
    const feature=this.feature(id), old=this.repository.read(id)
    invariant(!feature.conflict && (!old||this.displayBindingMatches(feature,old)),'IDENTITY_CONFLICT','The script identity requires explicit conflict resolution.',409)
    invariant(onlyKeys(body,['revision','changes','state','aliases','mainAlias','childAliases']) && typeof body.revision==='string' && /^\d+:[a-f0-9]{24}$/.test(body.revision),'REVISION_REQUIRED','A current revision is required.',409)
    invariant(this.revision(feature,old)===body.revision,'REVISION_CONFLICT','Configuration changed. Reload before saving.',409)
    const values=clone(old?.values||{}), aliases=clone(old?.aliases||{}), secrets=[], yamlChanges=[]
    invariant(Array.isArray(body.changes) && body.changes.length<=128 && new Set(body.changes.map(c=>c.key)).size===body.changes.length,'INVALID_CHANGES','Invalid field changes.')
    for(const change of body.changes) {
      invariant(onlyKeys(change,['key','op','value','yamlText']) && (change.op!=='reset' || !own(change,'value') && !own(change,'yamlText')), 'INVALID_CHANGES','Invalid field change properties.')
      const field=feature.fields.find(field=>field.key===change.key)
      invariant(field && ['set','reset'].includes(change.op),'INVALID_FIELD','Unknown field or operation.')
      if(isSecret(field)) {
        if(id === '194e5d26-c8d7-4241-a503-bd7ccf25712e' && change.key === 'contentPassword' && change.op === 'set') {
          invariant(this.host.capabilities?.contentEncryptionV1 === true, 'PRODUCTION_BRIDGE_UNAVAILABLE',
            '请先更新配套程序后再设置内容加密密码, 当前版本无法保证原密码不被保存.', 503)
        }
        invariant(!own(change,'yamlText'),'INVALID_CHANGES','Secret fields cannot have YAML text.')
        if(own(values,change.key)) {
          invariant(change.op==='reset','CONFIGURATION_CONFLICT','Reset the old ordinary override before using this field as a secret.',409)
          delete values[change.key]
          yamlChanges.push({key:change.key,text:null})
        }
        invariant(change.op==='reset' || typeof change.value==='string' && change.value.length<=32768 && !change.value.includes('\0'),'INVALID_VALUE','Invalid secret field value.',422)
        secrets.push({key:change.key,op:change.op,...(change.op==='set'?{value:change.value}:{})})
        continue
      }
      if(change.op==='reset') { delete values[change.key]; yamlChanges.push({key:change.key,text:null}); continue }
      invariant(validField(field,change.value),'INVALID_VALUE','A field does not match its declared type.',422)
      if(isYaml(field)) {
        validateJsonValue(change.value)
        if(own(change,'yamlText')) invariant(typeof change.yamlText==='string' && isDeepStrictEqual(parseConfigYaml(change.yamlText),change.value),'YAML_VALUE_MISMATCH','YAML text and parsed value do not match.',422)
      } else invariant(!own(change,'yamlText'),'INVALID_CHANGES','Scalar fields cannot have YAML text.')
      values[change.key]=clone(change.value)
      if(isYaml(field)) yamlChanges.push({key:change.key,text:typeof change.yamlText==='string'?change.yamlText:formatConfigYaml(change.value)})
    }
    if(body.aliases!==undefined) {
      invariant(body.aliases && typeof body.aliases==='object' && !Array.isArray(body.aliases) && Object.keys(body.aliases).length<=512,'INVALID_ALIASES','Invalid command aliases.')
      for(const [key,value] of Object.entries(body.aliases)) invariant((key==='' || (feature.subcommands||[]).includes(key)) && typeof value==='string' && value.trim() && value.length<=8192,'INVALID_ALIASES','Invalid command alias.')
      for(const key of Object.keys(aliases)) delete aliases[key]
      Object.assign(aliases,body.aliases)
    }
    if(own(body,'childAliases')) {
      invariant(Array.isArray(body.childAliases)&&body.childAliases.length<=512&&new Set(body.childAliases.map(item=>item.selector)).size===body.childAliases.length,'INVALID_ALIASES','Invalid child aliases.')
      for(const item of body.childAliases){
        invariant(onlyKeys(item,['selector','alias'])&&typeof item.selector==='string'&&(feature.subcommands||[]).includes(item.selector)&&!['__proto__','constructor','prototype'].includes(item.selector)&&(item.alias===null||typeof item.alias==='string'&&item.alias.trim()&&item.alias.length<=8192),'INVALID_ALIASES','Invalid child alias or immutable selector.')
        if(item.alias===null)delete aliases[item.selector];else aliases[item.selector]=item.alias
      }
    }
    if(own(body,'mainAlias')) {
      invariant(body.mainAlias===null || typeof body.mainAlias==='string' && body.mainAlias.trim() && body.mainAlias.length<=8192,'INVALID_ALIASES','Invalid main command alias.')
      if(body.mainAlias===null)delete aliases[''];else aliases['']=body.mainAlias
    }
    // Removed ordinary fields remain retained history; only current declarations are returned to execution/UI.
    for(const field of feature.fields) if(!isSecret(field) && own(values,field.key)) invariant(!fieldNeedsAdjustment(field,{values,backupMetadata:metadataForSave(feature,old,body.changes)}),'CONFIGURATION_CONFLICT','Correct or reset stored fields whose types have changed.',409)
    const state=body.state??(old?.state==='disabled'?'disabled':'enabled')
    invariant(['enabled','disabled'].includes(state),'INVALID_STATE','Save requires enabled or disabled state.')
    if(feature.cronField) {
      const field=feature.fields.find(field=>field.key===feature.cronField)
      const cron=own(values,feature.cronField)?values[feature.cronField]:field?.defaultValue
      invariant(typeof this.scheduleValidator==='function','CRON_VALIDATOR_UNAVAILABLE','The existing schedule validator is unavailable.',503)
      if(!(field?.required===true && !isConfigValuePresent(field.type,cron))) {
        invariant(typeof cron==='string','CRON_INVALID','The schedule field must have a static string value.',422)
        this.scheduleValidator(cron)
      } // A missing required schedule may be saved; no scheduling is allowed until configured.
    }
    return {id,libraryId:feature.libraryId,relativePath:feature.relativePath,expectedRevision:old?.revision||'0',row:{values,aliases,state},secrets,yamlChanges,...(this.host.capabilities?.backup===true?{retiredSecretResets:body.changes.filter(change=>secretField(old?.backupMetadata?.types?.[change.key])&&!isSecret(feature.fields.find(field=>field.key===change.key))).map(change=>change.key)}:{}),...(this.host.capabilities?.backup===true?{backupMetadata:metadataForSave(feature,old,body.changes)}:{})}
  }
  async save(id,body,context={}) {
    this.host.assertMutationAllowed?.()
    if(this.unidentified?.has(id))return this.unidentified.save(id,body,context)
    invariant(onlyKeys(body,['revision','changes','state','aliases','mainAlias','childAliases']),'INVALID_CHANGES','Invalid save properties.')
    return (await this.saveBatch([{...body,id}],context))[0]
  }
  async saveBatch(requests,context={}) {
    this.host.assertMutationAllowed?.()
    const generation=this.host.generation??0
    const work=async()=>{
      this.host.assertMutationAllowed?.()
      context.assertAuthorized?.()
      invariant(!this.backup?.hasRestoreBarrier(),'BACKUP_RESTORE_PENDING','Resolve the pending restoration before changing configuration.',409)
      this.assertGeneration(generation)
      invariant(Array.isArray(requests) && requests.length>0 && requests.length<=20000,'INVALID_BATCH','Invalid configuration batch.')
      const plans=requests.map(({id,...body})=>{
        const plan=this.makePlan(id,body)
        if(context.manualChoice===true && body.state!==undefined && this.host.capabilities?.backup===true)plan.choice={enabledPreference:body.state==='enabled',source:'manual'}
        return plan
      })
      context.assertAuthorized?.()
      this.assertGeneration(generation)
      this.mutationActive=true
      try {
      const committed=await this.repository.commit(plans,context)
      if(this.repository.lastCommitContentChanged!==false)this.backup?.schedule()
      const responses=[]
      for(const plan of plans) {
        let result
        try { result=this.details(plan.id) }
        catch { result={committed:true,id:plan.id,revision:committed.find(item=>item.id===plan.id).revision,requiresReload:true,warnings:['Configuration was saved, but the current view could not be loaded. Reload before editing.']} }
        try {
          const notice=context.skipNotify ? undefined : await this.host.notifyCommitted?.({id:plan.id,file:this.feature(plan.id).file,revision:result.revision})
          if(Array.isArray(notice?.warnings))for(const warning of notice.warnings)if(typeof warning==='string'&&warning.length<=500&&!result.warnings.includes(warning))result.warnings.push(warning)
        }
        catch { result.warnings.push('Configuration was saved; runtime refresh failed and must be retried.') }
        this.emit('change',{type:'changed',id:plan.id,revision:result.revision})
        responses.push(result)
      }
      return responses
      } finally { this.mutationActive=false }
    }
    const current=this.operation.then(work,work)
    this.operation=current.catch(()=>{})
    return current
  }
  parseYaml(id,body,context={}) {
    if(this.unidentified?.has(id))return this.unidentified.parseYaml(id,body,context)
    context.assertAuthorized?.()
    const feature=this.feature(id)
    const key=body.key ?? body.fieldKey ?? feature.fields.find(isYaml)?.key
    invariant(feature.fields.some(f=>f.key===key&&isYaml(f)),'INVALID_FIELD','Choose a declared YAML field.')
    return checkConfigYaml(body.text)
  }
  saveYaml(id,body,context={}) {
    if(this.unidentified?.has(id))return this.unidentified.saveYaml(id,body,context)
    context.assertAuthorized?.()
    const feature=this.feature(id), key=body.key ?? body.fieldKey ?? feature.fields.find(isYaml)?.key
    invariant(feature.fields.some(f=>f.key===key&&isYaml(f)),'INVALID_FIELD','Choose a declared YAML field.')
    const value=parseConfigYaml(body.text)
    return this.save(id,{revision:body.revision,changes:[{key,op:'set',value,yamlText:body.text}]},context)
  }
  async openEditor(id,body={},context={}) {
    context.assertAuthorized?.()
    this.assertGeneration(this.host.generation??0)
    const feature=this.feature(id), key=body.key ?? body.fieldKey
    invariant(key && feature.fields.some(f=>f.key===key&&isYaml(f)),'INVALID_FIELD','Choose a declared YAML field.')
    invariant(this.editorSessions,'EDITOR_UNAVAILABLE','The host editor bridge is not connected.',503)
    return this.editorSessions.open(id,key,context)
  }
  previewImport(document) {
    invariant(onlyKeys(document,['format','entries']) && document.format===1 && Array.isArray(document.entries) && document.entries.length<=20000,'INVALID_IMPORT','Invalid portable configuration document.')
    const seen=new Set(),requests=[],skipped=[]
    for(const entry of document.entries) {
      invariant(onlyKeys(entry,['id','libraryId','relativePath','values','aliases']),'INVALID_IMPORT','Invalid imported properties; authorization state cannot be imported.')
      const id=canonicalFeatureId(entry.id)
      invariant(id && !seen.has(id),'INVALID_IMPORT','Duplicate or invalid imported identity.')
      seen.add(id)
      const feature=this.inventory.get(id)
      if(!feature || feature.libraryId!==entry.libraryId || feature.relativePath!==entry.relativePath) {skipped.push({id,reason:'identity-unavailable'});continue}
      const current=this.details(id)
      if(!['enabled','disabled'].includes(current.script.state)) {skipped.push({id,reason:'identity-conflict'});continue}
      invariant(entry.values&&typeof entry.values==='object'&&!Array.isArray(entry.values)&&entry.aliases&&typeof entry.aliases==='object'&&!Array.isArray(entry.aliases),'INVALID_IMPORT','Invalid imported values or aliases.')
      const fields=new Map(feature.fields.map(field=>[field.key,field]))
      for(const key of Object.keys(entry.values))invariant(fields.has(key)&&!isSecret(fields.get(key)),'INVALID_IMPORT','Import contains unknown or secret fields.')
      const changes=feature.fields.filter(field=>!isSecret(field)).map(field=>own(entry.values,field.key)?{key:field.key,op:'set',value:entry.values[field.key]}:{key:field.key,op:'reset'})
      const request={id,revision:current.revision,aliases:entry.aliases,changes}
      const {id:target,...body}=request
      this.makePlan(target,body)
      requests.push(request)
    }
    return {format:1,requests,skipped,warnings:['Review ordinary values and aliases before applying. Credentials and execution authorization are never imported.']}
  }

  exportConfiguration() {
    const features=[]
    for(const feature of this.inventory.values()) {
      const row=this.repository.read(feature.id)
      if(!row || this.state(feature,row)==='conflict') continue
      const values=Object.fromEntries(feature.fields.filter(f=>!isSecret(f)&&own(row.values,f.key)).map(f=>[f.key,clone(row.values[f.key])]))
      features.push({id:row.id,libraryId:row.libraryId,relativePath:row.relativePath,values,aliases:clone(row.aliases)})
    }
    return {format:1,entries:features}
  }
}
