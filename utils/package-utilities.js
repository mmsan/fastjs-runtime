import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {packageFacadeReexports} from './feature-metadata.js'

const blockedSegments = new Set(['.git', '.svn', '.hg', '.fast-install', 'node_modules', 'credentials', 'credential', 'vault', 'secrets', 'secret', 'data', 'logs', 'bin', 'obj', 'packages', 'dependencies', 'proto', 'scripts', 'node', 'runtime'])
/** Restrict package facade names to ordinary safe JavaScript identifiers. */
function identifier(value) {
  return typeof value === 'string' && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(value) && !['default', 'prototype', 'constructor', '__proto__'].includes(value)
}

/** Compare canonical physical paths using the platform's ordinary case rules. */
function samePath(left, right) {
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right
}

/** Reject package paths that can reach runtime infrastructure, private state or a functional entry. */
function utilityFile(root, relative, isFeature) {
  if(typeof relative !== 'string' || !relative || relative.length > 240 || relative !== relative.normalize('NFC') || /[\\:*?"<>|\x00-\x1f\x7f]/.test(relative) || relative.startsWith('/')) throw new Error('Invalid package utility path')
  const parts = relative.split('/'), name = parts.at(-1)
  if(parts.some(part => !part || part.startsWith('.') || /[. ]$/.test(part) || blockedSegments.has(part.toLowerCase()) || /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(part)) ||
    !/\.(?:js|cjs|mjs)$/i.test(name) || /(?:^|[._-])(?:secret|credential|password|token|private[-_]?key|authorization|trust|config[-_]?values|override)(?:[._-]|$)/i.test(name) ||
    /^(?:fast\.js|fast-watch\.js|full-screen-bridge\.js)$/i.test(name) || parts.length === 1 && /^index\.js$/i.test(name) || /^(?:utils|util)\/f\.js$/i.test(relative)) throw new Error('Excluded package utility path')
  const file = path.join(root, ...parts)
  if(isFeature(file)) throw new Error('A functional entry cannot be a package utility')
  let current = root
  for(let index = 0; index < parts.length; index++) {
    current = path.join(current, parts[index])
    const stat = fs.lstatSync(current)
    if(stat.isSymbolicLink() || (index < parts.length - 1 ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1 || stat.size > 8 * 1024 * 1024) || !samePath(fs.realpathSync(current), current)) throw new Error('Package utility path changed')
  }
  return file
}

/** Read only the fixed private facade, retaining its physical object across the bounded static scan. */
function privateUtilityProviders(root, names, isFeature) {
  const result = new Map()
  if(!root || !names.size) return result
  const physical = path.resolve(root), directory = path.join(physical, 'utils'), file = path.join(directory, 'f.js')
  for(const target of [physical, directory, file]) {
    if(fs.lstatSync(target).isSymbolicLink() || !samePath(fs.realpathSync(target), target)) throw new Error('Private facade path changed')
  }
  const handle = fs.openSync(file, 'r')
  try {
    const before = fs.fstatSync(handle)
    if(!before.isFile() || before.nlink !== 1 || before.size > 8 * 1024 * 1024) throw new Error('Invalid private facade source')
    const source = fs.readFileSync(handle, 'utf8'), after = fs.fstatSync(handle), current = fs.lstatSync(file)
    if(current.isSymbolicLink() || ['dev', 'ino', 'size', 'mtimeMs', 'ctimeMs', 'nlink'].some(key => before[key] !== after[key] || after[key] !== current[key])) throw new Error('Private facade source changed')
    for(const item of packageFacadeReexports(source)) {
      if(!names.has(item.name) || !identifier(item.name) || !identifier(item.export) || !item.specifier.startsWith('.') || /[\\:]/.test(item.specifier)) continue
      const relative = path.relative(physical, path.resolve(directory, item.specifier)).split(path.sep).join('/')
      result.set(item.name, utilityFile(physical, relative, isFeature))
    }
  } finally { fs.closeSync(handle) }
  return result
}

/** Stage private export values, then synchronously replace only bindings still owned by the facade loader. */
export function commitPersonalUtilities(facade, utilities, owned, runtimeNames) {
  const next = new Map(), conflicts = [], removals = []
  const stillOwned = name => {
    const descriptor = Object.getOwnPropertyDescriptor(facade, name)
    return owned.has(name) && descriptor?.configurable === true && 'value' in descriptor && descriptor.value === owned.get(name)
  }
  for(const name of Object.keys(utilities)) {
    const runtimeMember = runtimeNames.has(name) || Object.getPrototypeOf(facade) !== null && name in Object.getPrototypeOf(facade)
    if(runtimeMember || name in facade && !stillOwned(name)) { conflicts.push(name); continue }
    if(!(name in facade) && !Object.isExtensible(facade)) throw new Error('The private utility facade is not extensible')
    next.set(name, utilities[name])
  }
  for(const name of owned.keys()) if(!next.has(name) && stillOwned(name) && !runtimeNames.has(name)) removals.push(name)
  // No await or user callback can interleave the complete staged commit.
  for(const name of removals) delete facade[name]
  for(const [name, value] of next) Object.defineProperty(facade, name, {value, enumerable: true, writable: true, configurable: true})
  return {bindings: next, conflicts}
}

/** Load only Host-validated installed named bindings, behind the existing configuration/data admission gate. */
export function createPackageUtilities({root, facade, generation, session, request, load, isFeature, invalidateModule, reportConflict}) {
  let readyGeneration, readySession, pending, revision = 0
  const installed = new Map()
  const installedProviders = new Map()
  const loadedFiles = new Set()

  /** Remove package-owned descriptors from a draft without changing the live bindings. */
  function removeOwnedBindings(target) {
    for(const [name, value] of installed) {
      const descriptor = Object.getOwnPropertyDescriptor(target, name)
      if(descriptor && 'value' in descriptor && descriptor.value === value) delete target[name]
    }
  }

  /** Remove only members still owned by this loader; private/runtime members always keep precedence. */
  function clear() {
    for(const file of loadedFiles) invalidateModule?.(file)
    loadedFiles.clear()
    removeOwnedBindings(facade)
    installed.clear()
    installedProviders.clear()
    readyGeneration = readySession = undefined
    revision++
  }

  /** Query/import once per live generation and reject both resolved and rejected obsolete work. */
  async function ensure() {
    const epoch = generation(), credential = session(), attempt = revision
    if(readyGeneration === epoch && readySession === credential) return
    if(pending?.generation === epoch && pending.session === credential && pending.revision === attempt) return pending.work
    const assertCurrent = () => {
      if(epoch !== generation() || credential !== session() || attempt !== revision) throw Object.assign(new Error('Script invocation is no longer current'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED'})
    }
    const work = (async () => {
      assertCurrent()
      if(!root) {
        readyGeneration = epoch; readySession = credential
        return
      }
      let reply
      try { reply = await request({protocol: 1, operation: 'packageUtilityBindings', generation: epoch}) }
      catch(error) {
        assertCurrent()
        if(error?.code === 'HOST_SESSION_EXPIRED') throw Object.assign(new Error('Script invocation is no longer current'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED'})
        throw error
      }
      assertCurrent()
      if(reply?.protocol === 1 && (['GENERATION_CHANGED', 'SESSION_UNAVAILABLE'].includes(reply?.error?.code) || typeof reply.generation === 'string' && reply.generation !== epoch)) throw Object.assign(new Error('Script invocation is no longer current'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED'})
      if(reply?.protocol !== 1 || reply.generation !== epoch || reply.ok !== true) throw Object.assign(new Error('Installed package utility bindings are unavailable'), {code: 'PACKAGE_UTILITIES_REQUIRED'})
      const result = reply.result, physical = path.resolve(root)
      if(!result || typeof result.root !== 'string' || !samePath(path.resolve(result.root), physical) || !samePath(fs.realpathSync(physical), physical) || fs.lstatSync(physical).isSymbolicLink() ||
        typeof result.libraryId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(result.libraryId) ||
        !Array.isArray(result.bindings) || result.bindings.length > 1024 || !(result.receiptSha256 === null || result.receiptSha256 === '' || typeof result.receiptSha256 === 'string' && /^[a-f0-9]{64}$/i.test(result.receiptSha256)) || result.bindings.length && !result.receiptSha256) throw new Error('Invalid package utility inventory')
      const metadataPath = path.join(physical, 'package.json'), stat = fs.lstatSync(metadataPath)
      if(!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > 1024 * 1024 || !samePath(fs.realpathSync(metadataPath), metadataPath) || JSON.parse(fs.readFileSync(metadataPath, 'utf8').replace(/^\uFEFF/, ''))?.fastgoto?.libraryId?.toLowerCase() !== result.libraryId.toLowerCase()) throw new Error('Package utility library identity changed')
      const bindings = [], names = new Set()
      for(const item of result.bindings) {
        if(!item || Object.keys(item).length !== 3 || !identifier(item.name) || !identifier(item.export) || names.has(item.name)) throw new Error('Invalid package utility binding')
        names.add(item.name)
        bindings.push({...item, file: utilityFile(physical, item.path, isFeature)})
      }
      const modules = new Map(), values = new Map()
      for(const item of bindings) {
        assertCurrent()
        if(!modules.has(item.file)) {
          let module
          try { module = await load(pathToFileURL(item.file).href, item.file) }
          catch(error) { assertCurrent(); throw error }
          assertCurrent()
          utilityFile(physical, item.path, isFeature)
          modules.set(item.file, module)
        }
        const module = modules.get(item.file)
        if(!Object.hasOwn(module, item.export)) throw new Error('Installed package utility export is unavailable')
        values.set(item.name, module[item.export])
      }
      assertCurrent()
      // Commit only after the complete inventory loaded under the captured authority.
      removeOwnedBindings(facade)
      installed.clear()
      installedProviders.clear()
      loadedFiles.clear()
      for(const file of modules.keys()) loadedFiles.add(file)
      for(const [name, value] of values) {
        if(name in facade) { reportConflict?.(name); continue }
        Object.defineProperty(facade, name, {value, enumerable: true, writable: true, configurable: true})
        installed.set(name, value)
        installedProviders.set(name, bindings.find(item => item.name === name).file)
      }
      readyGeneration = epoch; readySession = credential
    })()
    pending = {generation: epoch, session: credential, revision: attempt, work}
    try { await work } finally { if(pending?.work === work) pending = undefined }
  }

  return {
    ensure, invalidate: clear, removeOwnedBindings,
    /** Combine sealed installed providers with loaded private names for installation-only reverse ownership. */
    providers(personalNames) {
      if(!this.ready()) throw Object.assign(new Error('Package utilities are not current'), {code: 'FAST_SCRIPT_NOT_AUTHORIZED'})
      const providers = new Map([...installedProviders].filter(([name]) => {
        const descriptor = Object.getOwnPropertyDescriptor(facade, name)
        return descriptor && 'value' in descriptor && descriptor.value === installed.get(name)
      }))
      for(const [name, file] of privateUtilityProviders(root, personalNames, isFeature)) providers.set(name, file)
      return providers
    },
    /** Report synchronous readiness without filesystem or transport work. */
    ready() {
      return readyGeneration === generation() && readySession === session()
    },
  }
}
