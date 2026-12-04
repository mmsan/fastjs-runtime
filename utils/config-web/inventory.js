/** Read-only static discovery. No script import/evaluation, identity stamping, credential files, or user-data migration. */
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {parseFeatureSource,featureDirectories} from '../feature-metadata.js'
import {parseStrictJson} from './http.js'
import {invariant} from './errors.js'
import {scheduleReference,parseConfigTranslations,localizeConfigFeature} from './metadata.js'
const translationCache=globalThis[Symbol.for('fast.configWeb.translationCache')] ||= new Map()
const presentationSources=new WeakMap()
/** Update presentation without changing the verified identity, schema, or authority. */
export function applyConfigFeatureLocale(source,locale,target=source) {
  const presentation=presentationSources.get(source)
  if(!presentation)return
  const localized=localizeConfigFeature(presentation.feature,presentation.resource,locale)
  target.name=localized.name;target.description=localized.description
  const fields=new Map(localized.fields.map(field=>[field.key,field]))
  for(const field of target.fields) {
    const match=fields.get(field.key)
    if(match){field.label=match.label;field.description=match.description}
  }
}
export const configSourceKind=runtime=>runtime===true?'public':runtime===false?'private':'unknown'
const normalizedPath=value=>process.platform==='win32'?path.resolve(value).toLowerCase():path.resolve(value)
const samePath=(left,right)=>normalizedPath(left)===normalizedPath(right)
const withinRoot=(file,root)=>{const relative=path.relative(normalizedPath(root),normalizedPath(file));return relative===''||relative!=='..'&&!relative.startsWith(`..${path.sep}`)&&!path.isAbsolute(relative)}
/** Export entrypoints must recheck current registration; display labels never grant authority. */
export function assertPrivateScriptPackageSource(feature,roots) {
  const permitted=ok=>invariant(ok,'SCRIPT_PACKAGE_SOURCE_FORBIDDEN','Only scripts in a registered private application library can be exported.',403)
  permitted(feature?.sourceKind==='private'&&typeof feature.file==='string'&&typeof feature.root==='string'&&Array.isArray(roots)&&roots.length>0)
  try {
    const registered=roots.map(configured=>{
      const declared=path.resolve(configured.path),physical=fs.realpathSync(declared)
      permitted(samePath(declared,physical)&&fs.statSync(physical).isDirectory())
      return {path:physical,runtime:configured.runtime}
    })
    const root=fs.realpathSync(feature.root),file=fs.realpathSync(feature.file),info=fs.lstatSync(feature.file)
    permitted(samePath(root,feature.root)&&samePath(file,feature.file)&&info.isFile()&&!info.isSymbolicLink()&&info.nlink===1)
    const matching=registered.filter(configured=>samePath(configured.path,root))
    permitted(matching.length===1&&matching[0].runtime===false)
    permitted(!registered.some(configured=>configured.runtime!==false&&withinRoot(file,configured.path)))
    permitted(withinRoot(file,root)&&!samePath(file,root)&&path.relative(root,file).split(path.sep).join('/')===feature.relativePath)
    permitted(readConfigPackage(root).fastgoto?.libraryId===feature.libraryId)
    return file
  } catch(error) {
    if(error?.code==='SCRIPT_PACKAGE_SOURCE_FORBIDDEN')throw error
    permitted(false)
  }
}
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value)&&value!=='00000000-0000-0000-0000-000000000000'
export function readConfigSource(file,root,limit=2*1024*1024,withHash=true) {
  const physical=fs.realpathSync(file)
  const normalized=value=>process.platform==='win32'?value.toLowerCase():value
  invariant(normalized(physical)===normalized(file) && normalized(physical).startsWith(normalized(root+path.sep)),'PATH_CONFLICT','A script path escapes its library or contains a link.',409)
  const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0))
  try {
    const before=fs.fstatSync(fd,{bigint:true}),size=Number(before.size)
    invariant(before.isFile()&&before.nlink===1n&&size<=limit,'SOURCE_LIMIT','A source document exceeds the static discovery limit or has multiple links.',422)
    const bytes=Buffer.alloc(size+1),length=fs.readSync(fd,bytes,0,bytes.length,0),after=fs.fstatSync(fd,{bigint:true}),named=fs.lstatSync(file,{bigint:true})
    invariant(length===size&&length<=limit&&after.size===before.size&&after.mtimeNs===before.mtimeNs&&after.ctimeNs===before.ctimeNs&&named.ino===before.ino&&named.dev===before.dev&&named.nlink===1n&&named.mtimeNs===after.mtimeNs&&named.ctimeNs===after.ctimeNs&&!named.isSymbolicLink()&&fs.realpathSync(file)===physical,'SOURCE_CHANGED','A source document changed during discovery.',409)
    const raw=bytes.subarray(0,length),text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw)
    return withHash?{text,bytes:raw,object:`${after.dev}:${after.ino}`,revision:configSourceRevision(after),sha256:createHash('sha256').update(raw).digest('hex')}:text.replace(/^\uFEFF/,'')
  } finally {fs.closeSync(fd)}
}
const readBounded=(file,root,limit=2*1024*1024,withHash=false)=>readConfigSource(file,root,limit,withHash)
export const readConfigPackage=root=>parseStrictJson(readBounded(path.join(root,'package.json'),root))
export const configSourceRevision=stat=>[stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':')
export function configModuleFormat(file,root,pkg,cache=new Map([[root,pkg.type==='module'?'module':'commonjs']])) {
  if(file.endsWith('.mjs'))return 'module'
  if(file.endsWith('.cjs'))return 'commonjs'
  let directory=path.dirname(file),visited=[]
  try {
    while(!cache.has(directory)) {
      if(directory===path.dirname(directory))return 'unknown'
      visited.push(directory)
      const manifest=path.join(directory,'package.json')
      if(fs.existsSync(manifest)){cache.set(directory,parseStrictJson(readBounded(manifest,root,65536)).type==='module'?'module':'commonjs');break}
      directory=path.dirname(directory)
    }
    const format=cache.get(directory)||'unknown';for(const item of visited)cache.set(item,format);return format
  } catch {return 'unknown'}
}
/** Shared bounded parsing for full discovery and a single registered source edit. */
export function readConfigFeature({file,root,libraryId,runtime,roots,locale='en',moduleFormat}) {
  const category=path.relative(root,file).split(path.sep)[0],relativePath=path.relative(root,file).split(path.sep).join('/')
  const sourceRead=readBounded(file,root,2*1024*1024,true),source=sourceRead.text
  const metadata=parseFeatureSource(source,{file,category,rootKey:libraryId,relativePath}),issues=[]
  const missingIdentity=metadata.id===null&&metadata.diagnostics.length===0
  let feature={id:metadata.id,libraryId,relativePath,file,root,moduleFormat,sourceKind:configSourceKind(runtime),canExportScriptPackage:false,sourceRevision:sourceRead.sha256,rootLabel:(runtime?'运行库':'应用库')+' · '+libraryId.slice(0,8),name:metadata.title,commandI18nId:metadata.commandI18nId,description:metadata.description,group:category,subcommands:metadata.subcommands,
    conflict:metadata.diagnostics.length>0,
    fields:metadata.config.map(field=>({key:field.field,type:field.type,required:field.required,hasDefaultValue:field.hasDefaultValue,declaredType:field.declaredType,label:field.label,description:field.desc,...(field.hasDefault&&!field.sensitive?{defaultValue:field.defaultValue}:{})}))}
  try{Object.assign(feature,scheduleReference(source,feature.fields))}catch{feature.conflict=true;issues.push({libraryId,relativePath,code:'CRON_INVALID'})}
  const presentationFeature={...feature,fields:feature.fields.map(field=>({...field}))}
  const resource=file.replace(/\.[^.]+$/,'.i18n.yml')
  let localized=false,selectedResource
  if(fs.existsSync(resource)) {
    try {
      const text=readBounded(resource,root),cached=translationCache.get(resource)
      const parsed=cached?.text===text?cached.parsed:parseConfigTranslations(text)
      feature=localizeConfigFeature(feature,parsed,locale)
      selectedResource=parsed
      translationCache.set(resource,{text,parsed})
      localized=true
    } catch {issues.push({libraryId,relativePath,code:'I18N_INVALID'})}
  }
  if(!localized) {
    try {selectedResource=translationCache.get(resource)?.parsed;feature=localizeConfigFeature(feature,selectedResource,locale)}
    catch {selectedResource=undefined;if(!issues.some(issue=>issue.code==='I18N_INVALID'))issues.push({libraryId,relativePath,code:'I18N_INVALID'})}
  }
  // Static display names only: keep English/source search available in every UI language.
  feature.searchNames=[...new Set([presentationFeature.name,localizeConfigFeature(presentationFeature,selectedResource,'en').name].filter(value=>typeof value==='string'&&value.trim()))]
  presentationSources.set(feature,{feature:presentationFeature,resource:selectedResource})
  if(feature.sourceKind==='private'&&!feature.conflict) {
    try {assertPrivateScriptPackageSource(feature,roots);feature.canExportScriptPackage=true} catch { /* Unknown or changed roots never expose export. */ }
  }
  if(missingIdentity)feature.sourceObject=sourceRead.object
  return {feature,metadata,sourceRead,missingIdentity,issues}
}
export function discoverConfigInventory({roots,locale='en',onSource}) {
  invariant(Array.isArray(roots)&&roots.length>0&&roots.length<=32,'INVENTORY_INVALID','Choose explicit runtime/application roots.')
  const physicalRoots=new Set(),libraries=new Map(),features=[],drafts=[],issues=[],entries=[]
  for(const configured of roots) {
    const root=fs.realpathSync(path.resolve(configured.path))
    invariant(fs.statSync(root).isDirectory()&&!physicalRoots.has(root),'ROOT_CONFLICT','Duplicate physical library roots are not allowed.',409)
    physicalRoots.add(root)
    const pkg=readConfigPackage(root),libraryId=pkg.fastgoto?.libraryId
    invariant(uuid(libraryId),'LIBRARY_ID_INVALID','A library needs an existing canonical UUID.',409)
    invariant(!libraries.has(libraryId)||libraries.get(libraryId)===root,'LIBRARY_ID_CONFLICT','A library UUID is assigned to distinct physical roots.',409)
    libraries.set(libraryId,root)
    const formatCache=new Map([[root,pkg.type==='module'?'module':'commonjs']])
    const moduleFormat=file=>configModuleFormat(file,root,pkg,formatCache)
    for(const category of featureDirectories) {
      const directory=path.join(root,category)
      try {fs.lstatSync(directory)} catch(error) {if(error.code==='ENOENT')continue;throw error}
      const walk=current=>{
        invariant(fs.realpathSync(current)===current&&!fs.lstatSync(current).isSymbolicLink(),'PATH_CONFLICT','Linked feature directories are not allowed.',409)
        for(const entry of fs.readdirSync(current,{withFileTypes:true})) {
          if(entry.name.startsWith('.'))continue
          const file=path.join(current,entry.name),relativePath=path.relative(root,file).split(path.sep).join('/')
          if(entry.isSymbolicLink()){issues.push({libraryId,relativePath,code:'LINK_REJECTED'});continue}
          if(entry.isDirectory()){walk(file);continue}
          if(!entry.isFile()||!/\.(?:c?js|mjs)$/.test(file))continue
          // Existing runtime loader/watch infrastructure is not an executable user feature.
          if(configured.runtime&&['watch/fast-watch.js','node-init/full-screen-bridge.js'].includes(relativePath))continue
          try {
            const {sourceRead,metadata,missingIdentity,feature,issues:sourceIssues}=readConfigFeature({file,root,libraryId,runtime:configured.runtime,roots,locale,moduleFormat:moduleFormat(file)})
            if(!uuid(metadata.id)&&!missingIdentity){issues.push({libraryId,relativePath,code:'IDENTITY_INVALID'});continue}
            entries.push({id:metadata.id,libraryId,relativePath,sourceSha256:sourceRead.sha256})
            onSource?.(file,{revision:sourceRead.revision,object:sourceRead.object,sha256:sourceRead.sha256})
            issues.push(...sourceIssues)
            if(missingIdentity)drafts.push(feature)
            else features.push(feature)
            if(metadata.diagnostics.length)issues.push({libraryId,relativePath,code:'METADATA_CONFLICT'})
          }catch(error){issues.push({libraryId,relativePath,code:error.code||'SOURCE_UNAVAILABLE'})}
          invariant(features.length+drafts.length<=20000,'INVENTORY_LIMIT','The feature inventory exceeds its safe limit.',422)
        }
      }
      walk(directory)
    }
  }
  const counts=new Map()
  for(const feature of features)counts.set(feature.id,(counts.get(feature.id)||0)+1)
  for(const feature of features)if(counts.get(feature.id)>1)feature.conflict=true
  return {features,drafts,issues,entries,libraries:[...libraries.keys()]}
}
