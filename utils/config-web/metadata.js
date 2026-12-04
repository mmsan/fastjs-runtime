/** Supplementary static header/i18n parsing for configuration, with no module evaluation. */
import {parseDocument} from 'yaml'
import {invariant} from './errors.js'
import {parseStrictJson} from './http.js'
const normalizeLocale=value=>{const text=String(value||'en').trim().replaceAll('_','-');if(/^zh-(TW|HK|MO|Hant)$/i.test(text))return 'zh-TW';if(/^zh/i.test(text))return 'zh-CN';return text.split('-')[0].toLowerCase()}
export function scheduleReference(source,fields) {
  let at=source.charCodeAt(0)===0xfeff?1:0
  const comments=[]
  if(source.startsWith('#!',at)){const end=source.indexOf('\n',at);at=end<0?source.length:end+1}
  while(at<source.length) {
    while(/\s/u.test(source[at]||''))at++
    if(source.startsWith('//',at)) {
      const end=source.slice(at).search(/[\r\n\u2028\u2029]/u),stop=end<0?source.length:at+end
      const text=source.slice(at+2,stop)
      if(/^\s*@config(?:\s|$)/.test(text))break
      comments.push(text);at=stop
    } else if(source.startsWith('/*',at)) {const end=source.indexOf('*/',at+2);if(end<0)break;at=end+2}
    else break
  }
  const annotation=comments.find(text=>/^\s*@cron\s+/.test(text))
  if(!annotation)return {}
  const sourceCron=annotation.replace(/^\s*@cron\s+/,'').trim(),match=/^\$\{([^{}\s]+)\}$/.exec(sourceCron)
  invariant(!sourceCron.includes('${')||match,'CRON_INVALID','@cron permits only one whole-value configuration reference.',422)
  if(!match)return {sourceCron}
  invariant(fields.some(field=>field.key===match[1]&&field.type==='string'),'CRON_INVALID','@cron must reference one declared string configuration field.',422)
  return {sourceCron,cronField:match[1]}
}
export function parseConfigTranslations(text) {
  const document=parseDocument(text,{schema:'core',strict:true,uniqueKeys:true,prettyErrors:false})
  invariant(!document.errors.length&&!document.warnings.length,'I18N_INVALID','Invalid configuration translation resource.',422)
  const value=document.toJS({maxAliasCount:0})
  // Reuse the bounded duplicate-key/unsafe-key-safe JSON grammar, with the 2MiB envelope limit.
  return parseStrictJson(JSON.stringify(value))
}
function select(source,translations,locale,defaultLocale) {
  const values={}
  if(translations&&typeof translations==='object'&&!Array.isArray(translations))for(const [key,value] of Object.entries(translations)) {
    if(key.startsWith('@'))continue
    const normalized=normalizeLocale(key)
    invariant(!Object.hasOwn(values,normalized),'I18N_INVALID','Duplicate normalized translation locale.',422)
    if(typeof value==='string'&&value.trim())values[normalized]=value
  }
  const requested=normalizeLocale(locale),original=normalizeLocale(defaultLocale)
  if(values[requested])return values[requested]
  if(requested===original&&source?.trim())return source
  if(requested==='zh-TW'){if(values['zh-CN'])return values['zh-CN'];if(original==='zh-CN'&&source?.trim())return source}
  return values.en || source || ''
}
export function localizeConfigFeature(feature,resource,locale='en') {
  if(!resource)return feature
  const token=feature.commandI18nId||String(feature.name||'').trim().split(/\s+/)[0],command=resource.cmd?.[token]
  const result={...feature,fields:feature.fields.map(field=>({...field,
    label:select(field.label,resource.config?.[field.key]?.label,locale,resource.defaultLocale),
    description:select(field.description,resource.config?.[field.key]?.desc,locale,resource.defaultLocale)}))}
  result.description=select(feature.description,command?.['@desc'],locale,resource.defaultLocale)
  result.name=select(feature.name,command,locale,resource.defaultLocale)
  return result
}
