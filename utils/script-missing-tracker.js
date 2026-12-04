/**
 * Synthetic-only retention preview for one existing physical project/database boundary.
 * This module does not read source, open a database, delete rows, or schedule cleanup.
 *
 * Callers supply normalized physical entry paths and verified inventory observations.
 * A successful complete load scan and continuously healthy watcher coverage are both
 * required. Unloading, unavailable paths, failed/partial scans, or lost watcher coverage
 * reset every absence window; a subsequent full scan starts a new 30-day window.
 * Time since execution, access, enablement, or configuration use is never considered.
 */
import {canonicalFeatureId, canonicalBase62FeatureId} from './feature-id.js'

export const SCRIPT_MISSING_RETENTION_MS = 30 * 24 * 60 * 60 * 1000
export const SCRIPT_MANAGED_NAMESPACES = Object.freeze(['configuration', 'enabled', 'data'])

const canonicalId = value => typeof value !== 'string' ? null : value.length === 22
  ? canonicalBase62FeatureId(value) : [32, 36].includes(value.length) ? canonicalFeatureId(value) : null
const validPath = value => typeof value === 'string' && value.length > 0 && value.length <= 4096 && !value.includes('\0')
const validFileCheck = value => value?.success === true && value.directoryAccessible === true &&
  validPath(value.entryFile) && typeof value.exists === 'boolean'
const frozen = value => Object.freeze(value)

export class ScriptMissingTracker {
  #known = new Map()
  #now
  #loaded = false
  #coverage = false
  #version = 0
  #lastTime

  constructor({knownScripts = [], now = Date.now} = {}) {
    if(typeof now !== 'function' || !Array.isArray(knownScripts)) throw new TypeError('Known scripts and an injected clock are required.')
    this.#now = now
    for(const script of knownScripts) this.registerKnownScript(script)
  }

