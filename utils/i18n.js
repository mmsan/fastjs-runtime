import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import YAML from 'yaml'
import {scriptCommandTitles} from './feature-metadata.js'

// Keep deferred text IDs and last-valid resources shared across utility hot reloads.
const state = globalThis[Symbol.for('fast.i18n.state')] ??= {texts: new Map(), resources: new Map(), nextId: 0}
const {texts, resources} = state
const commandSources = state.commandSources ??= new Map()
const marker = /\{\{i18n:(\d+)\}\}/g
const defaults = ['en', 'zh-CN', 'zh-TW', 'es', 'ja', 'de', 'fr', 'ko']

/** Normalizes a language tag without restricting resource languages. */
export function normalizeLocale(locale) {
  const value = String(locale || '').trim().replace(/_/g, '-')
  if(/^zh(?:-|$)/i.test(value)) return /^zh-(?:TW|HK|MO|Hant)(?:-|$)/i.test(value) ? 'zh-TW' : 'zh-CN'
  return value.split('-')[0].toLowerCase() || 'en'
}

/** Returns languages advertised by WPF, or the compatibility defaults. */
export function supportedLocales(locales) {
  const source = Array.isArray(locales) && locales.length ? locales : defaults
  return [...new Set(source.filter(Boolean).map(normalizeLocale))]
}

/** Resolves a language map with source text in its declared default language. */
export function translate(values, locale, source, defaultLocale = 'en') {
  const requested = normalizeLocale(locale)
  const originalLocale = normalizeLocale(defaultLocale)
  if(requested === originalLocale) return source
  const candidates = requested === 'zh-TW' ? [requested, 'zh-CN', 'en'] : [requested, 'en']
  for(const candidate of candidates) {
    const value = candidate === originalLocale ? source : values?.[candidate]
    if(typeof value === 'string' && value.trim()) return value
  }
  return source
}

