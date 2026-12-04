import {setTimeout, clearTimeout} from 'node:timers'
import {currentAutoDotToken} from './auto-dot-context.js'

const historyStores = new WeakMap()
const historyKeys = ['__lastRunnedJs', '__lastRunnedJs2', '__lastRunnedJs3', '__lastRunnedJs4']

/** Reload the predecessor's final checkpoint without replacing newer local changes or hydration. */
export async function reloadLastRunnedJs(owner) {
  const state = historyStores.get(owner)
  if(!state) return
  const hydration = ++state.hydration
  const values = await Promise.all(historyKeys.map(key => state.db.get(key)))
  for(let index = 0; index < historyKeys.length; index++) {
    const key = historyKeys[index]
    if(state.hydration === hydration && !state.touched.has(key)) owner[key.slice(1)] = values[index]
  }
}
/** Schedule one fixed checkpoint without moving an existing deadline. */
function scheduleHistorySave(owner, state) {
  if(state.timer) return
  state.timer = setTimeout(() => {
    state.timer = null
    flushLastRunnedJs(owner, false).catch(() => console.error('Script history checkpoint failed; retry scheduled'))
  }, 60000)
  state.timer.unref?.()
}

/** Capture only internal script history values and their original expiration. */
export function checkpointLastRunnedJs(owner, key, value) {
  const state = historyStores.get(owner)
  if(!state) return
  state.touched.add(key)
  state.pending.set(key, {value: String(value), expiresAt: Date.now() + 1200000})
  scheduleHistorySave(owner, state)
}

/** Persist pending history; explicit lifecycle flushes also drain mutations arriving during a save. */
export async function flushLastRunnedJs(owner, drain = true) {
  const state = historyStores.get(owner)
  if(!state) return
  if(state.flushing) {
    await state.flushing
    if(drain) return flushLastRunnedJs(owner)
    return
  }
  clearTimeout(state.timer)
  state.timer = null
  const entries = [...state.pending]
  state.flushing = Promise.all(entries.map(async ([key, entry]) => {
    try {
      const remaining = entry.expiresAt - Date.now()
      if(remaining <= 0) await state.db.del(key)
      else await state.db.set(key, entry.value, remaining / 1000)
      if(state.pending.get(key) === entry) state.pending.delete(key)
      return true
    } catch {
      return false
    }
  }))
  let results
  try {
    results = await state.flushing
  } finally {
    state.flushing = null
    if(state.pending.size) scheduleHistorySave(owner, state)
  }
  if(results.includes(false)) throw new Error('Script history checkpoint failed')
  if(drain && state.pending.size) return flushLastRunnedJs(owner)
}

let lastRunnedJs2 = null
let lastRunnedJs3 = null
let lastRunnedJs4 = null
const autoDotPositionCallbacks = new Map()
let afterPosition = null
let afterPositionTime = new Date(0)
let clipboardTemp = null
let currentImport = null
let currentImportTime = new Date(0)






export class FAccessors {
  /**
   * Initialize the persisted record of the most recently run script.
   * @param {typeof import('./db.js').default} db - Local database
   */
  constructor(db) {
    this.db = db
    const state = {db, pending: new Map(), touched: new Set(), timer: null, flushing: null, hydration: 0}
    historyStores.set(this, state)
    reloadLastRunnedJs(this)
  }

  get isOnlyShowInfo() {
    return new Date() - this._isOnlyShowInfo < 1000
  }

  set isOnlyShowInfo(v) {
    this._isOnlyShowInfo = v ? new Date() : new Date(0)
  }

  /** Path of the last manually run JavaScript command file; automatic runs leave it unchanged.
   * @returns {string|null|undefined}
   */
  get lastRunnedJs() {
    return this._lastRunnedJs
  }

  /** @param {string|null|undefined} v */
  set lastRunnedJs(v) {
    if(this._cancelLastRunnedJs > 0) {
      this._cancelLastRunnedJs--
      return
    }
    f.setLastRunnedJs(v, true)
  }

  /** @returns {string|null} */
  get lastRunnedJs2() {
    return this._lastRunnedJs2
  }
  