  /** Registry membership is explicit; an empty/project or invalid ID is never tracked. */
  registerKnownScript({scriptId, entryFile, managedNamespaces = SCRIPT_MANAGED_NAMESPACES} = {}) {
    const id = canonicalId(scriptId)
    if(!id || !validPath(entryFile)) throw new TypeError('A persistent script ID and normalized physical entry path are required.')
    if(!Array.isArray(managedNamespaces) || managedNamespaces.some(name => !SCRIPT_MANAGED_NAMESPACES.includes(name))) {
      throw new TypeError('Only configuration, enabled, and data managed namespaces are supported.')
    }
    if(this.#known.has(id) || [...this.#known.values()].some(item => item.entryFile === entryFile)) {
      throw new TypeError('A known script ID and physical path must each be unique.')
    }
    this.#known.set(id, {scriptId: id, entryFile, managedNamespaces: [...new Set(managedNamespaces)],
      state: 'unknown', missingSince: null, lastConfirmedAt: null})
    // A registry change needs a fresh full inventory before watcher-only observations.
    this.markUnavailable()
    return id
  }

  #clock() {
    const value = this.#now()
    if(!Number.isSafeInteger(value) || value < 0 || this.#lastTime !== undefined && value < this.#lastTime) {
      this.markUnavailable()
      throw new TypeError('The retention clock must return monotonic safe integer milliseconds.')
    }
    this.#lastTime = value
    return value
  }

  #present(record, entryFile, at) {
    record.entryFile = entryFile
    record.state = 'present'
    record.missingSince = null
    record.lastConfirmedAt = at
  }

  #missing(record, at) {
    record.state = 'missing'
    record.missingSince ??= at
    record.lastConfirmedAt = at
  }

  /** Lost continuity resets rather than pausing the window; unknown time never counts. */
  markUnavailable() {
    this.#coverage = false
    this.#version++
    for(const record of this.#known.values()) {
      record.state = 'unknown'
      record.missingSince = null
      record.lastConfirmedAt = null
    }
  }

  unloadProject() {
    this.#loaded = false
    this.markUnavailable()
  }

  /** Every load begins with a complete scan, including explicit missing-path evidence. */
  loadProject(scan) {
    this.#loaded = true
    this.markUnavailable()
    return this.observeFullScan(scan)
  }

  #inventory(scan) {
    if(scan?.success !== true || scan.complete !== true || scan.directoryAccessible !== true ||
      scan.watcherReady !== true || !Array.isArray(scan.scripts) || !Array.isArray(scan.fileChecks)) return null
    const scripts = new Map()
    const paths = new Set()
    for(const script of scan.scripts) {
      const id = canonicalId(script?.scriptId)
      if(!id || !validPath(script.entryFile) || scripts.has(id) || paths.has(script.entryFile)) return null
      scripts.set(id, script.entryFile)
      paths.add(script.entryFile)
    }
    const checks = new Map()
    for(const check of scan.fileChecks) {
      if(!validFileCheck(check) || checks.has(check.entryFile) || paths.has(check.entryFile) && !check.exists) return null
      checks.set(check.entryFile, check.exists)
    }
    for(const record of this.#known.values()) {
      // Identity removal or a non-functional replacement is still a present source file.
      if(!scripts.has(record.scriptId) && !paths.has(record.entryFile) && !checks.has(record.entryFile)) return null
    }
    return {scripts, paths, checks}
  }

  /** Omission from functional inventory alone is never evidence that source disappeared. */
  observeFullScan(scan) {
    const at = this.#clock()
    const inventory = this.#loaded ? this.#inventory(scan) : null
    if(!inventory) {
      this.markUnavailable()
      return false
    }
    this.#coverage = true
    this.#version++
    for(const record of this.#known.values()) {
      const movedPath = inventory.scripts.get(record.scriptId)
      if(movedPath !== undefined) this.#present(record, movedPath, at)
      else if(inventory.paths.has(record.entryFile) || inventory.checks.get(record.entryFile) === true) this.#present(record, record.entryFile, at)
      else this.#missing(record, at)
    }
    return true
  }

  /** Watcher events can update an established inventory but cannot replace its load scan. */
  observeWatcher(event) {
    const at = this.#clock()
    if(!this.#loaded || !this.#coverage) return false
    const id = event?.scriptId == null ? null : canonicalId(event.scriptId)
    if(!validFileCheck(event) || event.identityConflict === true || event.scriptId != null && !id) {
      this.markUnavailable()
      return false
    }
    const byId = id && this.#known.get(id)
    const byPath = [...this.#known.values()].find(record => record.entryFile === event.entryFile)
    if(!event.exists && byId && byId !== byPath) {
      this.markUnavailable()
      return false
    }
    this.#version++
    if(event.exists) {
      if(byPath) this.#present(byPath, event.entryFile, at)
      // A restored/moved existing ID cancels the timer even at another physical path.
      if(byId && byId !== byPath) this.#present(byId, event.entryFile, at)
    } else if(byPath) this.#missing(byPath, at)
    return true
  }

  #snapshot(record, at) {
    return frozen({scriptId: record.scriptId, entryFile: record.entryFile, state: record.state,
      missingSince: record.missingSince, lastConfirmedAt: record.lastConfirmedAt,
      absentForMs: record.missingSince === null ? 0 : at - record.missingSince,
      managedNamespaces: frozen([...record.managedNamespaces])})
  }

  inspect(scriptId) {
    const at = this.#clock()
    const record = this.#known.get(canonicalId(scriptId))
    return record ? this.#snapshot(record, at) : undefined
  }

  /** Provisional candidates are not deletion eligibility; buildCleanupPlan rechecks them. */
  getCandidates() {
    const at = this.#clock()
    return frozen(this.#loaded && this.#coverage ? [...this.#known.values()]
      .filter(record => record.state === 'missing' && record.managedNamespaces.length > 0 &&
        at - record.missingSince >= SCRIPT_MISSING_RETENTION_MS)
      .map(record => this.#snapshot(record, at)) : [])
  }

  /**
   * Review-only plan. Injected callbacks return observations and must not delete data.
   * scanProject returns the same complete scan contract as loadProject. checkFile receives
   * {scriptId, entryFile} and returns {success, directoryAccessible, exists, entryFile}.
   * Concurrent observations invalidate the entire review. Plans contain no SQL, global
   * project IDs, credentials, legacy namespaces, execution callback, or clearing operation.
   * A future executor would still need to revalidate this snapshot at its commit boundary.
   */
  async buildCleanupPlan({scanProject, checkFile} = {}) {
    if(typeof scanProject !== 'function' || typeof checkFile !== 'function') throw new TypeError('A full scanner and explicit file-existence checker are required.')
    const empty = reason => frozen({status: reason, cleanupEnabled: false, eligible: frozen([])})
    if(!this.#loaded || !this.#coverage) return empty('coverage-unavailable')
    const startingVersion = this.#version
    let scan
    try { scan = await scanProject() } catch {
      if(this.#version === startingVersion) this.markUnavailable()
      return empty('scan-failed')
    }
    if(this.#version !== startingVersion) return empty('observation-changed')
    if(!this.observeFullScan(scan)) return empty('scan-unavailable')
    const candidates = this.getCandidates()
    const version = this.#version
    for(const candidate of candidates) {
      let check
      try { check = await checkFile(frozen({scriptId: candidate.scriptId, entryFile: candidate.entryFile})) } catch {
        if(this.#version === version) this.markUnavailable()
        return empty('file-check-failed')
      }
      if(this.#version !== version) return empty('observation-changed')
      if(!validFileCheck(check) || check.entryFile !== candidate.entryFile) {
        this.markUnavailable()
        return empty('file-check-unavailable')
      }
      if(check.exists) {
        this.observeWatcher(check)
        return empty('file-present')
      }
    }
    if(this.#version !== version || !this.#loaded || !this.#coverage) return empty('observation-changed')
    const reviewedAt = this.#clock()
    return frozen({status: 'reviewed', cleanupEnabled: false, reviewedAt,
      eligible: frozen(candidates.map(candidate => frozen({scriptId: candidate.scriptId, entryFile: candidate.entryFile,
        missingSince: candidate.missingSince, absentForMs: reviewedAt - candidate.missingSince,
        targets: frozen(candidate.managedNamespaces.map(namespace => frozen({namespace, scriptId: candidate.scriptId})))})))})
  }
}
