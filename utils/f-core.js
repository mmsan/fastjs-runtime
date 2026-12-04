import {createRequire} from 'node:module'
import fs from 'fs-extra'
import input from './input.js'
import * as util from './util.js'
import moment from 'moment'
import _ from 'lodash'
import {promisify} from 'node:util'
import {_stringify, toYamlSafeValue, yml, pyCallbacks, processShowEvents, phone, reactiveMap, isPlainObject, createReactive as __state_createReactive, types, createDeepProxy as __state_createDeepProxy, exe} from './f-state.js'
import {publish} from './f-message.js'
import {To} from './channel.js'
import {checkpointLastRunnedJs} from './f-accessors.js'
import {prepareNodeExit} from './node-exit.js'
export {subscribeOnExit} from './node-exit.js'

export const timeNotRebackPoint = new Date(0);

export const docs = []; // {doc, time, fromFile}

export const docFiles = []; // {file,time}

export const logSign = ':' + '|';

export const maxLinesCtrlW = 200;

export const mqtt = null;

export const timeInputManual = 0;

export const args = [];

export const readFile = promisify(fs.readFile);

/**
 * Insert code content
 * @param {string} str - Text to insert
 * @param {boolean} [isPasteSample=false] - Whether to use the paste mode that preserves the target indentation
 */
export const inputCode = (str, isPasteSample) => input.inputCode(str, isPasteSample);

export const _isOnlyShowInfo = new Date(0);

export const dataToday = {};

// Script position history
export const _lastRunnedJs = null;

export const _lastRunnedJsTime = 0;

export const _cancelLastRunnedJs = 0;

/**
 * Cancel the most recently run script
 */
export const cancelLastRunnedJs = function() {
  f._cancelLastRunnedJs++
};

