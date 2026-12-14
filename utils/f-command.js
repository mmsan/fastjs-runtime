import {withAliases} from './argument-names.js'
import * as regexp from './regexp.js'
import * as cmder from './cmder.js'
import _ from 'lodash'
import {writeInputDiagnostic} from './input-diagnostics.js'
import {currentInputTimingId, inputTimingPoint, currentAutoDotToken, trackAutoDotWork} from './f-message.js'
import {_stringify, toYamlSafeValue, yml, pyCallbacks, processShowEvents, phone, reactiveMap, isPlainObject, createReactive, types as __state_types, createDeepProxy, exe} from './f-state.js'

let lastArgStr

let lastIsStartSpace

let lastIsStartDoubleSpace

writeInputDiagnostic({phase: 'shortcut-diagnostics-loaded'})

/**
 * Get the constructor name of an object instance
 * @param {object} o - Object to inspect
 * @returns {string} Constructor name or object type name
 */
export const getClassName = o => {
  
  let name = o.constructor.name
  
  if(name) {
    return name
  }
  
  return Object.prototype.toString.call(o).match(/\[object (.*?)\]/)[1];
};

/**
 * Extract and normalize a function name from child command text
 * @param {string} [child=f.child] - Child command text
 * @returns {string|undefined} Parsed function name
 */
export function getFunName(child = f.child) {
  if(/^[A-Z]/g.test(child)) {
    return child.match(/^[a-zA-Z$_][a-zA-Z$0-9_]*/g)[0];
  }
  
  let r = _.first(_.split(child, /\s+/))
  if(f.isPy()) {
    r = _.replace(r, /_/g, '❄')
    r = _.snakeCase(r)
    r = _.replace(r, /_*❄_*/g, '_')
  }
  return r
}

/**
 * Merge clipboard command collections while preserving priority groups
 * @param {...object} cmds - Command collections to merge
 * @returns {{cmdsLow: Array, cmds: Array, cmdsHigh: Array}} Merged command groups
 */
export const mergeCmds = function(...cmds) {
  let r = {
    cmdsHigh: [],
    cmds: [],
    cmdsLow: []
  }
  
  _.forEach(cmds, (cs) => {
    if(_.isArray(cs)) {
      r.cmds.push(...cs)
    } else if(_.isObject(cs)) {
      let {cmdsHigh, cmds, cmdsLow} = cs
      r.cmdsHigh.push(...(cmdsHigh || []))
      r.cmds.push(...(cmds || []))
      r.cmdsLow.push(...(cmdsLow || []))
    }
  })
  
  return r
};

/**
 * Extract call-site file locations from an error stack trace
 * @param {Error} e - Error containing a stack trace
 * @returns {string[]} File locations in the stack trace
 */
export const getFilesFromException = function(e) {
  if(!e.stack) return []
  
  let stackStr = e.stack.toString()
  stackStr = _.replace(stackStr, /\s*\breadFileSync\b.*\s*/g, '')
  
  return stackStr
    .match(/(((?<=\().+?(?=\)))|((?<=at )[^\(\)]+?(?=\r?\n|$)))/g)
    ?.filter(file => !file.startsWith('node:')) ?? []
}


/**
 * Validate a JavaScript file location while excluding runtime helpers and dependencies
 * @param {string} filePath - File location string
 * @returns {boolean} Whether the file location is valid
 */
export function isValidFileRowCol(filePath) {
  let projectName = f.jsPaths.map(v => _.escapeRegExp(f.path.basename(v))).join('|')
  return /\.[mc]?js\b/g.test(filePath) &&
    !new RegExp(`[\\\\/](utils[\\\\/](redis|input|f|f-[A-Za-z-]+)|(${projectName})[\\\\/]fast)\\.m?js\\b`, 'g').test(filePath) &&
    !/[\/\\]node_modules[\/\\]/g.test(filePath);
}

/**
 * Execute a script through the input module and record its no-hotkey execution time
 * @param {string} script - Script to execute
 */
export const scriptWithoutHotkey = function(script) {
  f.input.scriptWithoutHotkey(script)
  f.__timeScriptWithoutHotkey = new Date()
};

