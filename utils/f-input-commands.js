import {withAliases} from './argument-names.js'
import _ from 'lodash'
import {writeInputDiagnostic} from './input-diagnostics.js'
import {CacheType, getCache, setCache} from './f-common.js'
import {saveBase64Temp} from './f-io.js'
import {currentInputTimingId, withInputTiming, inputTimingPoint} from './f-message.js'

writeInputDiagnostic({phase: 'click-diagnostics-loaded'})

/**
 * Click a matching image on the screen
 * The file argument may be an array; any match triggers a click. The range accepts a screen grid or coordinate region
 * @param {string|string[]} file - Image file path or paths to match
 * @param {*} range - Search region
 * @param {Object} [options={}] - Options object
 * @param {boolean} [options.throwOnTimeout=true] - Throw on timeout; pass false to return false
 * @param {boolean} [options.isNotExitTimeout] - Legacy inverse of throwOnTimeout, used when throwOnTimeout is omitted
 * @param {number} [options.timeout=6000] - Timeout in milliseconds
 * @param {boolean} options.isShow - Whether to display the result
 * @param {boolean} options.withColor - Whether to include color in image matching
 * @param {boolean} [options.isFromBottom=false] - Select the bottommost image match, then the leftmost
 * @returns {Promise<string|false>} Matched image file, or false on an allowed timeout
 */
export async function clickImage(file, range, {isNotExitTimeout, throwOnTimeout = !isNotExitTimeout, timeout = 6000, isShow, withColor, isFromBottom = false} = {}) {
  const target = await f.emit('captureClickTarget', {})
  if(target?.ok !== true) throw new Error(f.t('clickImage target unavailable'))
  let files = _.castArray(file)
  let t_ = new Date()
  let has
  let result
  
  while (true) {
    if(new Date() - t_ > timeout) {
      has = true
      if(throwOnTimeout === false) {
        return false
      } else {
        files = _.map(files, (file, k) => {
          return file.substring(0, 80)
        })
        throw new Error(`${f.t('clickImage not found:')} ${_.join(files, '\n')} .`)
      }
    }
    
    const r = await f.findAnyImage(files, range, {isShow, withColor, isFromBottom})
      .catch(() => ({}))

    if(Number.isFinite(r.x) && Number.isFinite(r.y)) {
      result = r.file
      const clicked = await f.emit('guardedClick', {target: target.target, x: Math.trunc(r.x), y: Math.trunc(r.y)})
      if(clicked?.ok !== true) throw new Error(f.t('clickImage target changed or point is outside the target'))
      
      await f.sleep(200)
      break
    }
    
    await f.sleep(188)
  }
  
  return result
}

/**
 * Click matching text on the screen
 * The text argument may be an array; any match triggers a click. An empty range uses the current window
 * @param {string|string[]} text - Text or texts to match
 * @param {*} range - Search region
 * @param {Object} [options={}] - Options object
 * @param {boolean} [options.throwOnTimeout=true] - Throw on timeout; pass false to return false
 * @param {boolean} [options.isNotExitTimeout] - Legacy inverse of throwOnTimeout, used when throwOnTimeout is omitted
 * @param {number} [options.timeout=6000] - Timeout in milliseconds
 * @param {Object} [options.result={}] - Object that receives the match result
 * @param {boolean} [options.isCompleteMatch=false] - Whether to require an exact text match
 * @param {boolean} [options.isFromBottom=false] - Search bottom to top, then left to right
 * @returns {Promise<string|false>} Matched search text, or false on an allowed timeout
 */
export async function clickText(text, range, {isNotExitTimeout, throwOnTimeout = !isNotExitTimeout, timeout = 6000, result = {}, isCompleteMatch = false, isFromBottom = false} = {}) {
  const diagnose = f.getFilesFromException(new Error()).some(file => /[/\\]cmd[/\\]codex\.js(?:[:?]|$)/i.test(file))
  const diagnosticId = diagnose ? `click-${Date.now()}` : undefined
  const target = await f.emit('captureClickTarget', {})
  if(diagnose) await traceCodexClick(diagnosticId, 'click-target', {ok: target?.ok, target: target?.target, range})
  if(target?.ok !== true) throw new Error(f.t('clickText target unavailable'))
  let t_ = new Date()
  let has
  let r
  while (true) {
    if(new Date() - t_ > timeout) {
      if(diagnose) await traceCodexClick(diagnosticId, 'ocr-timeout', {elapsedMs: new Date() - t_, target: target.target}, true)
      if(throwOnTimeout === false) {
        return false
      } else {
        throw new Error(`${f.t('clickText not found:')} ${text} .`)
      }
    }
    
    await f.sleep(188)
    let {x, y, search, text: allText} = await f.findText(text, range, {isCompleteMatch, isFromBottom})
    if(Number.isFinite(x) && Number.isFinite(y) && !has) {
      result.text = allText
      result.search = search
      r = search
    }
    if(Number.isFinite(x) && Number.isFinite(y)) {
      if(diagnose) await traceCodexClick(diagnosticId, 'ocr-match', {elapsedMs: new Date() - t_, x, y})
      const clicked = await f.emit('guardedClick', {target: target.target, x: Math.trunc(x), y: Math.trunc(y)})
      if(diagnose) await traceCodexClick(diagnosticId, clicked?.ok === true ? 'click-succeeded' : 'click-rejected', {target: target.target, x, y}, clicked?.ok !== true)
      if(clicked?.ok !== true) throw new Error(f.t('clickText target changed or point is outside the target'))
      await f.sleep(200)
      break
    }
  }
  return r
}

/**
 * Search multiple regions with findText and click the first match in the original foreground window.
 * @param {string|string[]} text - Text to match
 * @param {Array} ranges - One or more ranges accepted by findText
 * @param {object} [options] - The same options as clickText
 * @returns {Promise<string|false>} Matched search text, or false on an allowed timeout
 */
export async function clickTextInRegions(text, ranges, {
  isNotExitTimeout, throwOnTimeout = !isNotExitTimeout, timeout = 6000,
  result = {}, isCompleteMatch = false, isFromBottom = false,
} = {}) {
  if(!Array.isArray(ranges) || !ranges.length) throw new TypeError('clickTextInRegions requires at least one range')

  const target = await f.emit('captureClickTarget', {})
  if(target?.ok !== true) throw new Error(f.t('clickText target unavailable'))

  const deadline = Date.now() + timeout
  const notFound = new Error(`${f.t('clickText not found:')} ${text} .`)
  let finished = false
  let match
  try {
    match = await Promise.any(Array.from(ranges, async range => {
      while(!finished && Date.now() <= deadline) {
        await f.sleep(188)
        if(finished) break
        const candidate = await f.findText(text, range, {isCompleteMatch, isFromBottom})
        if(Number.isFinite(candidate.x) && Number.isFinite(candidate.y)) return candidate
      }
      throw notFound
    }))
  } catch (error) {
    const failure = error.errors?.findIndex(cause => cause !== notFound) ?? -1
    if(failure >= 0) throw error.errors[failure]
    if(throwOnTimeout === false) return false
    throw notFound
  } finally {
    // An OCR request already submitted to the Host may still finish.
    finished = true
  }

  const {x, y, search, text: allText} = match
  const clicked = await f.emit('guardedClick', {target: target.target, x: Math.trunc(x), y: Math.trunc(y)})
  if(clicked?.ok !== true) throw new Error(f.t('clickText target changed or point is outside the target'))
  result.text = allText
  result.search = search
  await f.sleep(200)
  return search
}

/** Captures bounded metadata without retaining recognized text or changing click validation. */
async function traceCodexClick(id, phase, details, capture = false) {
  try {
    const current = capture ? await Promise.race([
      f.emit('captureClickTarget', {}),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Input diagnostic snapshot timed out')), 500)),
    ]) : undefined
    writeInputDiagnostic({id, phase, ...details, current: current?.target})
  } catch {
    // Keep recognition and guarded-click errors independent of diagnostics.
  }
}