/** Loads an optional adjacent YAML file, retaining the last valid data on failure. */
export function loadI18n(filePath) {
  const source = path.resolve(filePath)
  const resource = source.replace(/\.[^.\\/]+$/, '.i18n.yml')
  const previous = resources.get(source)
  let stat
  try { stat = fs.statSync(resource) } catch(error) {
    if(error.code !== 'ENOENT') globalThis.f?.error?.(error, true)
    return previous?.data || null
  }
  if(previous?.mtimeMs === stat.mtimeMs && previous?.size === stat.size) return previous.data
  try {
    const document = YAML.parseDocument(fs.readFileSync(resource, 'utf8'), {uniqueKeys: true})
    if(document.errors.length) throw document.errors[0]
    const data = document.toJS()
    if(!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected YAML mapping')
    resources.set(source, {mtimeMs: stat.mtimeMs, size: stat.size, data})
    return data
  } catch(error) {
    resources.set(source, {mtimeMs: stat.mtimeMs, size: stat.size, data: previous?.data || null})
    globalThis.f?.error?.(`Invalid i18n resource ${resource}: ${error.message}`, true)
    return previous?.data || null
  }
}

/** Invalidates source IDs and companion resources while retaining the last valid YAML. */
export function invalidateI18n(filePath) {
  const normalize = value => process.platform === 'win32' ? value.toLowerCase() : value
  const changed = normalize(path.resolve(filePath))
  const matches = source => changed === normalize(source) || changed === normalize(source.replace(/\.[^.\\/]+$/, '.i18n.yml'))
  for(const source of commandSources.keys()) if(matches(source)) commandSources.delete(source)
  for(const [source, entry] of resources) if(matches(source)) entry.mtimeMs = -1
}

/** Reads command IDs without evaluating the source, caching unchanged files. */
function commandId(filePath, sourceTitle) {
  const file = path.resolve(filePath)
  try {
    const stat = fs.statSync(file)
    let entry = commandSources.get(file)
    if(!entry || entry.mtimeMs !== stat.mtimeMs || entry.size !== stat.size) {
      const scan = scriptCommandTitles(fs.readFileSync(file, 'utf8'))
      entry = {mtimeMs: stat.mtimeMs, size: stat.size, commands: scan.diagnostics.some(item => item.code !== 'DYNAMIC_COMMAND_ID') ? [] : scan.commands}
      commandSources.set(file, entry)
    }
    const title = String(sourceTitle)
    const exact = entry.commands.find(command => command.title === title)
    if(exact) return exact.id
    const trimmed = entry.commands.filter(command => command.title.trim() === title.trim())
    if(trimmed.length) return trimmed.every(command => command.id === trimmed[0].id) ? trimmed[0].id : null
    const dynamic = entry.commands.filter(command => {
      const offset = command.title.indexOf('${')
      return offset > 0 && title.startsWith(command.title.slice(0, offset))
    })
    return dynamic.length === 1 ? dynamic[0].id : undefined
  } catch { return undefined }
}

/** Translates a command title using its declared ID or legacy first token. */
export function translateCmd(filePath, sourceTitle, locale) {
  const resource = loadI18n(filePath)
  const declared = commandId(filePath, sourceTitle)
  if(declared === null) return sourceTitle
  const id = declared || String(sourceTitle).trim().split(/\s+/)[0]
  // Match the Host command-name fallback without changing ordinary text translation.
  const values = resource?.cmd?.[id]
  const requested = normalizeLocale(locale)
  const defaultLocale = normalizeLocale(resource?.defaultLocale || 'en')
  const nonblank = value => typeof value === 'string' && value.trim()
  if(nonblank(values?.[requested])) return values[requested]
  if(requested === defaultLocale && nonblank(sourceTitle)) return sourceTitle
  if(requested === 'zh-TW') {
    if(nonblank(values?.['zh-CN'])) return values['zh-CN']
    if(defaultLocale === 'zh-CN' && nonblank(sourceTitle)) return sourceTitle
  }
  if(nonblank(values?.en)) return values.en
  return sourceTitle
}

/** Translates one source literal using its calling file's companion resource. */
export function translateText(sourceText, locale) {
  if(typeof sourceText !== 'string') throw new TypeError('f.t expects a string')
  const caller = (new Error().stack || '').split('\n').slice(1).map(line => {
    const match = line.match(/(file:\/\/\/.*?\.js(?:[?#][^\s)]*)?|[A-Za-z]:[\\/].*?\.js|\/.*?\.js):\d+:\d+/)
    // Reload URLs identify the same physical companion resource.
    return match?.[1]?.startsWith('file:') ? fileURLToPath(new URL(match[1])) : match?.[1]
  }).find(file => file && !['i18n.js', 'f.js'].includes(path.basename(file)))
  if(!caller) return sourceText
  const resource = loadI18n(caller)
  return translate(resource?.text?.[sourceText], locale, sourceText, resource?.defaultLocale)
}

/** Deferred text resolved at the process output boundary. */
export class I18nText {
  /** Constructs a deferred value in the legacy positional language order. */
  constructor(en, zhCN, zhTW, es, ja, de, fr, ko) {
    this.text = {en, 'zh-CN': zhCN, 'zh-TW': zhTW, es, ja, de, fr, ko}
    this.id = ++state.nextId
    texts.set(this.id, this)
  }

  /** Returns the best available translation. */
  get(locale) { return this.text[normalizeLocale(locale)] || this.text.en || '' }

  /** Returns a process-local marker for late resolution. */
  [Symbol.toPrimitive]() { return `{{i18n:${this.id}}}` }

  /** Returns a process-local marker for late resolution. */
  toString() { return `{{i18n:${this.id}}}` }
}

/** Resolves every deferred translation marker in a string. */
export function resolveI18n(value, locale) {
  return typeof value === 'string' ? value.replace(marker, (match, id) => texts.get(Number(id))?.get(locale) ?? match) : value
}
