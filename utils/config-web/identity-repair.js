/** Source-only NEW-copy identity adapter. No imports/evaluation of user scripts,
 * no configuration/trust writes, no path-only or enumeration-order ownership.
 * Enable only in trusted bootstrap; ordinary inventory remains read-only.
 */
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {featureDirectories, parseFeatureSource, reassignFeatureId} from '../feature-metadata.js'
import {parseStrictJson} from './http.js'

const LIMIT = 2 * 1024 * 1024
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value) && value !== '00000000-0000-0000-0000-000000000000'
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const failure = code => { const error = new Error('Identity repair could not safely verify the source.'); error.code = code; throw error }
const objectKey = stat => `${stat.dev}:${stat.ino}:${stat.birthtimeMs}`
const stamp = stat => `${objectKey(stat)}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}:${stat.mode}:${stat.nlink}`

function assertPath(file, root) {
  const relative = path.relative(root, file)
  if(!relative || relative.startsWith('..') || path.isAbsolute(relative) || fs.realpathSync(root) !== root || fs.lstatSync(root).isSymbolicLink()) failure('IDENTITY_REPAIR_PATH')
  let current = root
  for(const piece of relative.split(path.sep)) {
    current = path.join(current, piece)
    const stat = fs.lstatSync(current)
    if(stat.isSymbolicLink() || current !== file && !stat.isDirectory()) failure('IDENTITY_REPAIR_LINK')
  }
  if(fs.realpathSync(file) !== file) failure('IDENTITY_REPAIR_LINK')
}

function readSource(file, root) {
  assertPath(file, root)
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0))
  try {
    const stat = fs.fstatSync(fd)
    if(!stat.isFile() || stat.nlink !== 1 || stat.size > LIMIT) failure('IDENTITY_REPAIR_SOURCE')
    const bytes = Buffer.alloc(stat.size)
    let length = 0
    while(length < bytes.length) {
      const count = fs.readSync(fd, bytes, length, bytes.length - length, length)
      if(!count) break
      length += count
    }
    assertPath(file, root)
    if(length !== stat.size || stamp(fs.fstatSync(fd)) !== stamp(stat) || stamp(fs.lstatSync(file)) !== stamp(stat)) failure('IDENTITY_REPAIR_CHANGED')
    const source = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes)
    return {file, root, bytes, source, stat, object: objectKey(stat), stamp: stamp(stat), sha256: hash(bytes)}
  } finally { fs.closeSync(fd) }
}

function sameSource(before) {
  const after = readSource(before.file, before.root)
  if(before.stamp !== after.stamp || before.sha256 !== after.sha256 || !before.bytes.equals(after.bytes)) failure('IDENTITY_REPAIR_CHANGED')
}

/** A path-based read/check/rename is NOT compare-and-swap: it can destroy an
 * intervening user edit or follow a replaced ancestor. There is deliberately
 * no filesystem-write fallback here. A trusted existing Host/framework writer
 * must hold authoritative object AND ancestor guards through conditional
 * replacement, rejecting changed bytes/objects without overwriting them.
 */
async function writeIdentity(guardedWriter, candidate, owner, packageSource, rewritten, isActive) {
  if(!guardedWriter) failure('IDENTITY_REPAIR_WRITER_UNAVAILABLE')
  sameSource(candidate); sameSource(owner); sameSource(packageSource)
  const target = entry => Object.freeze({file: entry.file, root: entry.root,
    expectedSha256: entry.sha256, expectedBytes: Buffer.from(entry.bytes),
    expectedFileIdentity: Object.freeze(Object.fromEntries(['dev', 'ino', 'birthtimeMs', 'size', 'mtimeMs', 'ctimeMs', 'mode', 'nlink'].map(key => [key, entry.stat[key]])))})
  const replacementBytes = Buffer.from(rewritten.source, 'utf8'), sourceSha256 = hash(replacementBytes)
  const request = Object.freeze({operation: 'repair-new-copy-identity', previousId: candidate.id, id: rewritten.id,
    libraryId: candidate.libraryId, relativePath: candidate.relativePath,
    candidate: target(candidate), owner: target(owner), package: target(packageSource), replacementBytes,
    ...(rewritten.identityEdit ? {identityEdit: Object.freeze({...rewritten.identityEdit})} : {})})
  let receipt
  try { receipt = await guardedWriter.commit(request) }
  catch(error) { if(error?.identityWriteRejected === true) throw error; failure('IDENTITY_REPAIR_OUTCOME_UNKNOWN') }
  // Disposal cannot cancel authority that was already dispatched. Always await
  // its settlement, but do not read or publish a disposed coordinator's result.
  if(!isActive()) return false
  try {
    if(!receipt || receipt.committed !== true || receipt.file !== candidate.file || receipt.id !== rewritten.id || receipt.sourceSha256 !== sourceSha256) failure('IDENTITY_REPAIR_OUTCOME_UNKNOWN')
    sameSource(owner); sameSource(packageSource)
    const current = readSource(candidate.file, candidate.root)
    if(current.sha256 !== sourceSha256 || !current.bytes.equals(replacementBytes) || parseFeatureSource(current.source).id !== rewritten.id) failure('IDENTITY_REPAIR_OUTCOME_UNKNOWN')
  } catch { failure('IDENTITY_REPAIR_OUTCOME_UNKNOWN') }
  return true
}