/**
 * Wait for the specified text to appear on the screen
 * @param {string|string[]} text - Text or texts to wait for
 * @param {*} range - Search region
 * @param {Object} [options={}] - Options object
 * @param {boolean} [options.throwOnTimeout=true] - Throw on timeout; pass false to return false
 * @param {boolean} [options.isNotExitTimeout] - Legacy inverse of throwOnTimeout, used when throwOnTimeout is omitted
 * @param {number} [options.timeout=6000] - Timeout in milliseconds
 * @param {boolean} [options.isCompleteMatch=false] - Whether to require an exact text match
 * @returns {Promise<boolean>} Whether the text was found
 */
export async function waitText(text, range, {isNotExitTimeout, throwOnTimeout = !isNotExitTimeout, timeout = 6000, isCompleteMatch = false} = {}) {
  let t_ = new Date()
  while (true) {
    if(new Date() - t_ > timeout) {
      if(throwOnTimeout === false) {
        return false
      } else {
        throw new Error(`${f.t('waitText not found:')} ${text}`)
      }
    }
    await f.sleep(188)
    const {x, y} = await f.findText(text, range, {isCompleteMatch})
    if(Number.isFinite(x) && Number.isFinite(y)) break
  }
  return true
}


/**
 * Check whether the call originates from child command name discovery
 * @returns {boolean|undefined} True during child name discovery; otherwise undefined
 */
export function isFromFindChildName() {
  if(new Date() - f.timeFindChildName < 2000) return true
  if(f.isOnlyShowInfo) {
    let files = f.getFilesFromException(new Error())
    let hasFindChildNameFile = false
    let hasIn = false
    _.forEach(files, (file, i) => {
      hasFindChildNameFile = hasFindChildNameFile || /\bfind-childname\.js\b/g.test(file)
      hasIn = hasIn || /\bfind-childname\.js\b/g.test(file)
      if(hasFindChildNameFile && hasIn) return false
    })
    if(hasFindChildNameFile && hasIn) {
      return true
    }
  }
}

/**
 * Check whether the current window is a supported code editor
 * @returns {boolean} Whether the current window is VS Code, IDEA, or Visual Studio
 */
export function isEditCode() {
  return f.isVsCode() || f.isIdea64() || f.isVisualStudio()
}

/**
 * Check whether the current window belongs to VS Code
 * @returns {boolean} Whether the current process is Code
 */
export function isVsCode() {
  return f.fast.currentWindow.process === 'Code'
}

/**
 * Enter code and wait for the post-positioning callback
 * @param {string} str - Text to process
 * @param {boolean} [isPasteSample=false] - Whether to use the paste mode that preserves target indentation
 * @returns {Promise<void>} Resolves after positioning, or immediately during child name discovery
 */
export function inputSync(str, isPasteSample) {
  const inputTimingPhase = inputTimingPoint('node-input-sync-begin')
  const inputTimingId = currentInputTimingId()
  return new Promise((resolve, reject) => {
    if(f.isFromFindChildName()) {
      resolve()
      return
    }
    
    f.inputCode(str, isPasteSample)
    
    let cb = f.afterPosition
    f.afterPosition = async () => withInputTiming(inputTimingId, async () => {
      try {
        await cb?.()
        inputTimingPoint('node-after-position-callback', inputTimingPhase)
        resolve()
      } catch(error) {
        reject(error)
        throw error
      }
    })
  })
}

/**
 * Check whether the current window belongs to a supported terminal
 * @returns {boolean} Whether the current process is Termius, Xshell, or wezterm-gui
 */
export function isTerminal() {
  return f.fast.currentWindow.process === 'Termius' ||
    f.fast.currentWindow.process === 'Xshell' ||
    f.fast.currentWindow.process === 'wezterm-gui'
}

/**
 * Get the singular form of the expression, falling back to v
 * @param {string} lastExpression - Current expression
 * @returns {string} Singular expression, or v if the expression is not plural
 */
export function getSingular(lastExpression) {
  lastExpression = lastExpression || f.lastExpression
  if(f.isPlural(lastExpression || '')) {
    return f.singular(lastExpression) || 'v'
  }
  
  return 'v'
}

export async function left(count, noSleep = false) {
  if((await f.editorBridge?.direction?.('left', count))?.success === true) return true
  await (noSleep ? f.scriptSyncNoSleep : f.scriptSync)(`left${count === undefined ? '' : ` (${count})`}`)
}

export async function right(count, noSleep = false) {
  if((await f.editorBridge?.direction?.('right', count))?.success === true) return true
  await (noSleep ? f.scriptSyncNoSleep : f.scriptSync)(`right${count === undefined ? '' : ` (${count})`}`)
}

export async function shiftRight(count, noSleep = false) {
  if((await f.editorBridge?.direction?.('shift right', count))?.success === true) return true
  await (noSleep ? f.scriptSyncNoSleep : f.scriptSync)(`shift right${count === undefined ? '' : ` (${count})`}`)
}

export async function ctrlShiftLeft(noSleep = false) {
  if((await f.editorBridge?.direction?.('ctrl shift left'))?.success === true) return true
  await (noSleep ? f.scriptSyncNoSleep : f.scriptSync)('ctrl shift left')
}

export async function ctrlShiftRight(noSleep = false) {
  if((await f.editorBridge?.direction?.('ctrl shift right'))?.success === true) return true
  await (noSleep ? f.scriptSyncNoSleep : f.scriptSync)('ctrl shift right')
}

/**
 * Paste known text by editing the document through the editor bridge, or fall back to the clipboard and Ctrl+V.
 * @param {string} text - Text to paste
 * @param {boolean} [useBridge=true] - Whether to prefer the editor bridge
 * @param {object} [scriptOptions] - Options for the fallback input script
 * @returns {Promise<boolean>} Whether input was completed through the editor bridge
 */
export async function ctrlV(text, useBridge = true, scriptOptions) {
  if(useBridge && typeof text === 'string' && await f.editorBridge?.isLive?.() &&
    await f.editorBridge.isEditorFocused() === true) {
    const result = await f.editorBridge.input(text)
    if(result?.success === true) {
      await f.emit('resumeInput', {})
      return true
    }
  }

  const copy = typeof text === 'string' ? `copy(${_.replace(text, /\r?\n/g, '\ufffe')})\n` : ''
  await f.scriptSync(`${copy}ctrl${f.isPy() && f.isIdea64() && ' shift alt'} v\nsleep 50`, scriptOptions)
  if(f.isVsCode()) await f.sleep(30)
  return false
}

export async function shiftEnd(noSleep = false) {
  if((await f.editorBridge?.direction?.('shift end'))?.success === true) return true
  await (noSleep ? f.scriptSyncNoSleep : f.scriptSync)('shift end')
}

export async function shiftLeft(count, noSleep = false, scriptOptions) {
  if((await f.editorBridge?.direction?.('shift left', count))?.success === true) return true
  await (noSleep ? f.scriptSyncNoSleep : f.scriptSync)(`shift left${count === undefined ? '' : ` (${count})`}`, scriptOptions)
}

/**
 * Move the caret to the start of the current logical line, falling back to a script if the bridge fails
 * @returns {Promise<void>} Resolves when the operation completes
 */
export async function home() {
  if((await f.editorBridge?.home?.())?.success === true) return
  await f.scriptSync(`
    home
  `)
}

/**
 * Extend the selection down by logical document lines, falling back to a script if the bridge fails
 * @param {number} [count=1] - Number of lines to move
 * @returns {Promise<void>} Resolves when the operation completes
 */
export async function shiftDown(count = 1) {
  if((await f.editorBridge?.shiftDown?.(count))?.success === true) return
  await f.scriptSync(`
    shift down (${count})
  `)
}