export const ignoreDirectoryRegexps = [/[/\\](node_modules|\.git|\.idea|\.vscode|__mocks__)[/\\]/,];

/**
 * Add a source file and a file-based ID to a command object
 * @param {object} cmd - Command descriptor
 * @returns {object|undefined} Command object with source information added
 */
export function Cmd(cmd) {
  if(!cmd) return
  let files = f.getFilesFromException(new Error())
  cmd.filePath = files[1]
  cmd.id = cmd.filePath
  
  return cmd
}


/**
 * Execute an automation script with logging, delays, and mouse-position restoration options
 * @param {string} script - Script to execute
 * @param {object} [options] - Script execution options
 * @param {boolean} [options.isMiniScript=false] - Whether to skip recording the log source location
 * @param {boolean} [options.notRebackPoint=false] - Whether to prevent restoring the mouse position; also enabled by a recent time marker
 * @param {number} [options.stepDelay] - Delay after each script step, in milliseconds
 * @param {boolean} [options.allowFromFindChildName=false] - Allow execution while finding child command names
 * @returns {Promise<void>} Resolves after script execution completes
 * @throws {Error} When transport or script execution fails
 */
export async function scriptSync(script, {isMiniScript, notRebackPoint, stepDelay, allowFromFindChildName} = {}) {
  f.__timeScriptSync = f.__timeScriptSync || new Date(0)
  
  let fromFile = f.getFilesFromException(new Error())[1]
  
  
  if(f.isFromFindChildName() && !allowFromFindChildName) return
  
  let has = false
  if(_.includes(script, 'copy')) {
    has = true
    script = _.replace(script, /(?<=copy\()[\s\S]+(?=\)\s*ctrl\s+v\b)/g, f.replaceEncode)
  }
  
  let lines = _.split(script, /\r?\n/g)
  
  
  if(new Date() - f.__timeScriptSync < 50) {
    if(!/\bsleep\b/g.test(lines[0])) {
      lines.unshift('sleep 20')
    }
  }

  
  f.__timeScriptSync = new Date()
  _.remove(lines, line => _.isEmpty(_.trim(line)))
  isMiniScript = isMiniScript ||
    (_.size(lines) < 3 &&
      /(shift\s+(left|right|down|up|home|end)\b|ctrl\s+(shift)?\s*w\b)/g.test(script))
  if(!isMiniScript) {
    let files = f.getFilesFromException(new Error())
    let fromFile = _.find(files, (file, k) => {
      if(k > 3) return
      
      return isValidFileRowCol(file)
    })
    if(fromFile) {
      f.lastRunnedJs = fromFile
    }
  }
  if(_.isNumber(stepDelay) && stepDelay>0) {
    lines = _.map(lines, (line, k) => {
      line = _.trim(line)
      if (/(sleep|\/\/ )/g.test(line)) return line
      if(line) {
        line+=`\uffffsleep ${stepDelay}`
      }
      return line
    })
  }
  if(_.size(lines) > 1) {
    script = _.join(lines, `\uffff`)
  }
  if(has) {
    script = f.decodeString(script)
  }
  notRebackPoint = notRebackPoint || new Date() - f.timeNotRebackPoint < 2000
  if(notRebackPoint) {
    script += '__notRebackPoint__'
  }
  while (f.__timeScriptWithoutHotkey && new Date() - f.__timeScriptWithoutHotkey < 300) {
    await f.sleep(100)
  }
  const diagnose = /[/\\]cmd[/\\]codex\.js(?:[:?]|$)/i.test(fromFile || '')
  const diagnosticId = diagnose ? `codex-${Date.now()}` : undefined
  const started = performance.now()
  if(diagnose) await traceCodexInput(diagnosticId, 'shortcut-before')
  try {
    await scriptSync__(script, fromFile)
    if(diagnose) await traceCodexInput(diagnosticId, 'shortcut-acknowledged', performance.now() - started)
  } catch(error) {
    if(diagnose) await traceCodexInput(diagnosticId, 'shortcut-failed', performance.now() - started)
    throw error
  }
}