export const normalizePath = function(v) {
  if(typeof v !== 'string') return v
  v = v.trim().replace(/^file:\/\/\/?/, '').replace(/\//g, '\\').replace(/\?(?:v|entry)=[^:]+(?=:\d+(?::\d+)?$|$)/i, '')
  const packagePath = `${f.jsPath}\\node_modules\\fastjs-runtime`
  if(process.env.FASTJS_RUNTIME_EDITABLE === '1' && v.toLowerCase().startsWith(packagePath.toLowerCase())) {
    v = f.runtimePath + v.slice(packagePath.length)
  }
  return v
};

/**
 * Record the location of the most recently run script
 * @param {*} v - Script location to record
 * @param {boolean} isFromSet - Whether to filter auxiliary script locations
 * @returns {void} No value is returned
 */
export const setLastRunnedJs = function(v, isFromSet) {
  v = normalizePath(v)
  if(!v) return
  if(f.isOnlyShowInfo) return
  
  if(isFromSet && !/([/\\])in\1/g.test(v) && /\b(on-input|after-position|utils|auto|ctrl\+s)\b/g.test(v)) return
  // ctrl+s.js + log.js
  let age = new Date() - f._lastRunnedJsTime
  let isFjs = /\bf\.js\b/g.test(f._lastRunnedJs)
  if(age > 50 && age < 2000) {
    if(isFjs && /\blog\.js\b/g.test(v)) {
      return
    }
  }
  f._lastRunnedJsTime = new Date()
  let lastFile = _.first(f._lastRunnedJs?.match(/.*(?=:\d+:\d+?$)/g) || [f._lastRunnedJs])
  let isSameFile = lastFile && _.includes(v, lastFile)
  if(!isSameFile || isFjs) {
    if(f.__isGoingtoJs || !v || f._lastRunnedJs === v) return
    f.lastRunnedJs2 = f._lastRunnedJs
  }
  f._lastRunnedJs = v
  checkpointLastRunnedJs(f, '__lastRunnedJs', v)
};

/**
 * Replace only the most recent script location
 * @param {*} v - Script location to record
 * @returns {void} No value is returned
 */
export const setLastRunnedJsOnly = function(v) {
  v = normalizePath(v)
  if(!v) return
  
  f._lastRunnedJs = v
  checkpointLastRunnedJs(f, '__lastRunnedJs', v)
};

/**
 * Install a URL cache without losing the supplied state's property types and navigation targets.
 * @template {object} T
 * @param {T} state - Runtime state to enrich in place.
 * @returns {T & {currentUrl: string, readonly currentUrlTime: number}} The same state with URL accessors.
 */
export function installCurrentUrlCache(state) {
  Object.defineProperty(state, '_currentUrlCache', {
    value: {url: '', observedAt: 0, confirmedAt: 0, hwnd: '', title: '', process: '', generation: 0},
    configurable: true,
  })
  Object.defineProperties(state, {
    currentUrl: {
      enumerable: true,
      configurable: true,
      get() {
        const cache = this._currentUrlCache
        const window = this.currentWindow
        const age = Date.now() - cache.observedAt
        const confirmedAge = Date.now() - cache.confirmedAt
        return cache.url && age >= 0 && age <= 1500 && confirmedAge >= 0 && confirmedAge <= 1500 &&
          ['chrome', 'msedge'].includes(window?.process) &&
          String(window?.hwnd ?? '') === cache.hwnd && window?.title === cache.title &&
          window?.process === cache.process ? cache.url : ''
      },
      set() {
        invalidateCurrentUrlCache(this)
      },
    },
    // Unix milliseconds of the current confirmed observation, or 0 when invalid.
    currentUrlTime: {
      enumerable: true,
      configurable: true,
      get() {
        return this.currentUrl ? this._currentUrlCache.observedAt : 0
      },
    },
  })
  return /** @type {T & {currentUrl: string, readonly currentUrlTime: number}} */ (state)
}

/** Invalidate the cached URL and cancel responses started before this change. */
export function invalidateCurrentUrlCache(state = f.fast) {
  const cache = state?._currentUrlCache
  if(!cache) return
  cache.url = ''
  cache.observedAt = 0
  cache.confirmedAt = 0
  cache.generation++
}

/** Cache a Host-confirmed URL only while its runtime context and generation still match. */
export function confirmCurrentUrlCache(context, url, observedAt, generation) {
  const state = f.fast
  const cache = state?._currentUrlCache
  const window = state?.currentWindow
  if(!cache || cache.generation !== generation || !url ||
    String(window?.hwnd ?? '') !== context.hwnd || window?.title !== context.title ||
    window?.process !== context.process) return false
  Object.assign(cache, {url, observedAt, confirmedAt: Date.now(), hwnd: context.hwnd, title: context.title, process: context.process})
  return true
  
}



/** Host bridge state and runtime-derived state, with navigation to the actual property declarations. */
export const fast = installCurrentUrlCache({
  /** @type {FastWindowInfo|null} Previous foreground window, with the same fields as currentWindow. */
  lastWindow: null,
  /** @type {Object<string, FastWindowInfo>} Recently observed windows keyed by handle. */
  windows: {},
  /** @type {Partial<FastWindowInfo>} Legacy startup placeholder; not updated by the window bridge. */
  lastaWindow: {title: '', process: '', dir: ''},
  /** @type {string|null} Host executable path supplied during handshake. */
  path: null,
  /** @type {string|undefined} Python executable path supplied during handshake. */
  pythonExe: undefined,
  /**
   * Foreground window state received through the Host bridge.
   * @typedef {object} FastWindowInfo
   * @property {string} title
   * @property {string} process
   * @property {string} hwnd
   * @property {string} className
   * @property {string} dir
   * @property {string} [filePath]
   * @property {FastClipboardInfo|string|null} clipboard
   * @property {number} x
   * @property {number} y
   * @property {number} width
   * @property {number} height
   * @property {boolean} [isNew]
   * @property {boolean} [isScreenFull]
   * @property {boolean} [skipFocusCommands]
   * @property {WindowScreenInfo|null} monitor
   * @property {WindowScreenInfo[]} screens
   * @property {FastWindowInfo} [lastFocusContent]
   * @property {number} [__getTime] - Runtime observation timestamp.
   */
  /** @type {FastWindowInfo} */
  currentWindow: {
    title: '',
    process: '',
    hwnd: '',
    className: '',
    filePath: '', // IDEA: file being edited
    dir: '', // Explorer | IDEA: project root directory
    clipboard: '',
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    /**
     * One display reported by the Host; bounds use physical desktop pixels.
     * @typedef {object} WindowScreenInfo
     * @property {string} name - Windows display device name.
     * @property {boolean} primary - Whether this is the primary display.
     * @property {number} dpi - Windows effective DPI; 96 = 100%, 192 = 200%.
     * @property {number} x
     * @property {number} y
     * @property {number} width
     * @property {number} height
     * @property {number} workX - Work area excluding taskbars.
     * @property {number} workY
     * @property {number} workWidth
     * @property {number} workHeight
     */
    /** @type {WindowScreenInfo|null} Nearest display; null when unavailable. */
    monitor: null,
    /** @type {WindowScreenInfo[]} */
    screens: [],
  },
  /**
   * Clipboard payload fields may be absent after expiry or replacement.
   * @typedef {object} FastClipboardInfo
   * @property {string|undefined} [text]
   * @property {Date|string|null} [time]
   * @property {string[]|null|undefined} [files]
   * @property {string} [types]
   * @property {string|undefined} [type]
   * @property {string|undefined} [id]
   * @property {string|undefined} [html]
   * @property {Buffer|undefined} [imagePngBuffer]
   * @property {string|undefined} [imageName]
   * @property {string|undefined} [lastId]
   * @property {string|undefined} [fromWindow]
   * @property {boolean|undefined} [disable]
   * @property {boolean|undefined} [isFromLink]
   * @property {boolean|undefined} [isSearch]
   * @property {boolean|undefined} [isForCode]
   * @property {boolean|undefined} [isForCodeOnly]
   * @property {string|null} [fromWindowTitle]
   * @property {string|null} [fromFile]
   * @property {string|null} [fromWindowProcess]
   * @property {number} [__clipGeneration] - Internal payload generation.
   * @property {Object<string, *>} [__clipQuery] - Internal command query state.
   */
  /** Current payload; fields may be absent after expiry or replacement. */
  clipboard: {
    /** @type {string|undefined} */
    text: '',
    /** @type {Date|string|null} */
    time: null,
    /** @type {string[]|null|undefined} */
    files: null,
    /** @type {string} */
    types: '', // Legacy declaration; the Host reports the singular type field.
    /** @type {string|undefined} */
    type: undefined,
    /** @type {string|undefined} */
    id: undefined,
    /** @type {string|undefined} */
    html: undefined,
    /** @type {Buffer|undefined} */
    imagePngBuffer: undefined,
    /** @type {string|undefined} */
    imageName: undefined,
    /** @type {string|undefined} */
    lastId: undefined,
    /** @type {string|undefined} */
    fromWindow: undefined,
    /** @type {boolean|undefined} */
    disable: undefined,
    /** @type {boolean|undefined} */
    isFromLink: undefined,
    /** @type {boolean|undefined} */
    isSearch: undefined,
    /** @type {boolean|undefined} */
    isForCode: undefined,
    /** @type {boolean|undefined} */
    isForCodeOnly: undefined,
    /** @type {string|null} */
    fromWindowTitle: null,
    /** @type {string|null} */
    fromFile: null,
    /** @type {string|null} */
    fromWindowProcess: null,
    /** @type {number|undefined} Internal payload generation. */
    __clipGeneration: undefined,
    /** @type {Object<string, *>|undefined} Internal command query state. */
    __clipQuery: undefined,
  },
  /** @type {Object<string, *>|undefined} Runtime command query state for the current clipboard. */
  clipboardQuery: undefined,
  /** @type {boolean|undefined} Whether clipboard command editing is enabled. */
  editable: undefined,
  /** @type {boolean|undefined} Runtime accessor: a recent exact clipboard command match. */
  hasPerfectMatch: undefined,
  /** @type {number|Date|undefined} Internal exact-match timestamp. */
  _perfectMatchTime: undefined,
  /** @type {Promise<*>|undefined} Internal result of notifying the Host about an exact match. */
  _perfectMatchSent: undefined,
  /** @type {string|null} Host version supplied during handshake. */
  version: null,
  /** @type {Date|null} Time of the latest Host handshake. */
  handshakeTime: null,
});

export const lastInputTime = 0;

/**
 * Restart the JavaScript service
 */
export const reStartJs = async function() {
  await prepareNodeExit('restart')
  publish(To.ListenIsJsServerStartResult, 'false')
  process.exit(0) // Exit this process so fast.exe can restart it
};

export const socketServer = null;

/**
 * Other socket clients, keyed by name
 */
export const socketClients = {};

/**
 * Phone connections
 */
export const phones = {};



export const socketBrowserHandlers = {};

// uuid: () => uuid_.v1().replace(/-/g, ''),

/**
 * Generate a time-based unique identifier
 */
export const uuid = () => f.moment().format('YYYYMMDDHHmmss') + _.uniqueId('-');

export const ws = null;

export const isDev = false; // Development mode uses the -dev argument

/**
 * Language of the code currently being edited
 */
export const editCodeType = ''; // js java

export const positionTop = '[[❄]' + ']';

export const end = '[[end]' + ']';

export const end2 = '[[end2]' + ']';

export const tab = '[[tab]' + ']'; // Insert a regular tab; terminals use it for filename completion

export const keepSpace = '[[|]' + ']'; // Replaced automatically without becoming a position marker (for inserting trailing spaces)

export const n0 = '[[0]' + ']';

export const n1 = '[[1]' + ']';

export const n2 = '[[2]' + ']';

export const n3 = '[[3]' + ']';

export const n4 = '[[4]' + ']';

export const emptyRemove = '__emptyRemove__';

export const icon = {
  fastLogo: '\ue79a',
  teaCup: '\ue6e0',
  code: '\ue62d',
  scissors: '\ue669',
  ok: '\ue686',
  one: '\ue6d2',
  two: '\ue6d3',
  three: '\ue6d1',
  delete: '\ue61e',
  countdown: '\ue608',
  copy: '\ue845',
  edit: '\ue60c',
  js: '\ue607',
  pie: '\ue6e9',
  pieOne: '\ue6ea',
  pieTwo: '\ue6e6',
  pieThree: '\ue6e7',
  pieFour: '\ue6ed',
  pieFive: '\ue6eb',
  pieSix: '\ue6ec',
  pieSeven: '\ue6e8',
  fourStar: '\ue6e3',
  star: '\ue619',
  refresh: '\ue68f',
  loading: '\ue65c',
  importIcon: '\ue6f2',
  exportIcon: '\ue6a2',
};

export const mData = {};

export const inputBeginSpaces = '';

export const desktop = '';

export const __tempdir = '';

export const autoCallback = null;

export const isFastVisible = false;

export const createDeepProxy = __state_createDeepProxy;

export const createReactive = __state_createReactive;

export {input, util}

export * as encoder from './encoder.js';

export {moment}

export const require = createRequire(import.meta.url)