  /** @param {string|null} v */
  set lastRunnedJs2(v) {
    this.lastRunnedJs3 = this._lastRunnedJs2
    this._lastRunnedJs2 = v
    checkpointLastRunnedJs(this, '__lastRunnedJs2', v)
  }

  /** @returns {string|null} */
  get lastRunnedJs3() {
    return this._lastRunnedJs3
  }

  /** @param {string|null} v */
  set lastRunnedJs3(v) {
    this.lastRunnedJs4 = this._lastRunnedJs3
    this._lastRunnedJs3 = v
    checkpointLastRunnedJs(this, '__lastRunnedJs3', v)
  }

  /** @returns {string|null} */
  get lastRunnedJs4() {
    return this._lastRunnedJs4
  }

  /** @param {string|null} v */
  set lastRunnedJs4(v) {
    this._lastRunnedJs4 = v
    checkpointLastRunnedJs(this, '__lastRunnedJs4', v)
  }

  get afterPosition() {
    const token = currentAutoDotToken()
    if(token) {
      const entry = autoDotPositionCallbacks.get(token)
      if(entry && Date.now() > entry.expires) throw new Error('After-position callback expired')
      return entry?.callback
    }
    if(new Date() - afterPositionTime > 5000) return
    return afterPosition
  }

  set afterPosition(v) {
    const token = currentAutoDotToken()
    if(token) {
      const previous = autoDotPositionCallbacks.get(token)
      clearTimeout(previous?.timer)
      autoDotPositionCallbacks.delete(token)
      if(typeof v === 'function') {
        const entry = {callback: v, expires: Date.now() + 5000}
        entry.timer = setTimeout(() => {
          if(autoDotPositionCallbacks.get(token) === entry) autoDotPositionCallbacks.delete(token)
        }, 60000)
        entry.timer.unref?.()
        autoDotPositionCallbacks.set(token, entry)
      }
      return
    }
    afterPositionTime = new Date()
    afterPosition = v
  }

  get clipboardTemp() {
    return clipboardTemp
  }

  set clipboardTemp(v) {
    clipboardTemp = v
  }

  /** @returns {string|null|undefined} */
  get currentImport() {
    if(new Date() - currentImportTime > 12000) return
    return currentImport
  }

  /** @param {string|null} v */
  set currentImport(v) {
    currentImportTime = new Date()
    currentImport = v
  }

  get fDot() {
    let jsProjectName = this.jsPaths.map(v => _.escapeRegExp(this.path.basename(v))).join('|')
    if(new RegExp(`^(${jsProjectName}|fastpy).*\\.(py|js)\\b`).test(this.fast.currentWindow.title)) return 'f.'
    if(/^(fast).*\\.(cs)\\b/.test(this.fast.currentWindow.title)) return 'F.'
    return ''
  }

  /** Legacy string accessor. Configurable callers must pass their own feature settings. */
  get fDotMini() {
    return this.getFDotMini()
  }

  /**
   * Selects an explicitly configured project namespace without inferring a feature owner.
   * @param {{projectTitlePattern?: string, namespace?: string}} [options]
   * @returns {string} A dotted identifier prefix, or an empty string when unconfigured/unmatched.
   */
  getFDotMini({projectTitlePattern = "^(esp32-py).*\\\\.(py|js).*", namespace = "f."} = {}) {
    if(!projectTitlePattern || !namespace) return ''
    if(typeof projectTitlePattern !== 'string' || typeof namespace !== 'string' ||
      !/^[A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*)*\.$/.test(namespace)) {
      throw new TypeError('Project namespace must contain only dotted identifiers and end with a dot')
    }
    let pattern
    try {
      pattern = new RegExp(projectTitlePattern)
    } catch {
      throw new TypeError('Project title pattern must be a valid regular expression')
    }
    return pattern.test(this.fast?.currentWindow?.title || '') ? namespace : ''
  }

  /** @returns {typeof import('./f-core.js').reactiveMap} */
  get reactiveMap() {
    return this._reactiveMap
  }

  set reactiveMap(v) {
  }
}