/** Records only window facts; diagnostic failures must not change input execution. */
async function traceCodexInput(id, phase, elapsedMs) {
  try {
    const {ok, target} = await Promise.race([
      f.emit('captureClickTarget', {}),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Input diagnostic snapshot timed out')), 500)),
    ])
    writeInputDiagnostic({id, phase, elapsedMs, ok, target})
  } catch {
    // Diagnostics must not prevent the original shortcut or replace its error.
  }
}

/**
 * Start script execution without adding automatic delays
 * @param {string} script - Script to execute
 * @throws {Error} When transport or script execution fails
 */
export function scriptSyncNoSleep(script) {
  if(f.isFromFindChildName()) return
  
  
  let fromFile = f.getFilesFromException(new Error())[1]
  
  let lines = _.split(script, /\r?\n/g)
  if(_.size(lines) > 1) {
    script = _.join(lines, `\uffff`)
  }
  return scriptSync__(script, fromFile)
}

function scriptSync__(script, fromFile) {
  const inputTimingPhase = inputTimingPoint('node-script-sync-rpc-begin')
  f.showDoc()
  return trackAutoDotWork(new Promise((resolve, reject) => {
    exe.scriptSync({data: JSON.stringify({script, fromFile, inputTimingId: currentInputTimingId(), autoDotToken: currentAutoDotToken()})}, (err, response) => {
      inputTimingPoint('node-script-sync-rpc-end', inputTimingPhase)
      if(err) return reject(err)
      // The Host already reports the failed step; keep rejection without a duplicate result.
      if(response?.ok !== true) return reject(Object.assign(new Error('Input script execution failed'), {isShow: false}))
      resolve(response)
    })
  }));
}

/**
 * Build language-specific candidate types from the current search query
 * @param {string} [lang] - Target language; defaults to the current editor language
 * @returns {string[]} Candidate types
 */
export function getTypesFromSearch(lang) {
  let types = []
  // int'' ➞ int int int
  let search = _.replace(f.search, /\s*-\s*/g, ' - ')
  
  let lastType
  let hasSame
  
  if(_.isEmpty(_.trim(search))) return types
  
  _.forEach(_.split(search, /\s+/g), (v, i) => {
    if(v === '-' && lastType) {
      types.push(lastType)
      return
    }
    let t = getInType(lang, v)
    if(t) {
      hasSame = lastType === t
      lastType = t
      types.push(t)
    }
  })
  
  if(hasSame && !f.search.includes('-')) {
    f.info(`
      \`//.fun// int**--**\` ➞ int **int int** //-${f.tLong({en: "instead of repeating", "zh-CN": "代替重复", "zh-TW": "而非重複", es: "en lugar de repetir", ja: "繰り返す代わりに", de: "anstatt zu wiederholen", fr: "au lieu de répéter", ko: "반복하는 대신"})}//
    `)
  }
  
  return types
}