export function createIdentityRepairCoordinator({roots, onRetry, now = Date.now, guardedWriter, historyLimit = 20000} = {}) {
  if(!Array.isArray(roots) || !roots.length || roots.length > 32) throw new TypeError('Explicit registered feature roots are required')
  if(guardedWriter !== undefined && (!guardedWriter || typeof guardedWriter.commit !== 'function')) throw new TypeError('A trusted guarded identity writer is required')
  if(guardedWriter?.observeInventory !== undefined && typeof guardedWriter.observeInventory !== 'function') throw new TypeError('A trusted guarded inventory observer is required')
  if(!Number.isSafeInteger(historyLimit) || historyLimit < 1 || historyLimit > 20000) throw new TypeError('Identity history must have a bounded capacity')
  const configuredRoots = roots.map(root => ({path: path.resolve(root.path), runtime: root.runtime === true}))
  const owners = new Map(), knownObjects = new Set(), probes = new Map(), uncertainObjects = new Set(), uncertainFiles = new Set()
  let timer, disposed = false, historyExhausted = false, preparation, workCount = 0, retryRequested = false
  let queue = Promise.resolve()
  const empty = () => ({repaired: [], pending: 0, issues: []})
  function remember(collection, key, value) {
    if(!collection.has(key) && collection.size >= historyLimit) {
      // Never evict old ownership or uncertain outcomes and accidentally make
      // an established file look new. Stop all future automatic repairs.
      historyExhausted = true; clearTimeout(timer); timer = undefined
      return false
    }
    if(collection instanceof Map) collection.set(key, value)
    else collection.add(key)
    return true
  }
  function retry() {
    if(timer || disposed || historyExhausted || typeof onRetry !== 'function') return
    if(workCount) { retryRequested = true; return }
    timer = setTimeout(() => {
      timer = undefined
      Promise.resolve().then(() => {
        if(disposed || historyExhausted) return
        if(workCount) { retryRequested = true; return }
        return onRetry()
      }).catch(() => {})
    }, 550)
    timer.unref?.()
  }
  // All authority-bearing preparation and ownership observation is serialized.
  // A rejected task must not strand the queue or publish a fire-and-forget write.
  function enqueue(operation) {
    if(timer) { clearTimeout(timer); timer = undefined; retryRequested = true }
    workCount++
    const task = queue.then(operation)
    queue = task.catch(() => {})
    return task.finally(() => {
      workCount--
      if(!workCount && retryRequested) { retryRequested = false; retry() }
    })
  }
  function scan() {
    const entries = [], issues = [], physicalRoots = new Set(), libraries = new Set(), packages = new Map()
    for(const configured of configuredRoots) {
      // Reject linked roots; never silently canonicalize a write destination.
      const root = configured.path
      if(fs.realpathSync(root) !== root || fs.lstatSync(root).isSymbolicLink() || physicalRoots.has(root)) failure('IDENTITY_REPAIR_ROOT')
      physicalRoots.add(root)
      const packageSource = readSource(path.join(root, 'package.json'), root)
      const libraryId = parseStrictJson(packageSource.source).fastgoto?.libraryId
      if(!uuid(libraryId) || libraries.has(libraryId)) failure('IDENTITY_REPAIR_LIBRARY')
      libraries.add(libraryId); packages.set(libraryId, packageSource)
      const walk = directory => {
        assertPath(directory, root)
        for(const entry of fs.readdirSync(directory, {withFileTypes: true})) {
          if(entry.name.startsWith('.')) continue
          const file = path.join(directory, entry.name), relativePath = path.relative(root, file).split(path.sep).join('/')
          if(entry.isSymbolicLink()) { issues.push({libraryId, relativePath, code: 'IDENTITY_REPAIR_LINK'}); continue }
          if(entry.isDirectory()) { walk(file); continue }
          if(!entry.isFile() || !/\.(?:c?js|mjs)$/.test(entry.name) || configured.runtime && ['watch/fast-watch.js', 'node-init/full-screen-bridge.js'].includes(relativePath)) continue
          try {
            const snapshot = readSource(file, root)
            const descriptor = parseFeatureSource(snapshot.source, {file, rootKey: libraryId, relativePath, category: relativePath.split('/')[0]})
            entries.push({...snapshot, id: descriptor.id, libraryId, relativePath, runtime: configured.runtime, valid: uuid(descriptor.id) && descriptor.diagnostics.length === 0})
          } catch(error) { issues.push({libraryId, relativePath, code: error.code || 'IDENTITY_REPAIR_SOURCE'}) }
          if(entries.length > 20000) failure('IDENTITY_REPAIR_LIMIT')
        }
      }
      for(const category of featureDirectories) {
        const directory = path.join(root, category)
        if(fs.existsSync(directory)) walk(directory)
      }
    }
    return {entries, issues, packages}
  }
  function grouped(entries) {
    const groups = new Map()
    for(const entry of entries) if(uuid(entry.id)) {
      if(!groups.has(entry.id)) groups.set(entry.id, [])
      groups.get(entry.id).push(entry)
    }
    return groups
  }
  function ready(entry) {
    const current = `${entry.stamp}:${entry.sha256}`, previous = probes.get(entry.file), time = now()
    if(!previous || previous.current !== current || time < previous.at) { remember(probes, entry.file, {current, at: time}); retry(); return false }
    if(time - previous.at < 500) { retry(); return false }
    return true
  }
  async function prepare() {
    if(disposed) return empty()
    if(historyExhausted) return {repaired: [], pending: 0, issues: [{code: 'IDENTITY_REPAIR_HISTORY_LIMIT'}]}
    const {entries, issues, packages} = scan(), repaired = []
    let pending = 0
    const activeFiles = new Set(entries.map(item => item.file))
    for(const file of probes.keys()) if(!activeFiles.has(file)) probes.delete(file)
    const groups = grouped(entries), reserved = new Set([...groups.keys(), ...owners.keys()])
    for(const [id, group] of groups) {
      if(historyExhausted) break
      if(group.length < 2) continue
      const previous = owners.get(id)
      // A cold duplicate scan or cross-library collision carries no proof of
      // which file is original. Enumeration order and filenames prove nothing.
      if(!previous || new Set(group.map(item => item.libraryId)).size !== 1 || group.some(item => !item.valid)) continue
      const originals = group.filter(item => item.libraryId === previous.libraryId && item.root === previous.root && item.object === previous.object)
      if(originals.length !== 1) continue
      const owner = originals[0]
      for(const candidate of group) {
        if(historyExhausted) break
        if(candidate === owner || candidate.runtime || knownObjects.has(candidate.object)) continue
        if(uncertainObjects.has(candidate.object) || uncertainFiles.has(candidate.file)) { issues.push({libraryId: candidate.libraryId, relativePath: candidate.relativePath, code: 'IDENTITY_REPAIR_OUTCOME_UNKNOWN'}); continue }
        if(!ready(candidate)) { pending++; continue }
        try {
          const rewritten = reassignFeatureId(candidate.source, id)
          if(!uuid(rewritten.id) || reserved.has(rewritten.id)) failure('IDENTITY_REPAIR_COLLISION')
          const descriptor = parseFeatureSource(rewritten.source)
          if(descriptor.id !== rewritten.id || descriptor.diagnostics.length) failure('IDENTITY_REPAIR_SOURCE')
          if(!await writeIdentity(guardedWriter, candidate, owner, packages.get(candidate.libraryId), rewritten, () => !disposed)) return empty()
          reserved.add(rewritten.id); probes.delete(candidate.file)
          repaired.push({previousId: id, id: rewritten.id, libraryId: candidate.libraryId, relativePath: candidate.relativePath})
        } catch(error) {
          if(disposed) return empty()
          // Preserve a settled unavailable-writer observation across the
          // runtime/controller's two preparation calls in one refresh.
          if(error.code !== 'IDENTITY_REPAIR_WRITER_UNAVAILABLE') probes.delete(candidate.file)
          // Unknown replacement may already have changed the physical object.
          // Quarantine both the original object and destination conservatively;
          // a pathname is never sufficient positive ownership evidence.
          if(error.code === 'IDENTITY_REPAIR_OUTCOME_UNKNOWN') { remember(uncertainObjects, candidate.object); remember(uncertainFiles, candidate.file) }
          issues.push({libraryId: candidate.libraryId, relativePath: candidate.relativePath, code: error.code || 'IDENTITY_REPAIR_SOURCE'})
        }
      }
    }
    if(historyExhausted) issues.push({code: 'IDENTITY_REPAIR_HISTORY_LIMIT'})
    return {repaired, pending, issues}
  }
  return Object.freeze({
    /** Concurrent preparation calls share one Promise, including after dispose
     * while an already-dispatched writer is still unsettled.
     */
    prepare() {
      if(preparation) return preparation
      preparation = enqueue(async () => {
        let result = await prepare()
        // The watcher must repair a settled new copy before publishing its command index.
        if(result.pending) {
          await new Promise(resolve => setTimeout(resolve, 550))
          result = await prepare()
        }
        return result
      }).finally(() => { preparation = undefined })
      return preparation
    },
    /** Call ONLY after a successful protected inventory/reconciliation refresh.
     * Features carry identity and source hashes, never copied config/trust data.
     */
    observeInventory(features) {
      return enqueue(async () => {
        if(disposed || historyExhausted || !Array.isArray(features)) return
        const {entries, packages} = scan(), groups = grouped(entries), verified = new Map(), observedOwners = [], observedObjects = []
        // Only a matching Host can recover the recorded owner of a startup duplicate.
        if([...groups.values()].some(group => group.length > 1) && guardedWriter?.supportsDuplicateInventory !== true) return
        // Previously present malformed/no-ID sources are not newly copied files.
        // Do not establish currently duplicated settling newcomers as old files.
        for(const entry of entries) if(!uuid(entry.id) || groups.get(entry.id)?.length === 1) observedObjects.push(entry.object)
        for(const feature of features) {
          if(feature?.conflict || !uuid(feature?.id) || verified.has(feature.id)) { if(feature?.id) verified.set(feature.id, null); continue }
          verified.set(feature.id, feature)
        }
        for(const [id, group] of groups) {
          const feature = verified.get(id), entry = group[0]
          if(group.length !== 1 || !entry.valid || !feature || feature.libraryId !== entry.libraryId || feature.relativePath !== entry.relativePath || feature.file !== entry.file || feature.sourceRevision !== entry.sha256) continue
          observedOwners.push(entry)
        }
        if(guardedWriter?.observeInventory) {
          const descriptor = entry => Object.freeze({id: uuid(entry.id) ? entry.id : null, libraryId: entry.libraryId, relativePath: entry.relativePath, sourceSha256: entry.sha256})
          const observation = await guardedWriter.observeInventory(Object.freeze({entries: Object.freeze(entries.map(descriptor)), verifiedFeatures: Object.freeze(observedOwners.map(descriptor))}))
          if(disposed) return
          // No owner is established from a capture that changed during the Host
          // round trip. Package identity is part of that capture as well.
          for(const entry of [...packages.values(), ...entries]) sameSource(entry)
          for(const owner of observation?.owners || []) {
            const matches = entries.filter(entry => entry.id === owner.id && entry.libraryId === owner.libraryId &&
              entry.relativePath === owner.relativePath && entry.sha256 === owner.sourceSha256)
            if(matches.length !== 1) failure('IDENTITY_REPAIR_OBSERVATION_INVALID')
            const entry = matches[0]
            if(!entry.valid) continue
            if(!observedOwners.some(item => item.id === entry.id)) observedOwners.push(entry)
            if(groups.get(entry.id).length > 1 && owners.get(entry.id)?.object !== entry.object) retry()
            observedObjects.push(entry.object)
          }
        }
        for(const object of observedObjects) if(!remember(knownObjects, object)) return
        for(const entry of observedOwners) if(!remember(owners, entry.id, {libraryId: entry.libraryId, root: entry.root, object: entry.object}) || !remember(knownObjects, entry.object)) return
      })
    },
    dispose() { disposed = true; clearTimeout(timer); timer = undefined; retryRequested = false; owners.clear(); knownObjects.clear(); probes.clear(); uncertainObjects.clear(); uncertainFiles.clear() },
  })
}
