// @id 5A4SG1psadSbEuO64DjkTB
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {performance} from 'node:perf_hooks'
import {fileURLToPath} from 'node:url'
import YAML from 'yaml'
import {normalizeLocale, supportedLocales} from '../utils/i18n.js'

import {featureDirectories, parseFeatureSource, scriptCommandTitles} from '../utils/feature-metadata.js'

// Keep literal f.t calls visible to the scanner, including standalone synchronization.
const f = {t: text => globalThis.f?.t?.(text) ?? text}
const errors = new Set()
const sourceScans = new Map()
const roots = [path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ...(process.env.FAST_CSHARP_PROJECT_ROOT ? [path.resolve(process.env.FAST_CSHARP_PROJECT_ROOT)] : [])]
const snapshotDir = '.i18n'
const ignoredDirs = new Set([snapshotDir, '.git', '.vs', 'bin', 'obj', 'node_modules', 'packages', 'dependencies'])
const syncYieldBudgetMs = 12
let startupSyncActive = false
let startupSyncRequested = false
const pendingChanges = new Set()
let changeTimer

/** Maps C# window code and plain source files to their adjacent resource. */
function companionPath(source) {
  return source.replace(/(?:\.xaml)?\.(?:js|cs)$/, '.i18n.yml')
}

/** Reports accumulated diagnostics once. */
function report() {
  if(!errors.size) return
  globalThis.f?.error?.([...errors].join('\n'), false)
  errors.clear()
}

/** Reads Git HEAD without requiring hooks or a clean working tree. */
function head(root) {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim() }
  catch { return '' }
}

/** Reads the committed version of a source file when no snapshot exists. */
function committed(root, relative) {
  try { return execFileSync('git', ['show', `HEAD:${relative.replaceAll('\\', '/')}`], {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}) }
  catch { return null }
}