const langTypes = {
  java: {
    f32: 'Float',
    f64: 'Double',
    float: 'Float',
    u8: 'Short',
    u16: 'Integer',
    u32: 'Long',
    u64: 'BigInteger',
    i8: 'Byte',
    i16: 'Short',
    i32: 'Integer',
    i64: 'Long',
    int: 'Integer',
    bool: 'Boolean',
    datetime: 'Date',
    obj: 'Object',
    str: 'String',
    char: 'Character',
  },
  cs: {
    f32: 'float',
    f64: 'double',
    float: 'float',
    u8: 'short',
    u16: 'ushort',
    u32: 'uint',
    u64: 'ulong',
    i8: 'byte',
    i16: 'short',
    i32: 'int',
    i64: 'long',
    int: 'int',
    bool: 'bool',
    datetime: 'DateTime',
    obj: 'object',
    str: 'string',
    char: 'char',
  },
  go: {
    f32: 'float32',
    f64: 'float64',
    float: 'float32',
    u8: 'uint8',
    u16: 'uint16',
    u32: 'uint32',
    u64: 'uint64',
    i8: 'int8',
    i16: 'int16',
    i32: 'int32',
    i64: 'int64',
    int: 'int',
    bool: 'bool',
    datetime: 'SystemTime',
    // obj: 'object',
    str: 'string',
    char: 'rune',
  },
  rs: {
    f32: 'f32',
    f64: 'f64',
    float: 'f32',
    u8: 'u8',
    u16: 'u16',
    u32: 'u32',
    u64: 'u64',
    i8: 'i8',
    i16: 'i16',
    i32: 'i32',
    i64: 'i64',
    int: 'i32',
    bool: 'bool',
    datetime: 'DateTime',
    // obj: 'object',
    str: '&str',
    char: 'char',
  },
  c: {
    f32: 'float',
    f64: 'double',
    float: 'float',
    u8: 'unsigned char',
    u16: 'unsigned ushort',
    u32: 'unsigned int',
    u64: 'unsigned long',
    i8: 'char',
    i16: 'short',
    i32: 'int',
    i64: 'long',
    int: 'int',
    bool: 'bool',
    datetime: 'long long',
    obj: 'object',
    str: 'char *',
    char: 'char',
  },
  numpy: {
    f32: 'np.float32',
    f64: 'np.float64',
    float: 'np.float64',
    u8: 'np.uint8',
    u16: 'np.uint16',
    u32: 'np.uint32',
    u64: 'np.uint64',
    i8: 'np.int8',
    i16: 'np.int16',
    i32: 'np.int32',
    i64: 'np.int64',
    int: 'np.int32',
    bool: 'np.bool',
    datetime: 'np.datetime64',
    obj: 'object',
    str: 'str',
  },
  arrayPy: {
    f32: 'f',
    f64: 'd',
    float: 'f',
    u8: 'u',
    u16: 'H',
    u32: 'I',
    u64: 'L',
    i8: 'b',
    i16: 'h',
    i32: 'i',
    i64: 'l',
    int: 'i',
    // bool: 'b',
    // datetime: 'np.datetime64',
    // obj: 'object',
    // str: 'str',
  },
  
}

/**
 * Map type abbreviations in search text to types in the target language
 * @param {string} [lang] - Target language; defaults to the current editor language
 * @param {string} [text] - Type search text; defaults to the current search query
 * @returns {string|undefined} Type name in the target language
 */
export function getInType(lang, text) {
  let search = text || f.search
  
  let type
  lang = lang || f.editCodeType
  
  function match(...keys) {
    for(let v of _.split(search, /\s+/g) || []) {
      for(let key of keys || []) {
        if(/^[a-z]\d+$/g.test(key)) {
          if(v === key) return true
        } else {
          if(_.startsWith(key, v)) return true
        }
      }
    }
  }
  
  if(match('float')) { // ----------------------- float
    type = 'float'
  } else if(match('f32', 'float32', 'f3')) { // ----------------- f32
    type = 'f32'
  } else if(match('float64', 'f64', 'double', 'f6')) { // ---------- f64
    type = 'f64'
  } else if(match('uint32', 'u32', 'u3')) { // ------------------ u32
    type = 'u32'
  } else if(match('uint8', 'u8')) { // -------------------- u8
    type = 'u8'
  } else if(match('uint16', 'u16', 'u1')) { // ------------------ u16
    type = 'u16'
  } else if(match('uint64', 'u64', 'u6')) { // ------------------ u64
    type = 'u64'
  } else if(match('int')) { // ------------------------- int
    type = 'int'
  } else if(match('int8', 'i8')) { // --------------------- i8
    type = 'i8'
  } else if(match('int16', 'i16', 'short', 'i1')) { // ------------------- i16
    type = 'i16'
  } else if(match('int32', 'i32', 'i3')) { // ------------------- i32
    type = 'i32'
  } else if(match('int64', 'i64', 'long', 'i6')) { // -------------- i64
    type = 'i64'
  } else if(match('bool')) { // -------------------------- bool
    type = 'bool'
  } else if(match('datetime', 'time', 'date')) { // ---------- datetime
    type = 'datetime'
  } else if(match('object', 'obj')) { // ------------------------- obj
    type = 'obj'
  } else if(match('string', 'str')) { // ------------------ str
    type = 'str'
  } else if(match('char')) { // ------------------ char
    type = 'char'
  }
  
  return _.get(langTypes, `${lang}.${type}`);
}

