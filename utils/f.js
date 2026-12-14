import {withAliases} from './argument-names.js'
import path from 'node:path'
import {registerItems} from './content-items.js'
import md5 from 'md5'
import _ from 'lodash'
import db from './db.js'
import * as core from './f-core.js'
import * as fastMessage from './f-message.js'
import * as file from './f-file.js'
import * as string from './f-string.js'
import * as time from './f-time.js'
import * as network from './f-network.js'
import * as command from './f-command.js'
import * as input from './f-input.js'
import * as image from './f-image.js'
import * as platform from './f-platform.js'

import * as fastExtras from './f-fast.js'
import * as select from './f-select.js'
import * as keywords from './f-keywords.js'
import * as common from './f-common.js'
import * as io from './f-io.js'
import * as str from './f-str.js'
import * as inputCommands from './f-input-commands.js'
import * as commandState from './f-command-state.js'
import * as ui from './f-ui.js'
import * as chrome from './f-chrome.js'
import * as editorBridge from './editor-bridge.js'
import * as credential from './credential.js'
import {I18nText, normalizeLocale, supportedLocales, translate, translateText, loadI18n, translateCmd} from './i18n.js'
import {FAccessors} from './f-accessors.js'
import {installRuntimeScriptStorage} from './script-storage.js'
import {databasePath} from './runtime-paths.js'

const runtimePath = path.resolve(import.meta.dirname, '..')
const jsPath = path.resolve(process.env.FASTJS_PROJECT_ROOT || runtimePath)
const jsPaths = [...new Set([runtimePath, jsPath])]

const shared = {
  /**
   * Compute the MD5 digest of the input
   * @param {string|Buffer} value - Content to hash
   * @returns {string} Hexadecimal MD5 digest
   */
  md5,
}
export {shared}

// Break global facade type inference cycles while retaining hot-reloaded Host language state.
/** @type {{locale?: string, supportedLocales?: string[]}|undefined} */
const previousF = Reflect.get(/** @type {object} */ (globalThis), 'f')

const f = withAliases(Object.assign(new FAccessors(db), {
  registerItems,
  // Preserve the Host language selection when utility hot reload rebuilds the facade.
  locale: previousF?.locale ?? 'en',
  supportedLocales: previousF?.supportedLocales ?? supportedLocales(),
  /** Translates a static short source text from its adjacent YAML resource. */
  t(sourceText) {
    return translateText(sourceText, this.locale)
  },
  /** Translates an inline long text map. */
  tLong(values) {
    const source = [values?.en, ...Object.values(values || {})].find(value => typeof value === 'string' && value.trim()) || ''
    return translate(values, this.locale, source)
  },
  loadI18n,
  translateCmd,
  I18nText,
  normalizeLocale,
  jsPath,
  jsPaths,
  runtimePath,
  ...shared,
  db,
  ...core,
  ...fastMessage,
  ...file,
  ...string,
  ...time,
  ...network,
  ...command,
  ...input,
  ...image,
  ...platform,
  
  ...fastExtras,
  ...select,
  ...keywords,
  ...common,
  ...io,
  ...str,
  ...inputCommands,
  ...commandState,
  ...ui,
  ...chrome,
  editorBridge,
  credential,
  // Intentional startup no-op: early directory scans may call isLiveJs before gRPC is ready.
  // Do not replace this stub with an RPC call; fast.js installs the real heartbeat after readiness
  // and restores it after utility hot reload so the running service keeps reporting liveness.
  isLiveJs: () => {},
}), /** @type {const} */ ({
  beforeLastExpression: 'surplusNoLastExpression',
  beforeLastArg: 'surplusNoLastArg',
  beforeArgs: 'surplusNoArgs',
  argText: 'argStr',
  trimmedArgText: 'argStrTrim',
  endTrimmedArgText: 'argStrTrimEnd',
  allArgs: 'argsAll',
  unquotedArgs: 'argsNoQuotes',
  leadingWhitespace: 'beginSpaceStr',
  endsWithSpace: 'isEndSpace',
  endsWithDoubleSpace: 'isEndDoubleSpace',
  startsWithSpace: 'isStartSpace',
  startsWithDoubleSpace: 'isStartDoubleSpace',
  commandCleared: 'isClearCmdStr',
  assignmentPrefix: 'def',
  parseArgs: 'getArg',
  parseLastExpression: 'getLastExpression',
  parseFirstExpression: 'getFirstExpression',
  encodeString: 'encoderString',
  decodeString: 'decoderString',
  encodeQuotes: 'encoderStringQuotation',
  copyUntilNotEmpty: 'ctrlCUntilNotEmpty',
}), true)

/**
 * Add extension methods whose names do not conflict with shared methods
 * @param {object} utilities Extension methods
 * @returns {string[]} Conflicting method names
 */
function addUtilities(utilities) {
  const conflicts = Object.keys(utilities).filter(name => name in f)
  Object.assign(f, Object.fromEntries(Object.entries(utilities).filter(([name]) => !conflicts.includes(name))))
  return conflicts
}

export {addUtilities}

installRuntimeScriptStorage(f, {databasePath})
// Standalone imports may initialize the global. Reload candidates never replace the live facade.
if(!previousF) Reflect.set(globalThis, 'f', f)
globalThis._ = _


export default f