/** Extracts static text keys and command IDs from a source file. */
export function extract(source, extension = '.js') {
  const text = new Set()
  const cmd = new Set()
  const duplicates = new Set()
  const textPattern = extension === '.cs' ? /\bT\(\s*"((?:\\.|[^"\\])*)"/g : /\bf\.t\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*\)/g
  for(const match of source.matchAll(textPattern)) {
    try {
      const value = extension === '.cs' ? JSON.parse(`"${match[1]}"`) : match[1] === '`' ? match[2]
        : JSON.parse(match[1] === '"' ? `"${match[2]}"`
          : `"${match[2].replace(/\\'/g, "'").replace(/"/g, '\\"')}"`)
      text.add(value)
    } catch { text.add(match[2]) }
  }
  const commandScan = extension === '.cs'
    ? {titles: [...source.matchAll(/\[Tool\([^\]]*?\bName\s*=\s*"([^"]+)"/g)].map(match => match[1]), diagnostics: []}
    : scriptCommandTitles(source)
  const sourceTitles = new Map()
  for(const command of commandScan.commands || commandScan.titles.map(title => ({title, id: title.trim().split(/\s+/)[0]}))) {
    const {title, id} = command
    if(!id) continue
    if(sourceTitles.has(id) && sourceTitles.get(id).trim().replace(/\s+/g, ' ') !== title.trim().replace(/\s+/g, ' ')) duplicates.add(id)
    sourceTitles.set(id, title)
    cmd.add(id)
  }
  return {text, cmd, duplicates, commandDiagnostics: commandScan.diagnostics}
}

/** Reuse unchanged lexical scans; callers receive independent mutable sets. */
function cachedExtract(file, source, extension) {
  let entry = sourceScans.get(file)
  if(!entry || entry.source !== source || entry.extension !== extension) {
    entry = {source, extension, result: extract(source, extension)}
    sourceScans.set(file, entry)
  }
  const result = entry.result
  return {...result, text: new Set(result.text), cmd: new Set(result.cmd), duplicates: new Set(result.duplicates)}
}

/** Replaces changed bytes only after a complete temporary write. */
function atomicWrite(file, value) {
  if(fs.existsSync(file) && fs.readFileSync(file).equals(Buffer.from(value, 'utf8'))) return
  const temporary = `${file}.${process.pid}.tmp`
  try {
    fs.mkdirSync(path.dirname(file), {recursive: true})
    fs.writeFileSync(temporary, value)
    fs.renameSync(temporary, file)
  } finally {
    if(fs.existsSync(temporary)) fs.unlinkSync(temporary)
  }
}

/** Synchronizes one source and its optional companion YAML. */
function syncFile(root, relative, previous) {
  const sourcePath = path.join(root, relative)
  const current = fs.readFileSync(sourcePath, 'utf8')
  const old = previous ?? committed(root, relative) ?? current
  const extension = path.extname(relative)
  const before = cachedExtract(sourcePath, old, extension)
  const after = current === old ? before : cachedExtract(sourcePath, current, extension)
  const yamlPath = companionPath(sourcePath)
  const commandSource = relative.replaceAll('\\', '/')
  if(extension === '.js' && (!(commandSource.startsWith('cmd/') || commandSource.startsWith('input/')) || !fs.existsSync(yamlPath))) {
    before.cmd.clear()
    after.cmd.clear()
    after.duplicates.clear()
  }
  const snapshot = path.join(root, snapshotDir, relative)
  const label = `${root}: ${relative}`
  const resourceLabel = `${root}: ${path.relative(root, yamlPath)}`
  if(after.commandDiagnostics.length) {
    errors.add(`${label}: ${f.t('Command scanning stopped because the script could not be read reliably. Check its syntax')}: ${after.commandDiagnostics.map(item => item.code).join(', ')}`)
    return
  }
  if(fs.existsSync(yamlPath)) {
    try {
      const doc = YAML.parseDocument(fs.readFileSync(yamlPath, 'utf8'), {uniqueKeys: true})
      if(doc.errors.length) throw doc.errors[0]
      const data = doc.toJS()
      if(!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(f.t('The translation file must contain named entries, not a list or a single value'))
      const commandEntries = data.cmd && typeof data.cmd === 'object' && !Array.isArray(data.cmd) ? data.cmd : {}
      // Non-command features also use cmd for their configuration title and description.
      const category = commandSource.split('/')[0]
      if(extension === '.js' && category !== 'cmd' && category !== 'input' &&
        featureDirectories.includes(category) && Object.keys(commandEntries).length) {
        const titleKey = source => {
          const feature = parseFeatureSource(source, {category, relativePath: commandSource})
          return feature.commandI18nId || feature.title.trim().split(/\s+/)[0]
        }
        after.cmd.add(titleKey(current))
        if(before !== after) before.cmd.add(titleKey(old))
      }
      if(Object.keys(commandEntries).length && !supportedLocales().includes(normalizeLocale(data.defaultLocale || 'en')))
        errors.add(`${resourceLabel}: ${f.t('The translation file uses an unsupported default language. Check its language setting')}: ${data.defaultLocale}`)
      const ambiguous = [...after.duplicates].filter(id => Object.hasOwn(commandEntries, id))
      if(ambiguous.length) errors.add(`${resourceLabel}: ${f.t('Several command titles share the same translation entry. Give them distinct @i18n IDs')}: ${ambiguous.join(', ')}`)
      const commandDiagnostics = [...before.commandDiagnostics, ...after.commandDiagnostics]
      if(commandDiagnostics.length) {
        errors.add(`${label}: ${f.t('The previous script could not be read reliably, so its translations were kept. Check its syntax')}: ${commandDiagnostics.map(item => item.code).join(', ')}`)
        return
      }
      for(const namespace of ['text', 'cmd']) {
        if(namespace === 'cmd' && (!Object.keys(commandEntries).length || commandDiagnostics.length)) continue
        const removed = [...before[namespace]].filter(key => !after[namespace].has(key))
        const added = [...after[namespace]].filter(key => !before[namespace].has(key))
        const entries = data[namespace] || {}
        // A one-for-one edit does not prove semantic equivalence. Keep translations
        // under their existing keys until the author explicitly reconciles them.
        if(removed.some(key => Object.hasOwn(entries, key))) {
          const message = namespace === 'cmd'
            ? f.t('Command names changed, but their translations could not be matched automatically. Check these entries')
            : f.t('Source text changed, but its translations could not be matched automatically. Check these entries')
          errors.add(`${resourceLabel}: ${message}. ${f.t('Removed entries')}: [${removed.join(', ')}]; ${f.t('Added entries')}: [${added.join(', ')}]`)
        }
        for(const key of Object.keys(entries)) if(!after[namespace].has(key)) {
          const message = namespace === 'cmd'
            ? f.t('The translation file has an entry with no matching command in the script. Check whether to update or remove this translation')
            : f.t('The translation file has an entry with no matching source text. Check whether to update or remove this translation')
          errors.add(`${resourceLabel}: ${message}: ${key}`)
        }
      }
    } catch(error) {
      errors.add(`${resourceLabel}: ${f.t('The translation file could not be read. Check its YAML format')}: ${error.message}`)
      return
    }
  }
  atomicWrite(snapshot, current)
  return true
}

/** Finds resources without opening unlocalized source files. */
function companions(root, directory = root) {
  const result = []
  for(const entry of fs.readdirSync(directory, {withFileTypes: true})) {
    if(ignoredDirs.has(entry.name)) continue
    const full = path.join(directory, entry.name)
    if(entry.isDirectory()) result.push(...companions(root, full))
    else if(entry.isFile() && entry.name.endsWith('.i18n.yml')) result.push(path.relative(root, full))
  }
  return result
}

/** Reject paths outside the root, ignored state and symbolic links. */
function eligiblePath(root, file) {
  const relative = path.relative(root, path.resolve(root, file))
  if(!relative || relative.startsWith('..' + path.sep) || relative === '..' || path.isAbsolute(relative)) return null
  const parts = relative.split(path.sep)
  if(parts.some(part => ignoredDirs.has(part))) return null
  let current = root
  for(const part of parts) {
    current = path.join(current, part)
    if(fs.lstatSync(current, {throwIfNoEntry: false})?.isSymbolicLink()) return null
  }
  return relative
}

/** One resource must identify exactly one source, never guess a renamed file. */
function resourceSources(root, relative) {
  const base = relative.replace(/\.i18n\.yml$/, '')
  return [base + '.js', base + '.cs', base + '.xaml.cs'].filter(file =>
    eligiblePath(root, file) && fs.statSync(path.join(root, file), {throwIfNoEntry: false})?.isFile())
}

/** Synchronize only resource-backed sources; a Git transition establishes a fresh baseline. */
function* syncRootSteps(root, changes) {
  if(!fs.existsSync(root)) return
  let resources
  if(changes) {
    resources = new Set()
    for(const file of changes) {
      const relative = eligiblePath(root, file)
      if(!relative || !/\.(?:js|cs)$|\.i18n\.yml$/.test(relative)) continue
      const resource = relative.endsWith('.i18n.yml') ? relative : companionPath(relative)
      if(!fs.statSync(path.join(root, resource), {throwIfNoEntry: false})?.isFile()) {
        sourceScans.delete(path.join(root, relative))
        continue
      }
      resources.add(resource)
    }
    // Ordinary unlocalized edits must not cause traversal, source reads or Git processes.
    if(!resources.size) return
  }
  const currentHead = head(root)
  const headFile = path.join(root, snapshotDir, 'HEAD')
  const previousHead = fs.existsSync(headFile) ? fs.readFileSync(headFile, 'utf8') : null
  const reset = previousHead !== null && previousHead !== currentHead
  // Do not erase existing snapshots. Only resource-backed baselines are replaced.
  if(!resources || reset) resources = new Set(companions(root))
  for(const resource of resources) {
    if(!eligiblePath(root, resource)) continue
    const candidates = resourceSources(root, resource)
    if(candidates.length !== 1) {
      const message = candidates.length
        ? f.t('Several source files match this translation file. Check the source and translation filenames')
        : f.t('This translation file has no matching source file. Check whether the source was moved or deleted')
      errors.add(`${root}: ${resource}: ${message}`)
      yield
      continue
    }
    const relative = candidates[0]
    const snapshot = path.join(root, snapshotDir, relative)
    const stamp = snapshot + '.HEAD'
    const baselineHead = fs.existsSync(stamp) ? fs.readFileSync(stamp, 'utf8') : null
    const previous = reset ? (committed(root, relative) ?? fs.readFileSync(path.join(root, relative), 'utf8'))
      : baselineHead === currentHead && fs.existsSync(snapshot) ? fs.readFileSync(snapshot, 'utf8') : null
    if(syncFile(root, relative, previous)) atomicWrite(stamp, currentHead)
    yield
  }
  atomicWrite(headFile, currentHead)
}

/** Full checks are explicit; watcher callers pass a batch of changed physical paths. */
export function syncRoot(root, changes) {
  for(const _ of syncRootSteps(path.resolve(root), changes)) {}
}

/** Runs root synchronization in short, event-loop-yielding slices. */
async function syncRootYielding(root, changes) {
  let sliceStarted = performance.now()
  for(const _ of syncRootSteps(root, changes)) {
    if(performance.now() - sliceStarted >= syncYieldBudgetMs) {
      await new Promise(resolve => setImmediate(resolve))
      sliceStarted = performance.now()
    }
  }
}

/** Runs the shared development synchronizer for each project root. */
export function syncAll(changes) {
  if(startupSyncActive) {
    if(changes) for(const file of changes) pendingChanges.add(file)
    else startupSyncRequested = true
    return
  }
  for(const root of roots) {
    try { syncRoot(root, changes) } catch(error) {
      errors.add(`${root}: ${f.t('Translation checking could not finish. Check the following error details')}: ${error.message}`)
    }
  }
  report()
}

/** Completes startup synchronization while allowing Node to serve pending RPCs. */
async function syncAllYielding(changes) {
  for(const root of roots) {
    try { await syncRootYielding(root, changes) } catch(error) {
      errors.add(`${root}: ${f.t('Translation checking could not finish. Check the following error details')}: ${error.message}`)
    }
  }
  report()
}

/** Accumulate every event before debouncing, including multiple simultaneous file saves. */
export function queueChange(file) {
  if(typeof file !== 'string') return syncAll()
  pendingChanges.add(path.resolve(file))
  clearTimeout(changeTimer)
  changeTimer = setTimeout(() => {
    changeTimer = undefined
    if(startupSyncActive) return
    const changes = [...pendingChanges]
    pendingChanges.clear()
    syncAll(changes)
  }, 500)
}

if(globalThis.f && process.env.FASTJS_RUNTIME_EDITABLE === '1') {
  startupSyncActive = true
  globalThis.f.i18nSync = queueChange
  try {
    do {
      startupSyncRequested = false
      await syncAllYielding()
      while(pendingChanges.size) {
        const changes = [...pendingChanges]
        pendingChanges.clear()
        await syncAllYielding(changes)
      }
    } while(startupSyncRequested)
  } finally {
    startupSyncActive = false
    globalThis.f.i18nSync = queueChange
    if(pendingChanges.size) queueChange(pendingChanges.values().next().value)
  }
}

/** Removes this development synchronizer from the active runtime on disposal. */
export function destroy() {
  clearTimeout(changeTimer)
  pendingChanges.clear()
  sourceScans.clear()
  if(globalThis.f?.i18nSync === queueChange) delete globalThis.f.i18nSync
}