/**
 * Parse command arguments, whitespace, the trailing expression, and remaining text
 * @param {string} argStr - Command argument string
 * @returns {{args: Array<*>, allArgs: *, leadingWhitespace: string, trimmedArgText: string, beforeArgs: string, beforeLastArg: string, beforeLastExpression: string, argsAll: *, argStrTrim: *, lastArg: string, surplusNoLastExpression: *, surplusNoLastArg: *, surplusNoArgs: *, beginSpaceStr: string, lastExpression: string}} Complete argument parsing result
 */
export function getArg(argStr) {
  if(lastArgStr === argStr &&
    f.__resultGetArg &&
    f.startsWithSpace === lastIsStartSpace &&
    f.startsWithDoubleSpace === lastIsStartDoubleSpace
  ) {
    return f.__resultGetArg;
  }
  
  argStr = argStr || ''
  
  lastArgStr = argStr
  lastIsStartSpace = f.startsWithSpace
  lastIsStartDoubleSpace = f.startsWithDoubleSpace
  
  // All arguments within the line
  let argsAll = argStr.split(/\s+/).filter((e) => {
    return !!e
  })
  
  let {beginSpaceStr, argStrTrim} = getArgStr(argStr)
  let {args, surplusNoArgs} = getArgs(argStr)
  let {lastArg, surplusNoLastArg} = getLastArg(argStr)
  let {lastExpression, surplusNoLastExpression} = f.parseLastExpression(argStr)
  lastExpression = lastExpression || ''
  surplusNoLastExpression = surplusNoLastExpression || ''
  
  if(_.size(args) === 0) {
    if(lastExpression) {
      args = [lastExpression]
      surplusNoArgs = surplusNoLastExpression
    } else {
      surplusNoArgs = argStr
    }
  }
  
  
  let r = {
    argsAll, // All arguments in the line
    beginSpaceStr,
    argStrTrim,
    args, // Not necessarily extracted from the start of the line
    surplusNoArgs,
    lastArg,
    surplusNoLastArg,
    lastExpression, // Expression at the end of the line
    surplusNoLastExpression,
  }
  
  return withAliases(r, {
    allArgs: 'argsAll',
    leadingWhitespace: 'beginSpaceStr',
    trimmedArgText: 'argStrTrim',
    beforeArgs: 'surplusNoArgs',
    beforeLastArg: 'surplusNoLastArg',
    beforeLastExpression: 'surplusNoLastExpression'
  })
}

/**
 * Split arguments
 * @param argStr
 * @returns {any[]}
 */