/**
 * Extend the selection up by logical document lines, falling back to a script if the bridge fails
 * @param {number} [count=1] - Number of lines to move
 * @returns {Promise<void>} Resolves when the operation completes
 */
export async function shiftUp(count = 1) {
  if((await f.editorBridge?.shiftUp?.(count))?.success === true) return
  await f.scriptSync(`
    shift up (${count})
  `)
}

/**
 * Move the specified lines into the current code block
 * @param {number|string} countLinesOrToKey - Number of lines to move or a stopping keyword
 * @param {number} countLinesInputPositionToEnd - Number of lines from the input position to the block end
 * @returns {Promise<void>}
 */
export async function moveLinesIntoBlock(countLinesOrToKey, countLinesInputPositionToEnd) {
  if(_.isString(countLinesOrToKey) && /^\d+$/g.test(countLinesOrToKey)) countLinesOrToKey = parseInt(countLinesOrToKey)
  if(countLinesOrToKey === 0) countLinesOrToKey = Number.MAX_VALUE
  await f.home()
  await f.shiftDown(countLinesInputPositionToEnd)
  
  let isOut = true
  let t = await f.copyUntilNotEmpty()
  let lines = _.split(t, /\r?\n/g)
  let ends = []
  for(let i = 1; i < countLinesInputPositionToEnd - 1; i++) {
    ends.push(lines[i])
  }
  let end = lines[countLinesInputPositionToEnd - 1]
  if(!end) return
  let indent = _.first(end.match(/^\s*/g))
  if(_.startsWith(end, '  ')) {
    end = end.substring(2)
  } else {
    // return
  }
  let countNotEmpty = 0
  let end_ = _.first(end.match(/^\s*/g)) + '}'
  let line
  let lastTemp
  let i = 0
  let isChildLast = false
  do {
    await f.shiftDown()
    let temp = await f.copyUntilNotEmpty()
    let lineEnding = _.endsWith(temp, '\n')
    if(!lineEnding && lastTemp !== temp) { // Soft-wrapped line
      lastTemp = temp
      continue
    }
    let isEndFile = !lineEnding && lastTemp === temp
    if(isEndFile) {
      t = temp + '\n'
      break
    }
    lastTemp = temp
    if(temp === t && temp) return
    line = _.trimEnd(temp.replace(t, ''))
    let isEmpty = _.isEmpty(_.trim(line))
    if(!isEmpty) countNotEmpty++
    
    t = temp
    let isMore = _.isNumber(countLinesOrToKey) && countNotEmpty >= countLinesOrToKey
    let isOutIndent = _.size(line.match(/^\s*/g)[0] || indent) < _.size(indent)
    
    if(isMore ||
      isOutIndent ||
      (_.isString(countLinesOrToKey) && _.includes(t, countLinesOrToKey))) {
      isOut = false
      let isChild = _.startsWith(line, ' ' + indent)
      if(!((isEmpty && !isMore) ||
        /({|&|\||^[^`]+`)$/g.test(line) ||
        isChild ||
        (isEmpty && isChildLast))) {
        if(isOutIndent ||
          (f.isPy() && isMore && !isChild && countNotEmpty > countLinesOrToKey)) {
          await f.shiftUp()
          t = await f.copyUntilNotEmpty()
        }
        break
      }
      
      if(!isEmpty) isChildLast = isChild
    }
    if(i++ > 100) return
  } while (!_.startsWith(line, end_))
  
  lines = _.split(t, /\r?\n/g)
  for(let i = 0; i < countLinesInputPositionToEnd; i++) {
    lines.shift()
  }
  lines.pop()
  let last
  if(isOut) last = lines.pop()
  
  lines = _.map(lines, (line, k) => f.indentSpace + line)
  _.forEachRight(lines, (line, i) => {
    if(_.isEmpty(_.trim(line))) {
      lines.splice(i, 1)
    } else {
      return false
    }
  })
  
  let blanks = _.takeWhile(lines, (line, i) => _.isEmpty(_.trim(line)))
  _.pullAll(lines, blanks)
  
  lines.push(lines.pop() + f.n0)
  lines.push(...ends, indent ? ('  ' + end) : end)
  if(isOut) lines.push(last)
  lines.push('')
  await f.paste(_.join(lines, '\n'))
}

/**
 * Remove trailing position markers from text
 * @param {string} str - Text to process
 * @returns {string} Text with trailing position markers removed or collapsed
 */
export function removeEnd(str) {
  if(new RegExp(`${f.end} *\\S`, 'g').test(str)) {
    str = _.replace(str, new RegExp(`(?<=(\\r?\\n|^).*\\S+ *)(${_.escapeRegExp(f.end)})+(?= *(\\r?\\n|$))`, 'g'), '')
  } else {
    str = _.replace(str, new RegExp(`(${_.escapeRegExp(f.end)}){2,}`, 'g'), f.end)
  }
  return str
}

/**
 * Delete the selection, falling back to a script if the bridge fails
 * @returns {Promise<void>} Resolves when the operation completes
 */
export async function back() {
  try {
    const selectedText = await f.editorBridge?.getCurrentSelectedText?.()
    if(selectedText) {
      const result = await f.editorBridge?.deleteSelection?.(selectedText)
      if(result?.success === true) return
    }
  } catch (e) {
    // Use the original script implementation if the bridge is unavailable or reading fails
  }
  // language=HTML
  await f.scriptSync(`
    back
  `)
}


/**
 * Move to the end of the current logical line, falling back to a script if the bridge fails
 * @returns {Promise<void>} Resolves when the operation completes
 */
export async function moveToLineEnd() {
  if((await f.editorBridge?.end?.())?.success === true) return
  // language=HTML
  await f.scriptSync(`
    right
    left
    end (5)
  `)
}

/**
 * Select from the line end to the first non-indented position
 * @returns {Promise<void>} Resolves when the operation completes
 */
export async function shiftHomeFromEnd() {
  await moveToLineEnd()
  await shiftHome()
}

/**
 * Select the content after the current line indentation
 * @returns {Promise<void>} Resolves when the operation completes
 */
export async function shiftHome() {
  if(await f.editorBridge?.isLive?.()) {
    await f.editorBridge.shiftHome()
    return
  }
  await f.emit('shiftHome', {})
}

export const clip = null

/**
 * Get types:
 * 1. Prefer types from the search text and stop if any are found
 * 2. Infer types from the argument list if the search has none
 * @returns {string[]} Types found in the search or argument list
 */
export function getTypesForIn() {
  f.typesIn = f.getTypesFromSearch() || []
  if(_.size(f.typesIn) === 0) {
    let removeArgs = []
    _.forEach(f.args, (arg, i) => {
      let t = f.getInType(null, arg)
      if(t) {
        f.typesIn.push(t)
        removeArgs.push(arg)
      }
    })
    _.pullAll(f.args, removeArgs)
  }
  return f.typesIn
}

/**
 * Fill the argument list to the specified count with placeholders
 * @param {number} [count=2] - Desired total argument count
 * @returns {void}
 */
export function formatArgs(count = 2) {
  let n = count - _.size(f.args)
  if(!n > 0) return
  for(let i = 0; i < n; i++) {
    f.args.push(`[[${i + 1}]]`)
  }
}

/**
 * Process empty-line removal markers in input text
 * @param {string} str - Text to process
 * @returns {string} Text after marker processing and newline normalization
 */
export function handleEmptyRemove(str) {
  // Keep or remove blank lines
  str = _.replace(str, /(\r?\n|\r(?!\n))/g, '\n')
  if(_.includes(str, '__emptyRemove__')) {
    let lines = _.split(str, /\r?\n/g)
    let ls = []
    _.forEach(lines, (line, i) => {
      if(_.includes(line, '__emptyRemove__')) {
        line = _.replace(line, /__emptyRemove__/g, '')
        if(!_.isEmpty(_.trim(line))) {
          ls.push(line)
        }
      } else {
        ls.push(line)
      }
    })
    str = _.join(ls, '\n')
  }
  return str
}


/**
 * Normalize the property argument string
 * @param {string} argStr - Property argument text
 * @returns {string} Argument text with normalized commas and a trailing separator
 */
export function getPropArgStr(argStr) {
  let propArgStr = _.replace(argStr, /(?<!\(\s*),?\s*$/g, ', ')
  return _.replace(propArgStr, /(\s*,\s*)+/g, ', ')
}


/**
 * Create a new line at the top of the file and insert text
 * @param {string} code - Code to insert
 */
export async function inputHome(code) {
  if(!code) {
    throw new Error('inputHome arg is empty')
  }
  f.show(['  9 :| f.argText '+'\n     | ', f.argText], true)
  if((await f.editorBridge?.inputTop?.(code))?.success === true) return
  f.inputCode(f.argText + `
    ${f.end}${f.n1}
  `)
  f.afterPosition = async () => {
    // language=HTML
    await f.scriptSync(`
      ctrl home
      sleep 100
      enter
      sleep 100
      up
    `)

    // language=HTML
    f.afterPosition = async () => {
      // language=HTML
      await f.scriptSync(`
        tab
      `)
    }

    f.input.inputString(code + f.n1)
  }
}

/**
 * Create a proxy for the current context
 * @param {Object} that - Calling context
 * @returns {Proxy} Context proxy that supplies empty values and cleans the arr property
 */
export function getProxyInThis(that) {
  return new Proxy(that, {
    get(target, key) {
      if(key === 'arr') {
        let arr = target[key]
        if(!arr) {
          target[key] = []
          arr = target[key]
        }
        _.remove(arr, (v, i) => {
          if(_.isEmpty(_.trim(v))) return true
          
          let ss = _.split(v, /=/g)
          if(_.size(ss) === 1) return
          
          return _.findIndex(arr, (v, i) => _.startsWith(v, ss[0] + '='), i + 1) !== -1
        })
        return arr
      }
      if(!_.has(target, key) || _.isNil(target[key])) {
        return ''
      }
      return _.get(target, key)
    }
  })
}

function handleOr(keys) {
  let ks = []
  let hasOr = false
  _.forEach(keys, (key, i) => {
    let regex = /^(?<left>.*?)\((?<or>[^()]*\|[^()]*)\)(?<right>.*)$/g
    let matchArr
    let has = false
    while ((matchArr = regex.exec(key)) != null) {
      hasOr = true
      has = true
      let l = matchArr.groups.left || ''
      let r = matchArr.groups.right || ''
      let or = matchArr.groups.or
      let ors = _.split(or, '|')
      _.forEach(ors, (or, i) => {
        ks.push(l + or + r)
      })
    }
    if(!has) {
      ks.push(key)
    }
  })
  if(hasOr) {
    return handleOr(ks)
  }
  return ks
}

/**
 * Match the search text against the supplied keywords and their pinyin
 * Return true when an English prefix or pinyin match is found
 * @param {...string} keys - Keywords to match
 * @returns {Promise<boolean|undefined>} True for a keyword match; otherwise undefined
 */
export async function matchPinyinInSearch(...keys) {
  // English
  for(let key of keys || []) {
    for(let word of key.match(/[A-Za-z0-9]+/g) || []) {
      for(let w of _.words(f.search) || []) {
        if(_.size(w) > 1 && _.startsWith(word, w)) {
          return true
        }
      }
    }
  }
  
  // Chinese
  for(let w of _.words(f.search) || []) {
    keys = handleOr(keys)
    
    for(let key of keys || []) {
      let isMatch = await matchPinyin(key, w, false)
      if(isMatch) {
        return isMatch
      }
    }
    
  }
}


/**
 * Check whether the current window title indicates a Markdown file
 * @returns {boolean} Whether the current window title contains an .md extension
 */
export function isEditMd() {
  return /\.(md)\b/g.test(f.fast.currentWindow.title)
}


/**
 * Match search text against the pinyin of a keyword
 * @param {string} key - Keyword whose pinyin is matched
 * @param {string} [search=f.search] - Search text
 * @param {boolean} [isLike=false] - Whether to allow partial pinyin matches
 * @returns {Promise<boolean>} Whether the pinyin matches
 */
export async function matchPinyin(key, search = f.search, isLike = false) {
  let ss = []
  search = _.replace(search, /^\./g, '')
  if(_.includes(search, ' ')) {
    
    ss.push(..._.split(search, /\s+/g))
  } else {
    ss.push(search)
  }
  
  let pinyins = getCache(key, CacheType.pinyin)
  if(!pinyins) {
    pinyins = await getPinyin(key)
    setCache(key, pinyins, CacheType.pinyin)
  }
  
  return _.some(ss, (v, k) => {
    if(pinyins.includes(v)) return true
    
    if(isLike) {
      return (_.size(v) > 1 && _.some(pinyins, (pinyin, k) => _.startsWith(pinyin, v))) || (_.size(v) > 1 && _.some(pinyins, (pinyin, k) => _.endsWith(pinyin, v))) || (_.size(key) > 2 && _.some(pinyins, (pinyin, k) => _.includes(pinyin, v)))
    }
  })
}

/**
 * Match search text against a substring of a keyword pinyin
 * @param {string} key - Keyword whose pinyin is matched
 * @param {string} [search=f.search] - Search text
 * @returns {Promise<boolean>} Whether a pinyin substring matches
 */
export async function likePinyin(key, search = f.search) {
  let ss = []
  if(_.includes(search, ' ')) {
    
    ss.push(..._.split(search, /\s+/g))
  } else {
    ss.push(search)
  }
  
  let pinyins = getCache(key, CacheType.pinyin)
  if(!pinyins) {
    pinyins = await getPinyin(key)
    setCache(key, pinyins, CacheType.pinyin)
  }
  
  
  return _.some(ss, (v, k) => {
    return _.some(pinyins, (pinyin, k) => _.includes(pinyin, v))
  })
}

export let isDouble = false // ,,


/**
 * Check whether the current window title indicates a Vue file
 * @returns {boolean} Whether the current window title contains a .vue extension
 */
export function isEditVue() {
  return /\.(vue)\b/g.test(f.fast.currentWindow.title)
}


/**
 * Set a default value when the trailing expression is empty
 * @param {*} defaultValue - Default expression
 */
export function setDefaultLastExpression(defaultValue) {
  if(!f.lastExpression) {
    f.lastExpression = defaultValue
  }
}


/**
 * Parse the condition expression from the argument string
 * @param {string} argStr - Argument text to parse
 * @returns {{condition: string, beforeCondition: string, surplusNoCondition: string}} Condition and preceding text
 */
export function getCondition(argStr) {
  argStr = f.encodeString(argStr)
  argStr = _.replace(argStr, /.*(-|=)>/g, f.replaceEncode)
  let condition = _.last(_.split(argStr, /([\(\[]|(&&|\|\|)(?=.*[=!>]=)|(?<![><=!])=(?!=))/g))
  let argStr_ = _.chain(_.toArray(argStr)).reverse().join('').value()
  condition = _.last(_.split(condition, /,/g))
  let condition_ = _.chain(_.toArray(condition)).reverse().join('').value()
  let surplusNoCondition = argStr_.replace(condition_, '')
  surplusNoCondition = _.chain(_.toArray(surplusNoCondition)).reverse().join('').value()
  condition = _.trim(f.decodeString(condition))
  surplusNoCondition = f.decodeString(surplusNoCondition)
  if(_.endsWith(surplusNoCondition, '=')) {
    surplusNoCondition += ' '
  }
  return withAliases({condition, surplusNoCondition}, {beforeCondition: 'surplusNoCondition'})
}

/**
 * Remove opposing keywords from the argument string
 * @param {...string} words - Opposing keywords to remove
 * @returns {void}
 */
export function delOppositionFromArgstr(...words) {
  f.argText = _.replace(f.argText, new RegExp(`\\b(${_.escapeRegExp(_.join(words, '|'))}) `, 'g'), v => {
    this.has = true
    return ''
  })
  if(this.has) f.initArgStr()
}


/** Whether the command query starts with whitespace. */
export const isStartSpace = undefined
/** Whether the command query starts with two spaces. */
export const isStartDoubleSpace = undefined
/** Most recent result of getArg(), retained for consumers of the parsed arguments. */
export const __resultGetArg = undefined
/** Last argument extracted from the command argument string. */
export const lastArg = undefined
/** Argument text before the last argument. */
export const surplusNoLastArg = undefined
/** Last expression extracted from the end of the argument string. */
export const lastExpression = undefined
/** Argument text before the last expression. */
export const surplusNoLastExpression = undefined
/** Whether the command query ends with a space; JavaScript commands also check the argument string. */
export const isEndSpace = ''
/** Whether the query ends with two spaces; JavaScript commands also check the argument string. */
export const isEndDoubleSpace = undefined
/** Parsed arguments with their quote marks removed when possible. */
export const argsNoQuotes = undefined
/** Argument text remaining after parsed arguments are removed. */
export const surplusNoArgs = undefined
/** Argument string with surrounding whitespace removed. */
export const argStrTrim = undefined
/** Argument string with trailing whitespace removed, preserving all-whitespace input. */
export const argStrTrimEnd = undefined
/** All nonempty whitespace-separated words in the argument string. */
export const argsAll = undefined
/** Whitespace at the start of the argument string. */
export const beginSpaceStr = undefined
/** Whether the current command text has been cleared since argument initialization. */
export const isClearCmdStr = undefined
/** Leading argument whitespace reused when generating input text. */
export const startSpaceStr = undefined
/** Time at which the command arguments were initialized. */
export const inputTime = undefined
/** Whether the argument text is in a Python keyword-argument or attribute assignment position. */
export const isSetPropPy = undefined
/** Encoded argument string used for punctuation and quote checks. */
export const argStrEncode = undefined
/** Encoded text following the command used for punctuation checks. */
export const argStrEndEncode = undefined
/** Whether the encoded argument or trailing text contains a parenthesis. */
export const isInParenthesis = undefined
/** Whether the encoded argument or trailing text contains a square bracket. */
export const isInBracket = undefined
/** Indentation inserted into generated code for the current language. */
export const indentSpace = undefined
/** Conditional statement terminator used by code templates. */
export const endSemicolon = undefined
/** Semicolon required by the current code language, or an empty string. */
export const endSemicolonSure = undefined
/** Preferred string quote character for the current code language. */
export const quoteChar = undefined
/** Assignment prefix formed from the last expression when no earlier expression remains. */
export const def = undefined
/** Legacy parser field; getArg() currently does not return a last value. */
export const last = undefined
/** First parsed command argument. */
export const arg1 = undefined
/** Second parsed command argument. */
export const arg2 = undefined
/** Third parsed command argument. */
export const arg3 = undefined
/** Fourth parsed command argument. */
export const arg4 = undefined
/** Fifth parsed command argument. */
export const arg5 = undefined
/** Whether no trailing expression was found in the argument string. */
export const isEmptyLastExp = undefined
/** First word of the selected child command name. */
export const funName = undefined
/** Search words following the command's leading query segment. */
export const searchArgs = undefined
/** First search argument segment following the command name. */
export const searchArgStr = undefined

/**
 * Initialize and normalize command arguments
 * @returns {void}
 */
export function initArgStr() {
  // idea tip
  if(false) {
    (async () => {
      window.f = await import('./f.js')
    })()
  }
  
  f.startsWithSpace = _.startsWith(f.search, ' ') || ''
  f.startsWithDoubleSpace = _.startsWith(f.search, '  ') || ''
  f.__resultGetArg = null
  f.__resultGetArg = f.parseArgs(f.argText)
  let {
    argsAll, // All arguments in the line
    beginSpaceStr,
    lastArg,
    surplusNoLastArg,
    lastExpression,
    surplusNoLastExpression,
    args,
    surplusNoArgs,
    argStrTrim,
    last,
  } = f.__resultGetArg
  f.lastArg = lastArg
  f.beforeLastArg = surplusNoLastArg
  f.lastExpression = lastExpression
  f.beforeLastExpression = surplusNoLastExpression
  f.endsWithSpace = _.endsWith(f.search, ' ') || ''
  f.endsWithDoubleSpace = _.endsWith(f.search, '  ') || ''
  if(f.isJsCmd) {
    f.unquotedArgs = _.map(args, (arg, k) => {
      let a = f.decodeString(arg)
      if(a !== arg) return a
      return f.util.unQuotes(arg)
    })
    
    f.endsWithSpace = f.endsWithSpace || _.endsWith(f.argText, ' ') || ''
    f.endsWithDoubleSpace = f.endsWithDoubleSpace || _.endsWith(f.argText, '  ') || ''
  }
  f.args = args
  
  f.beforeArgs = surplusNoArgs
  f.trimmedArgText = argStrTrim
  f.endTrimmedArgText = _.isEmpty(_.trim(f.argText)) ? f.argText : _.trimEnd(f.argText)
  f.allArgs = argsAll
  f.leadingWhitespace = beginSpaceStr
  f.commandCleared = false
  f.startSpaceStr = beginSpaceStr
  f.inputTime = new Date()
  f.isSetPropPy = f.isPy() && /[,(]\s*[a-zA-Z$_][a-zA-Z$\d_]*\s*=$/g.test(argStrTrim)
  if(!f.isSetPropPy && _.endsWith(argStrTrim, '=') && /<[A-Za-z]+/g.test(f.argStrEncode) && (f.argStrEnd.includes('>') || _.startsWith(f.argStrEnd, '"'))) {
    f.isSetPropPy = true
  }
  f.argStrEncode = f.encodeString(f.argText)
  f.argStrEndEncode = f.encodeString(f.argStrEnd)
  f.isInParenthesis = _.includes(f.argStrEncode, '(') || _.includes(f.argStrEndEncode, ')')
  f.isInBracket = _.includes(f.argStrEncode, '[') || _.includes(f.argStrEndEncode, ']')
  
  f.indentSpace = f.isPy() ? '    ' : '  '
  f.endSemicolon = '__endSemicolon__'
  f.endSemicolonSure = ''
  if(['java', 'cs', 'c', 'rs', 'cpp'].includes(f.editCodeType)) {
    f.quoteChar = '"'
    // f.endSemicolon = ';'
    if(!/[^=><]=[^=>]/g.test(f.argStrEncode)) {
      if(f.isInParenthesis || f.isInBracket) {
        f.endSemicolon = ''
      }
    }
    if(_.endsWith(_.trimEnd(f.argStrEnd), ';')) {
      f.endSemicolon = ''
    }
    f.endSemicolonSure = ';'
  } else {
    f.quoteChar = '\''
  }
  f.assignmentPrefix = _.isEmpty(_.trim(f.beforeLastExpression)) ? f.lastExpression + ' = ' : ''
  f.last = last
  let [arg1, arg2, arg3, arg4, arg5] = args || []
  f.arg1 = arg1
  f.arg2 = arg2
  f.arg3 = arg3
  f.arg4 = arg4
  f.arg5 = arg5
  
  f.isEmptyLastExp = _.isEmpty(lastExpression)
  _.forEach(_.split(f.child, /\s+/), (v, i) => {
    if(v) {
      f.funName = v
      return false
    }
  })
  f.searchArgs = []
  f.searchArgStr = ''
  
  let search = _.trimStart(f.search)
  let isStartChar = /^([A-Za-z0-9]|\d{2,2})\s+/g.test(search)
  if(isStartChar || _.includes(search, '  ')) {
    let ss
    if(isStartChar) {
      ss = _.split(search, /(?<=^\S+)\s/)
    } else {
      ss = _.split(search, /\s{2}/)
    }
    ss.shift()
    f.searchArgStr = ss[0]
    f.searchArgs = _.split(_.trim(ss.join(' ')), /\s+/g)
  }
}

/**
 * Check whether the variable name suggests a numeric value
 * @param {string} name - Variable name
 * @returns {boolean} Whether the name matches the integer-name heuristic
 */
export function isNumVar(name) {
  return isIntVar(name)
}

/**
 * Check whether the variable name suggests an integer value
 * @param {string} name - Variable name
 * @returns {boolean} Whether the name matches the integer-name heuristic
 */
export function isIntVar(name) {
  name = _.replace(name, /\(.*\)/g, '')
  return /(^(i|n|j|k)$|\b(len(gth)?|count|max|min|num(ber)?|size|index|col(umn)?|row))/gi.test(_.kebabCase(_.trim(name)))
}

/**
 * Check whether the variable name suggests a boolean value
 * @param {string} name - Variable name
 * @returns {boolean} Whether the name matches the boolean-name heuristic
 */
export function isBoolVar(name) {
  name = _.replace(name, /\(.*\)/g, '')
  if(/^(time|date)[A-Z]+/g.test(name)) return false
  return /\b(has|can|will|is|ok|success|.*able)\b/gi.test(_.kebabCase(_.trim(name)))
}

/**
 * Check whether the variable name suggests a string value
 * @param {string} name - Variable name
 * @returns {boolean} Whether the name matches the string-name heuristic
 */
export function isStrVar(name) {
  name = _.replace(name, /\(.*\)/g, '')
  return /(^(s)$|\b(key|name|text|str|info|msg|message|line)\b)/gi.test(_.kebabCase(_.trim(name)))
}

/**
 * Check whether the variable name suggests a time or date value
 * @param {string} name - Variable name
 * @returns {boolean} Whether the name matches the time/date-name heuristic
 */
export function isTimeVar(name) {
  name = _.replace(name, /\(.*\)/g, '')
  return /(^(t)$|\b(time|date|now)\b)/gi.test(_.kebabCase(_.trim(name)))
}

/**
 * Match keywords against the current child command search
 * @param {...(string|string[])} keyword - Child command keywords to match
 * @returns {boolean} Whether any search word is a prefix of a keyword
 */
export function matchChildWord(...keyword) {
  return hasChildWord(...keyword)
}

/**
 * Check whether a search word is a prefix of a supplied child command keyword
 * @param {...(string|string[])} keyword - Child command keywords to match
 * @returns {boolean} Whether any search word is a prefix of a keyword
 */
export function hasChildWord(...keyword) {
  if(_.size(keyword) === 1) {
    keyword = keyword[0]
  }
  if(_.isArray(keyword)) {
    return _.some(keyword, (v, k) => hasChildWord(v))
  }
  
  return _.some(_.split(_.trim(f.search), /\s+/g), (v, k) => _.startsWith(keyword, v))
}


/**
 * Insert a generated function definition
 * An empty argument string produces a parameterless function
 * @param {string} args - Argument list
 * @param {string} body - Function body
 * @returns {Promise<string>} Generated function name, with () appended for an async function
 */
export async function inputDefineFun(args, body) {
  if(!args) {
    args = ''
  }
  let id = f.util.getTimeId()
  let isAsync = /\bawait /g.test(body)
  let ok = false
  f.afterPosition = async () => {
    await f.shiftHome()
    ok = true
    if(!body) {
      _.delay(() => {
        // language=HTML
        f.input.script(`
          tab
        `)
      }, 500)
    }
  }
  f.inputCode(f.startSpaceStr + `
      ${isAsync ? 'async ' : ''}def fn${id}(${args}):
          ${body || '[[end nsnbc]]'}
      
      [[0]]
  `)
  
  let t_ = new Date()
  while (!ok) {
    if(new Date() - t_ > 600) break
    await f.sleep(20)
  }
  return `fn${id}${isAsync ? '()' : ''}`
}


/**
 * Find the first matching candidate with at most four requests in flight per group.
 * Stops starting queued candidates after a hit; requests already sent are allowed to finish.
 * @param {Array<string|{file: string, range?: string|null, isShow?: boolean, withColor?: boolean, isFromBottom?: boolean}>} candidates - Paths or data URLs, optionally with per-image overrides
 * @param {string|null} [range] - Shared search region; omit to use the current window
 * @param {{isShow?: boolean, withColor?: boolean, isFromBottom?: boolean}} [options] - Shared matching options
 * @returns {Promise<Object>} First match plus its file, or {}; rejects if all candidates miss/fail and any request failed
 */
export function findAnyImage(candidates, range, options = {}) {
  if(!Array.isArray(candidates) || Array.from(candidates).some(candidate =>
    typeof candidate !== 'string' && (!candidate || typeof candidate.file !== 'string'))) {
    return Promise.reject(new TypeError('findAnyImage expects image paths or candidates with a file'))
  }
  const pending = candidates.map(candidate => typeof candidate === 'string'
    ? {...options, range, file: candidate}
    : {...options, range, ...candidate})
  if(!pending.length) return Promise.resolve({})
  return new Promise((resolve, reject) => {
    let next = 0
    let workers = Math.min(4, pending.length)
    let found = false
    const failures = []

    /** Start another candidate only while this group still needs a match. */
    async function search() {
      while (!found && next < pending.length) {
        const index = next++
        const {file, range, ...options} = pending[index]
        try {
          const match = await f.findImage(file, range, options)
          if(!found && Number.isFinite(match?.x) && Number.isFinite(match?.y)) {
            found = true
            resolve({...match, file})
            return
          }
        } catch (error) {
          failures[index] = {error}
        }
      }
      if(--workers === 0 && !found) {
        const failure = failures.find(Boolean)
        if(failure) reject(failure.error)
        else resolve({})
      }
    }

    for(let i = 0; i < Math.min(4, pending.length); i++) void search()
  })
}

/**
 * Find an image on the screen
 * Returned coordinates refer to the center of the matching image
 * @param {string} file - File path or image data URL
 * @param {string|null} [range] - Screen-grid indices (such as 0,1) or a coordinate region. An empty value uses the current window
 * @param {Object} [options] - Matching options
 * @param {boolean} [options.isShow=false] - Whether to display the result
 * @param {boolean} [options.withColor=true] - Whether to match in color
 * @param {boolean} [options.isFromBottom=false] - Select bottom to top, then left to right, from up to 100 multi-match candidates
 * @returns {Promise<Object>} Image match coordinates and dimensions, or an error message object
 */
export function findImage(file, range, {isShow, withColor, isFromBottom} = {}) {
  f.__resultFindImage = null
  if(_.startsWith(file, 'data:')) {
    file = saveBase64Temp(file)
  }

  const fromBottom = isFromBottom === true
  const data = JSON.stringify({file, range: range ?? undefined, isShow, withColor})
  return new Promise((resolve, reject) => {
    exe[fromBottom ? 'findImages' : 'findImage']({data}, (err, response) => {
      if(err) {
        f.error(`jrpc:findImage\n${err}`, true)
        reject(err)
        return
      }
      if(response) {
        if(!response.ok) {
          console.error(response.data)
          resolve({msg: response.data})
          return
        }
        try {
          const result = JSON.parse(response.data)
          if(!fromBottom) {
            resolve(result) // {x,y: center  left,top:top-left  width,height: dimensions}
            return
          }
          if(!Array.isArray(result)) {
            if(result && typeof result === 'object' && Object.keys(result).length === 0) {
              resolve({})
              return
            }
            throw new Error('findImage expected a multi-match result array')
          }
          // shortcut: native matching caps candidates at 100; add native directional matching if exhaustive selection is needed.
          const matches = result.filter(match => Number.isFinite(match?.x) && Number.isFinite(match?.y) && match.rate > 0.88)
          matches.sort((a, b) => b.y - a.y || a.x - b.x)
          resolve(matches[0] || {})
        } catch (parseError) {
          reject(parseError)
        }
      } else {
            reject(new Error(f.t('jrpc:findImage returned an empty response')))
      }
    })
  })
}

/**
 * Recognize the IDEA editor state using OCR
 * @param {string} file - File path
 * @param {boolean} isShow - Whether to display the result
 * @returns {Promise<Object>} IDEA state recognized by OCR
 */
export async function getIdeaStateOcr(file, isShow) {
  let data_ = await f.ocr(file, isShow)
  let res = {}
  _.forEach(data_, ([p, t], i) => {
    
    if(_.includes(t, ':')) {
      let regex = /(?<row>\d+)\s*:\s*(?<col>\d+)/g
      let matchArr
      while ((matchArr = regex.exec(t)) != null) {
        res.row = parseInt(matchArr.groups.row)
        res.col = parseInt(matchArr.groups.col)
      }
    }
    
    if(_.includes(t, '字符')) {
      let regex = /(?<selectionLength>\d+)\s*字符/g
      let matchArr
      while ((matchArr = regex.exec(t)) != null) {
        res.selectionLength = parseInt(matchArr.groups.selectionLength)
      }
    }
  })
  
  
  return res
}

/**
 * Retry copying until nonempty text is obtained or the timeout expires
 * @param {number} [deep=0] - Current recursion depth
 * @returns {Promise<string>} Copied text, which may be empty after the retry timeout
 */
export async function ctrlCUntilNotEmpty(deep = 0) {
  let t = await ctrlC()
  let t_ = new Date()
  let has
  while (!t) {
    if(new Date() - t_ > 3000) break
    await f.sleep(20)
    has = true
    t = await ctrlC()
  }
  
  // Check that the copied text is stable
  if(has && deep < 1) {
    await f.sleep(50)
    if(t !== (await ctrlC())) {
      return await ctrlCUntilNotEmpty(1)
    }
  }
  return t
}

/**
 * Copy the current selection or line text
 * @returns {Promise<string>} Copied text
 */
export async function ctrlC() {
  try {
    if((await f.editorBridge?.isLive?.()) && (await f.editorBridge?.getCurrentInputable?.())) {
      const selectedText = await f.editorBridge?.getCurrentSelectedText?.()
      if(selectedText !== null && selectedText !== undefined && selectedText !== '') {
        return selectedText
      }
      if(selectedText === '') {
        const currentLine = await f.editorBridge?.getCurrentLineContent?.()
        if(currentLine !== null && currentLine !== undefined) return currentLine + '\n'
      }
    }
  } catch (e) {
    // Use the original Ctrl+C implementation if the bridge is unavailable or reading fails
  }
  await f.sleep(20)
  
  return new Promise(async (resolve, reject) => {
    exe.ctrlC({data: null}, (err, response) => {
      err ? reject(err) : resolve(response.data)
    })
  })
}

/**
 * Request the running status from Fast
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} Fast running-status response
 */
export function isRunning({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.isRunning(arguments[0], (err, response) => err ? reject(err) : resolve(response))
  })
}

/**
 * Close the specified window
 * @param {string} hwndTitleProcess - Window handle, title, or process name
 * @returns {Promise<Object>} Window-close response from Fast
 */
export function closeWindow(hwndTitleProcess) {
  return new Promise((resolve, reject) => {
    exe.closeWindow({data: hwndTitleProcess}, (err, response) => {
      err ? f.error('grpc: closeWindow' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Play the specified audio
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} Audio-playback response from Fast
 */
export function play({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.play(arguments[0], (err, response) => {
      err ? f.error('grpc: play' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Get information about the current foreground window
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} Foreground-window response from Fast
 */
export function getTopWindow({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.getTopWindow(arguments[0] || {}, (err, response) => {
      err ? f.error('grpc: getTopWindow' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Bring the specified window to the foreground
 * Identify the window with a handle string or a {process, title} object
 * @param {Object} [options={}] - Options object
 * @param {Object|string} options.data - Window handle or process/title description
 * @returns {Promise<Object>} Foreground activation response from Fast
 */
export function setTopWindow({data} = {}) {
  // return {ok}
  if(_.isObject(data)) arguments[0].data = JSON.stringify(data)
  return new Promise((resolve, reject) => {
    exe.setTopWindow(arguments[0], (err, response) => {
      err ? f.error('grpc: setTopWindow' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Register the current JavaScript process ID with Fast
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} Process registration response from Fast
 */
export function setJsPid({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.setJsPid(arguments[0], (err, response) => {
      err ? f.error('grpc: setJsPid' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Update status information in Fast
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} Status update response from Fast
 */
export function setStateInfo({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.setStateInfo(arguments[0], (err, response) => {
      err ? f.error('grpc: setStateInfo' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Ask Fast to restart the JavaScript service
 * @returns {Promise<Object>} JavaScript restart response from Fast
 */
export function restartFastJs() {
  return new Promise((resolve, reject) => {
    exe.restartFastJs({data: ''}, (err, response) => {
      err ? f.error('grpc: restartFastJs' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Notify Fast that a command file has changed
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} Command-file change response from Fast
 */
export function onJsCmdChanged({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.onJsCmdChanged(arguments[0], (err, response) => {
      err ? f.error('grpc: onJsCmdChanged' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Get the pinyin of the text
 * @param {string} text - Text to process
 * @returns {Promise<*>} Parsed pinyin data from Fast
 */
export function getPinyin(text) {
  return new Promise((resolve, reject) => {
    exe.getPinyin({data: text}, (err, response) => {
      err ? f.error('grpc: getPinyin' + '\n' + err, true) : resolve(JSON.parse(response.data))
    })
  })
}

/**
 * Find matching child command names
 * @param {string} key - Child command name query
 * @returns {Promise<Object>} Child-name lookup response, or an empty result after 15 ms
 */
export function findChildName(key) {
  return new Promise((resolve, reject) => {
    exe.findChildName({data: key}, {deadline: new Date(Date.now() + 15)}, (err, response) => {
      if(err?.code === 4) return resolve({ok: true, data: '[]'}) // gRPC DEADLINE_EXCEEDED is an ordinary lookup miss.
      if(err) return reject(err)
      resolve(response)
    })
  })
}

/**
 * Ask Fast to display a success status
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 */
export function showOk({data} = {}) {
  let p = new Promise((resolve, reject) => {
    exe.showOk({data}, (err, response) => {
      err ? f.error('grpc: showOk' + '\n' + err, true) : resolve(response)
    })
  })
  
  p.then()
}

/**
 * Find function names in a file
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} Function-name lookup response from Fast
 */
export function findFunName({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.findFunName(arguments[0], (err, response) => {
      err ? f.error('grpc: findFunName' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Get the foreground window title
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<string>} Foreground window title
 */
export function getTopWindowTitle({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.getTopWindowTitle(arguments[0] || {}, (err, response) => {
      err ? f.error('grpc: getTopWindowTitle' + '\n' + err, true) : resolve(response.data)
    })
  })
}

/**
 * Get the foreground window process name
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<string>} Foreground window process name
 */
export function getTopWindowProcess({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.getTopWindowProcess(arguments[0] || {}, (err, response) => {
      err ? f.error('grpc: getTopWindowProcess' + '\n' + err, true) : resolve(response.data)
    })
  })
}

/**
 * Update the current URL stored by Fast
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} URL update response from Fast
 */
export function setCurrentUrl({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.setCurrentUrl(arguments[0] || {}, (err, response) => {
      err ? f.error('grpc: setCurrentUrl' + '\n' + err, true) : resolve(response)
    })
  })
}

// range:
/**
 * Capture a screen region
 * Range examples: 33,66 specifies grid coordinates; 800,600,1000,700 specifies the top-left and bottom-right coordinates
 * @param {Object|string} [options={}] - Capture options or a screen range
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} Screenshot response from Fast
 */
export function screenShot({data} = {}) {
  if(_.isString(arguments[0])) {
    arguments[0] = {range: arguments[0]}
  }
  return new Promise((resolve, reject) => {
    exe.screenShot(arguments[0] || {}, (err, response) => {
      err ? f.error('grpc: screenShot' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Read the system clipboard content
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<string>} System clipboard text
 */
export function getClipboard({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.getClipboard(arguments[0] || {}, (err, response) => {
      err ? f.error('grpc: getClipboard' + '\n' + err, true) : resolve(response.data)
    })
  })
}

/**
 * Send a response to a generic request
 * @param {Object} [options={}] - Options object
 * @param {*} options.id - Request ID
 * @returns {Promise<Object>|undefined} Fast response, or undefined when the request ID is missing
 */
export function responseCommon({id} = {}) {
  if(!_.get(arguments[0], 'id')) {
    return
  }
  return new Promise((resolve, reject) => {
    exe.responseCommon({data: JSON.stringify(arguments[0])}, (err, response) => {
      err ? f.error('grpc: responseCommon' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Check whether the specified process is running
 * @param {string} processName - Process name
 * @returns {Promise<boolean>} Whether the specified process is running
 */
export function isRunningProcess(processName) {
  processName = _.replace(processName, /\.exe$/g, '')
  return new Promise((resolve, reject) => {
    exe.isRunningProcess({data: processName}, (err, response) => {
      err ? f.error('grpc: isRunningProcess' + '\n' + err, true) : resolve(response.ok)
    })
  })
}

/**
 * Store the automation value and notify Fast
 * @param {boolean} auto - Automation flag
 * @returns {void}
 */
export function hasAuto(auto) {
  f.autoCallback = auto
  exe.hasAuto({}, (err, response) => {
    err && f.error('grpc: hasAuto' + '\n' + err, true)
  })
}

/**
 * Find text in the current editor
 * @param {string} str - Text to find
 * @returns {Promise<Object>} Editor search response from Fast
 */
export function ctrlF(str) {
  return new Promise((resolve, reject) => {
    exe.ctrlF({data: str}, (err, response) => {
      err ? f.error('grpc: ctrlF' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Get the current IDEA state
 * The result contains selectionLength and ok fields
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>|Object} Parsed IDEA state, or an empty object outside IDEA
 */
export function getIdeaState({data} = {}) {
  // for auto code
  // return {selectionLength, ok}
  
  if(!f.isIdea64()) return {}
  
  return new Promise((resolve, reject) => {
    exe.getIdeaState(arguments[0] || {}, (err, response) => {
      err ? f.error('grpc: getIdeaState' + '\n' + err, true) : resolve(JSON.parse(response.data))
    })
  })
}

/**
 * Request the F24 running status from Fast
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} F24 running-status response from Fast
 */
export function isRunningF13({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.isRunningF13(arguments[0] || {}, (err, response) => {
      err ? f.error('grpc: isRunningF13' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Find multiple matching images on the screen
 * @param {string} file - File path or image data URL
 * @param {string|null|{range?: string|null, isShow?: boolean, withColor?: boolean}|boolean} [range] - Search region; also accepts legacy options or a display flag
 * @param {{isShow?: boolean, withColor?: boolean}|boolean} [options] - Matching options or the legacy display flag
 * @returns {Promise<*>} Parsed image-match results from Fast
 */
export function findImages(file, range, options = {}) {
  let request
  if(_.isBoolean(range)) {
    request = {isShow: range}
  } else if(_.isString(range) || _.isNil(range)) {
    request = _.isBoolean(options) ? {range, isShow: options} : {...options, range}
  } else {
    request = {...range}
  }
  if(_.startsWith(file, 'data:')) {
    file = saveBase64Temp(file)
  }

  const data = JSON.stringify({...request, file})
  return new Promise((resolve, reject) => {
    exe.findImages({data}, (err, response) => {
      if(err) {
        reject(err)
        f.error('grpc: findImages' + '\n' + err, true)
        return
      }
      try {
        if(!response) throw new Error('findImages returned an empty response')
        if(response.ok === false) throw new Error(response.data || 'findImages failed')
        resolve(JSON.parse(response.data))
      } catch (error) {
        reject(error)
      }
    })
  })
}

/**
 * Find similar images on the screen
 * @param {string} file - File path
 * @param {*} range - Search region
 * @param {boolean} isShow - Whether to display the result
 * @returns {Promise<*>} Parsed similar-image results from Fast
 */
export function findLikeImages(file, range, isShow) {
  if(_.startsWith(file, 'data:')) {
    file = saveBase64Temp(file)
  }
  return new Promise((resolve, reject) => {
    exe.findLikeImages({data: JSON.stringify({file, range, isShow})}, (err, response) => {
      err ? f.error('grpc: findLikeImages' + '\n' + err, true) : resolve(JSON.parse(response.data))
    })
  })
}


/**
 * Partition an image into recognition regions
 * @param {string} file - File path
 * @param {boolean} isShow - Whether to display the result
 * @returns {Promise<Object>} Image partition response from Fast
 */
export function partitionImage(file, isShow) {
  if(_.startsWith(file, 'data:')) {
    file = saveBase64Temp(file)
  }
  return new Promise((resolve, reject) => {
    exe.partitionImage({data: JSON.stringify({file, isShow})}, (err, response) => {
      err ? f.error('grpc: partitionImage' + '\n' + err, true) : resolve(response)
    })
  })
}


/**
 * Open the specified content in VS Code
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} VS Code open response from Fast
 */
export function editWithVscode({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.editWithVscode(arguments[0] || {}, (err, response) => {
      err ? f.error('grpc: editWithVscode' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Select all in the terminal
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} Terminal select-all response from Fast
 */
export function ctrlAForTerminal({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.ctrlAForTerminal(arguments[0] || {}, (err, response) => {
      err ? f.error('grpc: ctrlAForTerminal' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Read the current terminal command
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<Object>} Terminal command response from Fast
 */
export function getCmdForTerminal({data} = {}) {
  return new Promise((resolve, reject) => {
    exe.getCmdForTerminal(arguments[0] || {}, (err, response) => {
      err ? f.error('grpc: getCmdForTerminal' + '\n' + err, true) : resolve(response)
    })
  })
}


/**
 * Notify Fast that the specified number of windows will close
 * @param {number} n - Number of windows about to close
 * @returns {Promise<Object>} Window-close notification response from Fast
 */
export function willCtrlShiftW(n) {
  return new Promise((resolve, reject) => {
    exe.willCtrlShiftW({data: n}, (err, response) => {
      err ? f.error('grpc: willCtrlShiftW' + '\n' + err, true) : resolve(response)
    })
  })
}

/**
 * Get the full pinyin of the text
 * @param {string} text - Text to process
 * @returns {Promise<string>} Full pinyin text from Fast
 */
export function getPinyinFull(text) {
  return new Promise((resolve, reject) => {
    exe.getPinyinFull({data: text}, (err, response) => {
      err ? f.error('grpc: getPinyinFull' + '\n' + err, true) : resolve(response.data)
    })
  })
}


/**
 * Send a generic request to fast.exe
 * @param {string} topic - Message topic
 * @param {Object} [options={}] - Options object
 * @param {Object} options.data - Request data
 * @returns {Promise<*>} Parsed response data from fast.exe
 */
export function emit(topic, {data} = {}) {
  return new Promise((resolve, reject) => {
    exe.emit({data: _.isString(arguments[1]) ? arguments[1] : JSON.stringify(arguments[1]), topic}, (err, response) => {
      err ? f.error('grpc: emit' + '\n' + err, true) : resolve(JSON.parse(response.data))
    })
  })
}

// grpc auto add