function splitArgs(argStr) {
  if(!argStr) {
    return []
  }
  if(typeof argStr !== 'string') {
    console.warn('被分割的参数不是字符串:')
    console.warn(argStr)
    return []
  }
  
  // Handle quoted text
  let argStr2 = argStr
  argStr2 = argStr.replace(/(?<a>["']).+?\k<a>/g, (e) => {
    if(/\s*,\s*/g.test(e)) return e
    
    return e[0] + f.encoder.encodeToken(e.slice(1, -1)) + e[0];
  })
  
  argStr2 = _.trim(argStr2)
  
  let arr = argStr2.replace(/,/g, ' ').replace(/\s+$/, '').replace(/ {2,}/g, ' ').split(' ')
  
  return arr.map((e) => {
    let hasQ = /(?<q>['"]).+(\k<q>)/g.test(e)
    let q = hasQ ? e.substr(0, 1) : ''
    let unCode = hasQ ? f.encoder.decodeToken(e.slice(1, -1)) : undefined
    return unCode ? (q + unCode + q) : e
  }).filter((e) => {
    return !/^\s*$/.test(e);
  });
}

/**
 * Split command arguments and return the remaining text
 * @param {string} argStr - Command argument string
 * @returns {object} Argument list and remaining text
 */
export function getArgs(argStr) {
  let re = withAliases({args: [], surplusNoArgs: argStr}, {beforeArgs: 'surplusNoArgs'})
  if(!argStr) {
    return re
  }
  
  if(f.isJsCmd) {
    return withAliases({
      surplusNoArgs: '',
      args: _.map(_.split(f.encodeString(argStr), /\s+/g), (v, k) => f.decodeString(v))
    }, {beforeArgs: 'surplusNoArgs'})
  }
  
  
  // Separate with two commas; exclude the preceding text from argument extraction
  let surplus
  
  let ss = _.split(argStr, /\breturn\s+/g)
  if(_.size(ss) > 1) {
    surplus = ss[0] + 'return '
    if(ss.size > 2) {
      surplus = _.chain(ss).take(_.size(ss) - 1).join('return ').value()
    }
    argStr = _.last(ss)
    re.surplusNoArgs = ''
  }
  
  if(_.trimEnd(argStr).endsWith(',')) {
    re.surplusNoArgs = _.replace(argStr, /,\s*,/g, ',')
    return re
  } else if(/(,\s*,|\s{2,})/g.test(_.trim(argStr))) {
    // Exclude preceding text from argument extraction:
    // 1. Separated by two commas
    // 2. Separated by two spaces
    let arr = _.split(_.trim(argStr), /(,\s*,|\s{2,})/)
    if(_.size(arr) === 3) {
      if(!surplus) {
        surplus = ''
      }
      surplus += _.first(arr) + (_.includes(arr[1], ',') ? ',' : '')
      argStr = _.last(arr)
      re.surplusNoArgs = ''
    }
  }
  if(typeof argStr !== 'string') {
    console.warn('argStr参数不是字符串:')
    console.warn(argStr)
    return re
  }
  
  
  argStr = f.encodeString(argStr)
  
  // The argument sequence may start after the beginning of the line
  let regx = /(?=[^"'`\u4e00-\u9fa5$a-zA-Z0-9_ ,\.]?)["'`\u4e00-\u9fa5$a-zA-Z0-9_ ,\.]*$/
  let ms = argStr.match(/['"]/g)
  if(ms) {
    if(ms.length % 2 !== 0) {
      regx = /(?=[^`\u4e00-\u9fa5$a-zA-Z0-9_ ,\.]?)[`\u4e00-\u9fa5$a-zA-Z0-9_ ,\.]*$/
    }
  }
  
  argStr.match(regx).forEach((e) => {
    re.args = splitArgs(e)
    re.surplusNoArgs = argStr.replace(regx, '')
  })
  
  // arr.some(/[\u4e00-\u9fa5]/g, e => e)  ➞ g is not treated as an argument
  if(/.*\.(js|vue).*/g.test(f.fast?.currentWindow?.title)) {
    if(/\/g[\s,]+/g.test(argStr)) {
      re.args.shift()
      re.surplusNoArgs += 'g, '
    }
  }
  
  if(surplus) {
    re.surplusNoArgs = surplus + re.surplusNoArgs
  }
  
  // Decode backtick-delimited content
  _.forEach(re.args, (arg, i) => {
    re.args[i] = f.decodeString(arg)
  })
  re.surplusNoArgs = f.decodeString(re.surplusNoArgs)
  
  return re
}

/**
 * Extract the last argument from a command string
 * @param {string} argStr - Command argument string
 * @returns {object} Last argument and remaining text
 */
export function getLastArg(argStr) {
  let re = withAliases({lastArg: '', surplusNoLastArg: argStr}, {beforeLastArg: 'surplusNoLastArg'})
  
  
  if(!argStr) {
    return re
  }
  if(typeof argStr !== 'string') {
    console.warn('argStr参数不是字符串:')
    console.warn(argStr)
    return re
  }
  
  let {args} = getArgs(argStr)
  if(args?.length > 0) {
    re.lastArg = args[args.length - 1]
    re.surplusNoLastArg = argStr.replace(re.lastArg, '')
  }
  
  return re
}

/**
 * Separate leading whitespace from the trimmed argument string
 * @param argStr
 */
function getArgStr(argStr) {
  let beginSpaceStr = ''
  let startSpace = argStr.match(/^\s*/)
  if(startSpace) {
    beginSpaceStr = startSpace[0]
  }
  let argStrTrim = argStr.trim()
  
  return {beginSpaceStr, argStrTrim}
}

export const types = __state_types;

export {cmder, regexp}
// Reuse the command execution functions directly, without a wrapper.
export {exec as cmd, execSync as cmdSync, execShow as cmdShow, execAdminShow as cmdAdminShow} from './cmder.js'
