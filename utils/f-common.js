import path from 'node:path'
import fs from 'node:fs'
import https from 'node:https'
import {execFile} from 'node:child_process'
import cache from 'memory-cache'
import * as Diff from 'diff'
import _ from 'lodash'
import nodemailer from 'nodemailer'
import {emailConfig} from './email.js'
import {createNavigatePayload} from './editor-bridge-path.js'

/**
 * Open a terminal in the specified directory
 * @param {string} cmd - Terminal type or command to enter
 * @param {string} path - Working directory
 */
export function openTerminal(cmd, path) {
  path = path || f.desktop
  let _cmd = `cmd /k cd /d "${path}"`
  
  switch(_.toLower(cmd)) {
    case 'wt':
      path = f.path.normalize(path)
      if(path.endsWith('\\')) path += '.'
      _cmd = `wt -d "${path}"`
      break
    case 'powershell':
      _cmd = `powershell -NoExit -Command "cd '${path}'"`
      break
    default:
      break
  }
  
  if(f.endsWithSpace) {
    f.show(['  8 :| _cmd '+'\n     | ', _cmd], true)
    f.cmd(_cmd)
  } else {
    f.show(['  7 :| _cmd '+'\n     | ', _cmd], true)
    f.cmd(`start "" ${_cmd}`, err => err && f.error(err, true))
  }
}

/**
 * Play the default notification sound
 */
export async function playSound() {
  await f.emit('playSound', {})
}

/**
 * Play the error notification sound
 */
export async function playErrorSound() {
  await f.emit('playErrorSound', {})
}

/**
 * Play the success notification sound
 */
export async function playSuccessSound() {
  await f.emit('playSuccessSound', {})
}

/**
 * Play the cancellation notification sound
 */
export async function playCancelSound() {
  await f.emit('playCancelSound', {})
}

/**
 * Play the start notification sound
 */
export async function playStartSound() {
  await f.emit('playStartSound', {})
}

/**
 * Play the stop notification sound
 */
export async function playStopSound() {
  await f.emit('playStopSound', {})
}

/**
 * Play the completion notification sound
 */
export async function playCompleteSound() {
  await f.emit('playCompleteSound', {})
}

/**
 * Check whether Google is reachable; on Windows, use the current user's system proxy, with TUN support as well.
 * This result indicates Google connectivity; it does not prove that traffic passes through a VPN.
 * @returns {Promise<boolean>} True for the expected response; false on timeout or failure
 */
export async function isVpnConnected() {
  if(process.platform !== 'win32') {
    try {
      const response = await fetch('https://www.google.com/generate_204', {
        signal: AbortSignal.timeout(5000), redirect: 'error',
      })
      await response.body?.cancel()
      return response.status === 204
    } catch (error) {
      return false
    }
  }

  return new Promise(resolve => {
    const script = `
      try {
        $request = [System.Net.HttpWebRequest]::Create('https://www.google.com/generate_204')
        $request.Proxy = [System.Net.WebRequest]::GetSystemWebProxy()
        $request.Timeout = 5000
        $request.AllowAutoRedirect = $false
        $response = $request.GetResponse()
        try { [int]$response.StatusCode } finally { $response.Close() }
      } catch { exit 1 }
    `
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
      {windowsHide: true, timeout: 8000, encoding: 'utf8'}, (error, stdout) => {
        resolve(!error && stdout.trim() === '204')
      })
  })
}

/**
 * Return the progress icon for the given completion ratio
 * @param {number} rate - Completion ratio
 * @returns {string} Progress icon markup, or an empty string
 */
export function getRatioIcon(rate) {
  if(rate === 1) {
    return ``
  }
  if(rate > 3 / 4) {
    return `[//${f.icon.three}//](${_.round(rate * 100)}%)`
  }
  if(rate >= 1 / 2) {
    return `[//${f.icon.two}//](${_.round(rate * 100)}%)`
  }
  if(rate > 1 / 4) {
    return `[//${f.icon.one}//](${_.round(rate * 100)}%)`
  }
  
  return ''
}


/**
 * Get the calling function name from the current exception stack
 * @returns {string} Calling function name, or anonymous if unavailable
 */
export function getFunNameFromException() {
  const err = new Error()
  const stackLines = err.stack.split('\n')
  const currentLine = stackLines[2]
  const match = currentLine.match(/at\s+(.*)\s+\(/)
  if(match && match[1]) {
    return match[1]
  } else {
    return 'anonymous'
  }
}

/**
 * Create a new Error using an existing Error's message and stack
 * @param {Error} originalError - Original Error object
 * @param {string} [newMessage] - New error message; if omitted, use the original error's message
 * @returns {Error} Newly created Error object
 */
export function createErrorFromExisting(originalError, newMessage) {
  const newError = new Error(newMessage || originalError.message)
  
  if(originalError.name) {
    newError.name = originalError.name
  }
  
  if(originalError.stack) {
    newError.stack = originalError.stack
  }
  
  if(originalError.cause !== undefined) {
    newError.cause = originalError.cause
  }
  
  return newError
}


/**
 * Play a feedback sound based on the current task state
 */
export function okSound() {
  f.emit('okSound', {}).then()
}

/**
 * Check whether a process is running using a command
 * @param {string} process - Process name
 * @returns {Promise<boolean>} True if running or if the process query fails; otherwise false
 */
export function isRunningByCmd(process) {
  return new Promise((resolve, reject) => {
    if(!_.endsWith(process, '.exe')) {
      process += '.exe'
    }
    
    f.cmd(`tasklist /fi "imagename eq ${process}" /nh`, (err, outStr) => {
      // A failed process query cannot authorize another launch.
      resolve(!!err || !outStr || outStr.toLowerCase().includes(process.toLowerCase()))
    })
  })
}


let canHttps = {}

/**
 * Make an HTTPS request and invoke the success or failure callback
 * @param {string} url - Request URL
 * @param {Function} cbYes - Success callback
 * @param {Function} cbNo - Failure callback
 */
export function canHttp(url, cbYes, cbNo) {
  if(new Date() - canHttps[url] < 10 * 60_000) {
    cbYes?.().then()
    return
  }
  let isStart = false
  https.get(url, async (res) => {
    if(res.statusCode >= 200 && res.statusCode < 400) {
      canHttps[url] = new Date()
      if(isStart) return
      isStart = true
      await cbYes?.()
    } else {
      resolve({url, accessible: false, statusCode: res.statusCode})
    }
    // Consume response data to free up memory
    res.resume()
  }).on('error', async (e) => {
    if(isStart) return
    isStart = true
    await cbNo?.()
  })
  
  setTimeout(async () => {
    if(isStart) return
    isStart = true
    await cbNo?.()
  }, 1500)
}

/**
 * Open the Fast command terminal
 */
export async function openFastCmd() {
  await f.emit('ctrlShiftJ', {})
}

/**
 * Enter a command in the Fast command terminal
 * @param {string} cmd - Command to enter
 */
export async function inputCmd(cmd) {
  let openFast = f.isFastVisible ? 0 : 1
  if(openFast) {
    // language=HTML
    await openFastCmd()
    let t_ = new Date()
    while (!f.isFastVisible) {
      if(new Date() - t_ > 6000) break
      await f.sleep(20)
    }
  }
  await openFastCmd()
  
  if(f.isFastVisible) {
    await f.scriptSync(`
      ctrl a
    `)
    await f.ctrlV(cmd)
  }
}

/**
 * Generate character-level difference markup for two strings
 * @param {string} oldStr - Original string
 * @param {string} newStr - New string
 * @returns {string} Original text with unchanged characters marked
 */
export function differFromKey(oldStr, newStr) {
  const diff = Diff.diffChars(oldStr, newStr)
  let highlightedOld = ''
  diff.forEach((part) => {
    if(part.removed) {
      highlightedOld += part.value
    } else if(!part.added) {
      highlightedOld += `//${part.value}//`
    }
  })
  
  return highlightedOld
}


/**
 * Filter and sort candidates by text similarity
 * The search builds a separate candidate list without reordering `arr`
 * Values with insufficient similarity are omitted unless `isKeepAll` is true
 * @param {string[]} arr - List of texts to match
 * @param {string} key - Search text
 * @param {object} [options] - Search options
 * @param {object} [options.similarities={}] - Reusable similarity cache
 * @param {boolean} [options.isKeepAll=false] - Whether to keep low-similarity items
 * @returns {{colors: object, list: string[]}} Difference markup and the sorted candidate list
 */
export function find(arr, key, {similarities = {}, isKeepAll} = {}) {
  // return {colors, list}
  let min = 0.2
  let colors = {}
  let list = []
  for(let v of arr || []) {
    if(!similarities[v]) {
      let similarity = f.similarity(v, key)
      similarities[v] = similarity
    }
    
    if(isKeepAll || similarities[v] >= min) {
      colors[v] = differFromKey(v, key)
      list.push(v)
    }
  }
  
  list.sort((a, b) => {
    return similarities[b] - similarities[a]
  })
  
  
  return {colors, list}
}


/**
 * Return a progress icon for the current and total progress
 * @param {number} current - Current progress
 * @param {number} total - Total progress
 * @param {number} [barLength] - Legacy bar length argument; currently unused
 * @returns {string} Progress icon, or an empty string when complete or total is zero
 */
export function createProgressBar(current, total, barLength = 50) {
  if(total === 0) {
    return ``
  }
  current = Math.max(0, Math.min(current, total))
  let percent = (current / total) * 100
  
  if(percent >= 100) {
    return ''
  } else if(percent >= 87.5) {
    return f.icon.pieSeven
  } else if(percent >= 75) {
    return f.icon.pieSix
  } else if(percent >= 62.5) {
    return f.icon.pieFive
  } else if(percent >= 50) {
    return f.icon.pieFour
  } else if(percent >= 37.5) {
    return f.icon.pieThree
  } else if(percent >= 25) {
    return f.icon.pieTwo
  } else if(percent >= 12.5) {
    return f.icon.pieOne
  } else {
    return f.icon.pie
  }
}

/**
 * Record and display task progress information
 * @param {string} key - Task or cache key
 * @param {*} valueOrCurrent - Progress value or current count
 * @param {number} total - Total progress
 */
export function progressInfo(key, valueOrCurrent, total) {
  if(!f.dataToday.infosProgress) {
    f.dataToday.infosProgress = [] // {key value time}
  }
  
  let infosProgress = f.dataToday.infosProgress
  
  let value = valueOrCurrent
  if(_.isNumber(total) && _.isNumber(valueOrCurrent)) {
    value = `${valueOrCurrent}/${total}`
  }
  
  value = _.toString(value)
  _.remove(infosProgress, (v, i) => new Date() - v.time > 12 * 3600_000)
  infosProgress = _.uniqBy(infosProgress, 'key')
  
  let inf = _.find(infosProgress, {key})
  if(inf) {
    inf.value = value
    inf.time = new Date()
  } else {
    infosProgress.unshift({key, value, time: new Date()})
  }
  
  infosProgress.sort((a, b) => parseInt(b.time / 60 / 1000) - parseInt(a.time / 60 / 1000))
  
  if(!_.isEqual(f.dataToday.infosProgress, infosProgress)) f.dataToday.infosProgress = infosProgress
  
  f.debounce('_xy7nc', () => {
    let ls = []
    for(let {key, value, time} of infosProgress || []) {
      let bar = ''
      
      let ok
      let percent = ''
      for(let match of value.matchAll(/^(?<current>\d+)\/(?<total>\d+)$/g) || []) {
        let current = parseInt(match.groups.current)
        let total = parseInt(match.groups.total)
        if(total) {
          ok = current >= total
          bar = createProgressBar(current, total)
          if(bar) {
            bar = `//${bar}//`
          }
          if(!ok) {
            percent = ((current / total) * 100).toFixed(1) + '% '
          }
        }
      }
      if((new Date() - time) > 1 * 3600_000) {
        key = `//${key}//`
        continue
      } else if(new Date() - time < 5 * 60_000) {
        key = `**${key}**`
      }
      if(ok) {
        value = `++${value}++`
      }
      
      
      ls.push(`${key}: [${value} ${bar}](${percent}${f.moment(time).format('HH:mm:ss')})`)
    }
    // language=Text
    f.info(`
      //${f.t('进度')}//
      '
      ${f.formatWithIndent(_.join(ls, '\n'))}
      '
    `, false, {tag: 'progressInfo-bg'})
  }, {delay: 800, maxWait: 800})
}


const timeToSleep = 15 * 60 * 1000

/**
 * Check whether the current idle period is long enough for background tasks
 * @returns {boolean} Whether manual input has been idle longer than the timeout
 */
export function isSleep() {
  return new Date() - f.timeInputManual > timeToSleep
}

/**
 * Send a notification email
 * @param {string} msg - Email or notification content
 * @param {string} theme - Email subject
 * @param {string} to - Recipient address
 */
export function sendEmail(msg, theme, to) {
  const config = emailConfig()
  if(!config) return
  let {user, password} = config
  
  let transporter = nodemailer.createTransport({
    service: '126',  //  Mail server
    secure: true,    //  Secure sending mode
    auth: {
      user, //  Global variable
      pass: password
    }
  })
  msg = _.replace(msg, /\s{3,}/g, '  ')
  let mailOptions = {
    from: user,
    to: to || user,
    subject: theme || '[待办]',
    text: msg,
  }
  
  if(mailOptions.subject === '[待办]' && !_.includes(msg, '.|.')) {
    f.db.sadd('emailTodos', msg).then()
  }
  
  let position = f.getCallPosition()
  transporter.sendMail(mailOptions, (err, data) => {
    if(err) {
      f.error([`${f.t('邮件发送失败')}: ${f.createFromMarker(position)}`, err], true)
    } else {
      
      f.info(f.t('邮件发送成功') + f.createFromMarker(position), false, {tag: 'sendToEmail'})
    }
  })
}

/**
 * Record the current call location
 * @param {number} [without] - Number of stack frames to skip
 */
export function setCallPosition(without = 0) {
  f.setLastRunnedJsOnly(getCallPosition(without + 1))
}

/**
 * Get the call location from the stack
 * @param {number} [without] - Number of stack frames to skip
 * @returns {string|undefined} Call-site location, or undefined if unavailable
 */
export function getCallPosition(without = 0) {
  let p
  // Location ➞ call site
  let files = f.getFilesFromException(new Error())
  for(let i = 0; i < without + 2; i++) {
    files.shift()
  }
  
  p = files[0]
  
  return p
}

let sep = `[, {}\\[\\]:;+=\\-()]`

/** Recover a skipped member selection only for an unambiguous path without calls. */
function jsMemberAtWord(line, word) {
  if(!line.includes('.' + word) || line.includes('\n') || line.includes('//')) return
  const token = new RegExp('(?<![\\w$])' + _.escapeRegExp(word) + '(?![\\w$])', 'g')
  const match = token.exec(line)
  if(!match || token.test(line)) return
  const end = match.index + word.length
  const prefix = line.slice(0, end)
  if(/['"\x60]/.test(prefix) || /^\s*(?:\?\.)?\(/.test(line.slice(end))) return
  const path = prefix.split(/[=(,]/).at(-1).trim().replace(/^(?:return|throw)\s+/, '')
  if(/^[a-zA-Z_$][\w$]*(?:\??\.[a-zA-Z_$][\w$]*|\[(?:[a-zA-Z_$][\w$]*|\d+)\])+$/.test(path)) return path
}

/** Check local bindings in simple parameters and flat destructuring patterns. */
function hasJsBinding(pattern, name) {
  return pattern.split(',').some(part => {
    const binding = part.split('=')[0].trim().replace(/^[{\[]\s*|\s*[}\]]$/g, '')
    return binding.replace(/^(?:\.\.\.|[a-zA-Z_$][\w$]*\s*:)\s*/, '') === name
  })
}

/** Recover a block header when the editor expands straight from parameters to the body. */
function jsBlockBinds(line, name) {
  if(!/^[a-zA-Z_$][\w$]*$/.test(name) || !line.endsWith('{') || line.includes('\n')) return false
  const header = f.encodeQuotes(line)
  if(header.includes('//')) return false
  const arrow = header.match(/(?:\(([^()]*)\)|([a-zA-Z_$][\w$]*))\s*=>\s*\{$/)
  if(arrow) return hasJsBinding(arrow[1] ?? arrow[2], name)
  const loop = header.match(/^for\s*(?:await\s*)?\(\s*(?:const|let|var)\s+(.+?)\s+(?:in|of)\s+/)
  if(loop) return hasJsBinding(loop[1], name)
  const fn = header.match(/^(.+?)\s*\(([^()]*)\)\s*\{$/)
  if(!fn) return false
  const [, head, args] = fn
  if(/^(?:if|while|switch|for|with)$/.test(head)) return false
  if(/^(?:export\s+(?:default\s+)?)?(?:async\s+)?function\b\s*\*?\s*[\w$]*$/.test(head) ||
    /^(?:static\s+)?(?:async\s+)?[a-zA-Z_$][\w$]*$/.test(head) || /^}\s*catch$/.test(head)) {
    return hasJsBinding(args, name)
  }
  return false
}

/** An assignment elsewhere in the expression does not assign the selected variable. */
function jsAssignsTarget(text, name) {
  if(!name || !text.includes('=')) return false
  const code = f.encodeQuotes(text).split('//')[0]
  const target = '(?<![\\w$])' + _.escapeRegExp(f.encodeQuotes(name))
  const member = /(?:\.[\w$]+|\[[\w$]+\])*/.source
  const assignment = /\s*(?:[+*/%&|^-]|&&|\|\||\?\?|\*\*|<<|>>>?)?=(?![=>])/.source
  return new RegExp(target + member + assignment).test(code)
}

/** Match the left side of a declaration or a destructuring reassignment. */
function jsDestructures(text, name) {
  const declaration = text.match(/^(?:(?:let|var|const)\s+|\(\s*)?(\{[^{}]*\}|\[[^\[\]]*\])\s*=(?![=>])/)
  return declaration && hasJsBinding(f.encodeQuotes(declaration[1]), name)
}

/**
 * Infer a variable name from the current editing context
 * @returns {Promise<object>} Inferred variable name, placement flags, selection count, and last selected text
 */
export async function getVarName() {
  let varName
  let last
  let lastlast
  let isAfter
  let isProp
  let isFor
  let firstWord = ''
  let isMatch
  let position
  let positionIsAfter
  let isInCtrlW = true
  let isAfterLine
  
  function setVarName(name, isSure = true, isSuresure) {
    if(isInCtrlW && isSure) {
      if(isMatch && !isSuresure) return
      isMatch = true
    }
    
    function setPosition(without = 0) {
      position = getCallPosition(without)
      position = _.replace(position, /(?<row>\d+)(?=:\d+$)/g, v => {
        return parseInt(v)
      })
    }
    
    varName = name
    name && setPosition(1)
  }
  
  
  function setPositionIsAfter(v = true) {
    isAfter = v
    positionIsAfter = getCallPosition(0)
    positionIsAfter = _.replace(positionIsAfter, /(?<row>\d+)(?=:\d+$)/g, v => {
      return parseInt(v) - 1
    })
  }
  
  let hasDoubleColon = false
  let varNameFirst
  let line = await f.ctrlC()
  let lineEncode = f.encodeString(line)
  const js = f.isJs()
  const sourceLine = js ? _.trim(line) : ''
  let expansions = 0
  let {n} = await f.ctrlWUntil(async t => {
    expansions++
    
    if(['rs', 'java'].includes(f.editCodeType)) {
      t = _.replace(t, /(?<!:)::(?!:)/g, v => {
        hasDoubleColon = true
        return `.__doubleColon__.`
      })
    }
    
    let last_ = last
    if(/^\(.*\)$/g.test(last_)) {
      last_ = last_.substring(1, _.size(last_) - 1)
    }
    let lastEncode = f.encodeString(last_)
    let t_ = _.replace(t, /\b(new|await)\s+/g, '')
    if(/^\(.*\)$/g.test(t_)) {
      t_ = t_.substring(1, _.size(t_) - 1)
    }
    let tEncode = f.encodeString(t_)
    let isEntire = !tEncode.includes(' ')
    
    let isEntireLast = lastEncode && !lastEncode.includes(' ')
    let isVarLast = /^(new +)?[a-zA-Z$_][a-zA-Z$0-9_.?]*$/g.test(last)
    if(isVarLast && !varNameFirst) {
      varNameFirst = last
    }
    if(!isMatch &&
      !(f.fast.currentWindow.process === 'clion64' && _.includes(t, '\n'))) {
      let hasVarLast = last && /[a-zA-Z$_][a-zA-Z$0-9_.?]*/g.test(last)
      if(!varName && last) {
        if(!new RegExp(`^${_.escapeRegExp(last)}[\\[\\(]`, 'g').test(t) &&
          hasVarLast && // ✖ ==
          !/^\s*\p{P}+\s*$/gu.test(t)) {
          if(_.endsWith(t, `(${last})`) || // yy(xx) ➞ xx
            _.endsWith(t, ')') ||
            _.startsWith(t, last + '.') || // a.b.c ➞ a.b
            new RegExp(`(${sep}\\s*|^)${_.escapeRegExp(last)}($|\\s*${sep})`, 'g').test(t)) {
            setVarName(last, false)
            if(!js && new RegExp(`^.*(\\b|^|\\s)${_.escapeRegExp(last)}\\s*(?<![!=><])=(?![=>])`, 'g').test(t)) {
              setPositionIsAfter()
            }
          }
        }
      }
      
      if(f.isJs() && new RegExp(`^.*${_.escapeRegExp(last)}\\s*=>`, 'g').test(t)) {
        setPositionIsAfter()
      }
      let firstLine = _.first(_.split(t, /\r?\n/g))
      let isAssignment = js ? jsAssignsTarget(firstLine, varName) :
        new RegExp(`\\b${_.escapeRegExp(varName)}\\b.*[^><=!]=(?![=>])`, 'g').test(firstLine)
      if(varName && isAssignment) {
        setPositionIsAfter()
      }
      if(!firstWord && /^[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(t)) {
        firstWord = t
        // A later expansion may contain the entire parameter list instead of the binding.
        if(js && expansions === 1 && (jsBlockBinds(sourceLine, t) || jsDestructures(sourceLine, t))) {
          setVarName(t)
        }
      }
      
      let withMid = `[${last}]`
      
      // xx[i]
      //   └──── xx[i]
      if(!last && _.endsWith(t, ']')) {
        setVarName(t, true)
      }
      
      //  ➞ last
      if(hasVarLast || varNameFirst) {
        if(_.isEmpty(_.trim(varName))) {
          // xx.xx(\n)
          //    └──── xx.xx
          let has = true
          if(isVarLast && _.startsWith(t, last + '(')) {
            let {t, n} = await f.ctrlWUntil(t => {
              return !_.startsWith(t, last + '(')
            })
            
            if(t.includes('\n')) {
              let v = _.first(t.match(/(?<=^\s*)[a-zA-Z$_][a-zA-Z$0-9_.]*/) || [''])
              setVarName(v, false)
              has = true
              await f.selectTextInSelection(v, t)
            } else {
              await f.ctrlShiftW(n)
            }
          }
          if(!has) setVarName(last, false)
        }
        
        // key: value
        //      └──── value
        if(_.includes(t, ':') && new RegExp(`:\\s*${_.escapeRegExp(last)}$`, 'g').test(t)) {
          setVarName(last)
        }
        
        // xx()
        // └──── xx()
        if(_.endsWith(last, ')') &&
          isEntireLast &&
          !_.endsWith(t, '.' + last)) {
          setVarName(last)
        }
        
        // a*b
        // └──── a
        if(!/(?<![+*/-])[+*/-](?![+*/-])/g.test(lastEncode) && /(?<![+*/-])[+*/-](?![+*/-])/g.test(tEncode)) {
          setVarName(last)
        }
        
        
        // a == b
        // └── a
        if(isEntireLast &&
          /(==|!=|>=|<=|>|<)/g.test(tEncode) &&
          !/(==|!=|>=|<=|>|<)/g.test(lastEncode) &&
          (_.startsWith(t, last) || _.endsWith(t, last))
        ) {
          setVarName(last)
        }
        
        // aa && bb
        //  └── aa
        if(/(&&|\|\|)/g.test(tEncode) &&
          !/(&&|\|\|)/g.test(lastEncode) &&
          (_.startsWith(t, last) || _.endsWith(t, last))) {
          setVarName(last)
        }
        
        // xx(a, b)
        //    └── a
        if(_.includes(t, ',') &&
          !_.includes(last, ',')) {
          let args = _.split(t, /\s*,\s*/g)
          if(_.some(args, (arg, k) => arg === last)) {
            setVarName(last, true)
          }
        }
        
        // {a, b}
        //  └── a
        if(_.includes(t, '{') &&
          t.indexOf(last) > t.indexOf('{') &&
          _.endsWith(t, '}')) {
          setVarName(last)
        }
        
        // xx[..]
        // └──── xx
        if(new RegExp(`^${_.escapeRegExp(last)}\\[.*\\]$`, 'g').test(t)) {
          setVarName(last)
        }
        
        // xx?a:b
        //  └── xx
        if(_.startsWith(t, last) &&
          new RegExp(`^${_.escapeRegExp(last)}\\s*\\?`, 'g').test(t)) {
          setVarName(last)
          
        }
        
        // xx =
        // └── xx
        if(new RegExp(`^${_.escapeRegExp(last)}(?<![!=><])=(?![=>])`, 'g').test(t)) {
          setVarName(last)
          isAfter = true
          setPositionIsAfter(true)
        }
        
        
        // x aa x
        //   └──── aa Space
        if(!_.includes(last, ' ') && t.includes(' ') && !_.includes(t, '(') && isVarLast) {
          setVarName(last)
        }
        
        
        // [xx]
        //  └── xx
        if(isEntire &&
          !_.includes(lastEncode, ',') &&
          _.endsWith(t, withMid)) {
          setVarName(last, true)
        }
        
        // (xx)
        //  └── xx
        if(isEntire &&
          !_.includes(lastEncode, ',') &&
          _.endsWith(t, `(${last})`)) {
          setVarName(last, true)
        }
        if(!varName && /[.(\[]/g.test(last)) {
          setVarName(last)
        }
        
        // xx.yy
        // └──── xx
        if(_.startsWith(t, last + '.') && isVarLast) {
          setVarName(last)
        }
        
        // !xx ➞ xx
        if(/^[!*]/g.test(t)) {
          setVarName(last)
        }
      }
      
      
      // a + b > 1
      //   └──── a + b
      if(/[+\-*/]/g.test(lastEncode) && /(===?|>=?|<=?)/g.test(t) && !/(===?|>=?|<=?)/g.test(last)) {
        setVarName(last)
      }
      
      
      // a * b
      //   └──── a * b
      if(hasVarLast && /(?<![+*/-])[+*/-](?![+*/-])/g.test(lastEncode) && !isAssignment) {
        setVarName(last, true)
      }
      
      // return xx
      //        └──── xx
      if(/^return /g.test(t)) {
        setVarName(last, true)
      }
      
      // xx.varName
      if(_.includes(last, '.') && isEntire && !t.includes('(')) {
        if(_.endsWith(last, '.' + lastlast)) {
          setVarName(last)
        } else if(isVarLast && _.startsWith(t, last + '.')) {
          setVarName(last)
        }
      }
      
      isProp = isProp || (varName && /^\{.+\}$/g.test(t) && t.includes('\n'))
      isFor = isFor || (varName && /^\s*(_\.)?for/g.test(t))
      if(!varName && !isAfter) {
        // xxx{  |  }
        //    └─────└── Next line
        isAfter = /(\{|^\s*\})\s*$/g.test(last)
        if(isAfter) {
          setPositionIsAfter()
          isAfterLine = true
          varName = false
        }
      }
      
      
    }
    
    // Repeat setVarName  ------------------------------------------------
    if(varName &&
      new RegExp(`^await\\s+${_.escapeRegExp(varName)}`, 'g').test(last)) { // await xxx
      setVarName(last, true, true)
    }
    
    // xx.yy.zz()
    //    └── xx.yy
    if(isVarLast && _.endsWith(t, '.' + last) && isEntire) {
      await f.ctrlW()
      let tt = await f.ctrlC()
      if(new RegExp(`^.*${_.escapeRegExp(t)}\.[a-zA-Z$_][a-zA-Z$0-9_.]*`, 'g').test(tt)) {
        setVarName(t, true)
      }
      
      await f.ctrlShiftW()
    }
    
    // _.round(xxx)
    //   └── _.round(xxx)
    if(varName && varName.includes('(') && new RegExp(`^[a-zA-Z$_][a-zA-Z$0-9_.]*\\.${_.escapeRegExp(f.encodeString(varName))}$`, 'g').test(tEncode)) {
      setVarName(t, true)
    }
    
    // string str,
    //        └──── str
    if(/^[a-zA-Z$_][a-zA-Z$0-9_]*\s+[a-zA-Z$_][a-zA-Z$0-9_]*,\s*$/g.test(t) && varNameFirst) {
      setVarName(varNameFirst, true)
      isAfter = true
      setPositionIsAfter(true)
    }
    
    // await xx()
    //       └──── await xx()
    if(firstWord && new RegExp(`^(await|new) [a-zA-Z$0-9_.\\[\\]]*${_.escapeRegExp(firstWord)}\\(`, 'g').test(t)) {
      setVarName(t, true, true)
    }
    // Skip the single-line case
    if(/\r?\n.*\r?\n/g.test(t) && !last?.includes('\n')) {
      // With no selection Ctrl+C can keep returning the current line plus a newline.
      for(let i = 0; i < expansions; i++) {
        await f.ctrlShiftW(1)
        if(!(await f.ctrlC()).includes('\n')) break
      }
      return true
    }
    
    if(t != last + ',') {
      lastlast = last
      last = t
    }
    
    if(_.startsWith(_.trimStart(t), 'return')) {
      setPositionIsAfter(false)
    }
    
    let hasReturn = _.includes(t, '\n')
    if(hasReturn) {
      // Skip past the current line when it has a trailing comment
      if(!lastlast?.includes('\n') && /(.*\r?\n){2,}/g.test(t) && /\s*(\/\/|(\/\*)?\*|#)\s*/g.test(lineEncode)) {
        await f.ctrlShiftW(1)
      }
      
      
      if(!varName && !_.includes(_.trim(t), '\n')) {
        if(/[a-zA-Z$_\u4e00-\u9fa5][a-zA-Z$0-9_\u4e00-\u9fa5]*/g.test(_.trim(t))) {
          setVarName(_.trim(t))
        }
      }
      
      if(!js && varName && new RegExp(`^\\s*(let|var|const)\\s+\\{(|.+,\\s*)${_.escapeRegExp(varName)}(|\\s*,\\s*.+)\\}`, 'g').test(t)) {
        setPositionIsAfter()
      }
    }
    return hasReturn
  })
  
  
  if(f.fast.currentWindow.process === 'clion64') {
    await f.ctrlShiftW()
    n--
  }
  
  
  isInCtrlW = false
  if(js && firstWord && varName === firstWord) {
    const member = jsMemberAtWord(sourceLine, firstWord)
    if(member) setVarName(member)
  }
  let lastEncode = f.encodeString(last)
  // if(_.includes(_.trim(last), '\n') &&
  //   !/(\|\||&&|[+\-*/\\=])\s*(\r?\n|$)/g.test(last) &&
  //   !/^\s*(if|switch)\b/g.test(last)) { // Code block
  //   setPositionIsAfter()
  // }
  const isDefine = js
    ? [sourceLine, _.trim(last)].some(text => jsAssignsTarget(text, varName) || jsDestructures(text, varName))
    : new RegExp(`^.*\\b${_.escapeRegExp(varName)}\\b(\\s*,\\s*[a-zA-Z$_][a-zA-Z$0-9_]*)*[}\\]]?\\s*[+*\/-]?(?<![!=><])=(?![=>])`, 'g').test(last)
  let isEntireVarName = varName && !_.includes(f.encodeString(varName), ' ')
  // let xxx = 123
  //      └── Next line xxx
  if(!isAfter && isEntireVarName && isDefine) {
    setPositionIsAfter(true)
  }
  
  let varName_ = _.replace(varName, /^\.\.\./g, '')
  if(varName !== varName_) {
    setVarName(varName_)
  }
  if(!isAfter && isProp && isFor) {
    setPositionIsAfter()
    isAfterLine = true
  }
  varName = varName || ''
  // function fn(xxx)
  //              └── Next line xxx
  // Expanding from a parameter can skip the header and select the entire function.
  if(isArgOfDefineFun(last, varName) || (js && jsBlockBinds(sourceLine, varName)) ||
    (varName && js && /^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?function\b.*\)\s*\{\s*$/.test(line) &&
      isArgOfDefineFun(line, varName))) {
    if(!isAfter) {
      setPositionIsAfter()
    }
    isAfterLine = true
  }
  // (let varName)
  // for(let v of ss || []) {
  //         └── Next line v
  if(!isAfterLine && (['js', 'cs'].includes(f.editCodeType)) && new RegExp(`^.*\\(.*\\b(let|var)\\s+(\\[\\s*(([a-zA-Z$_][a-zA-Z$0-9_]*)?\\s*,?\\s*)+)?${_.escapeRegExp(varName)}\\b`, 'g').test(last)) {
    setPositionIsAfter()
    isAfterLine = true
  }
  // (varName = )
  // while ((matchArr = regex.exec(all)) != null) {
  //         └── Next line matchArr
  const isReturn = js && /^return\b/.test(sourceLine)
  if(!isAfterLine && js && !isReturn && new RegExp(`^.*\\(.*\\b${_.escapeRegExp(varName)}\\s*=(?![=>])`, 'g').test(last)) {
    setPositionIsAfter()
    isAfterLine = true
  }
  let isNewLine = false
  if(isReturn && !isAfterLine && isAfter) setPositionIsAfter(false)
  if(varName !== 'this' && _.includes(f.keywords(), varName)) {
    isNewLine = true
    varName = ''
  } else if(!isAfter) {
    let name_ = f.encodeString(varName)
    isNewLine = /\([^(]*$/g.test(name_)
    isAfter = /(?<!\(\s*)[{;]\s*$/g.test(name_)
    if(isAfter) {
      isNewLine = true
      setPositionIsAfter()
      varName = ''
    }
  }
  if(isAfter) isNewLine = true
  
  let isPrintCurrentLine
  // xx, yy
  //       └── xx, yy (Entire line)
  // let isVarOrVars = !_.includes(last, '\n') && !/(?<![!=><])=(?![=>])/g.test(last)
  // let isVars = /^([a-zA-Z$_][a-zA-Z$0-9_.]*\s*,\s*)+$/g.test(_.trim(lastEncode))
  // if(isVarOrVars && (isVars || varName === _.trim(last))) {
  //   setVarName(_.trim(last))
  //   setPositionIsAfter(false)
  //   isNewLine = false
  //   isPrintCurrentLine = true
  // }
  // xx(string yy)
  //           └── yy
  if(/^[a-zA-Z$_][a-zA-Z$0-9_]*\s+[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(varName)) {
    setVarName(_.last(_.split(varName, /\s+/g)))
  }
  
  
  if(varName === false) varName = ''
  if(position) {
    if(positionIsAfter) {
      f.setLastRunnedJs(positionIsAfter)
    }
    f.setLastRunnedJs(position)
  }
  
  if(hasDoubleColon) {
    varName = _.replace(varName, /\.__doubleColon__\./g, '::')
  }
  
  return {varName, isAfter, isAfterLine, n, isNewLine, isPrintCurrentLine, t: last}
}


function isArgOfDefineFun(all, arg) {
  // lambda
  if(/^.*[=-]>/g.test(all)) {
    if(arg) {
      if(new RegExp(`\\b${_.escapeRegExp(arg)}\\s*[=-]>`, 'g').test(all)) {
        return true
      }
      if(new RegExp(`\\(.*\\b${_.escapeRegExp(arg)}\\b.*\\)\\s*[=-]>`, 'g').test(all)) {
        return true
      }
    }
  }
  
  
  // Anonymous function
  if(/^([a-zA-Z$_][a-zA-Z$0-9_]*\s+)?\s*function\s*\(/g.test(all)) {
    return true
  }
  
  // fun
  let has = false
  let regex = /((@[a-zA-Z$_][a-zA-Z$0-9_]*\s+)?\bdef\b|\bfunction\b|\basync\b|([a-zA-Z$_][a-zA-Z$0-9_]*(\s*:)?\s+)*(?<funName>[a-zA-Z$_][a-zA-Z$0-9_]*))\s*\((?<args>.*)\)\s*\{/g
  let matchArr
  let funName
  let args
  while ((matchArr = regex.exec(all)) != null) {
    funName = matchArr.groups.funName
    args = matchArr.groups.args
    has = true
    break
  }
  // xx ) {
  if(/^[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(arg)) {
    let firstLine = _.first(all.match(/^.*/) || [])
    let firstLine_ = _.replace(firstLine, /(?<!\b(if|for|catch)\s*\(.*)\)\s*\{\s*$/g, '')
    if(firstLine !== firstLine_) {
      firstLine_ = _.replace(firstLine_, /\)(?=.*?$)/g, '')
      firstLine_ = f.decodeString(firstLine_)
      let args = _.split(_.replace(firstLine_, /.*\(/g, ''), /\s*,\s*/g)
      if(_.some(args, (a, k) => {
        let isItem = new RegExp(`\\b${_.escapeRegExp(arg)}(\\s*=\\s*|\\b(in|of|,)\\b)`, 'g').test(a)
        if(isItem) return true
        
        // string str
        let isNewArg = new RegExp(`^[a-zA-Z$_][a-zA-Z$0-9_]*\\s+${_.escapeRegExp(arg)}`, 'g').test(a)
        if(isNewArg) return true
        
      })) {
        return true
      }
    }
  }
  
  if(arg) {
    args = _.trim(_.replace(args, /(\.\.\.|[\[\]{}])/g, ''))
    args = _.split(args, /\s*,\s*/g)
    if(!_.includes(args, arg)) {
      return false
    }
  }
  
  if(has && funName && _.includes(f.keywords(), funName)) {
    return false
  }
  
  
  return has
}

/**
 * Generate a unique identifier from a timestamp and an incrementing counter
 * @returns {string} Unique identifier string
 */
export function getId() {
  return `_${_.now()}_${_.uniqueId()}_`
}


/**
 * Check whether a command list contains the specified command
 * @param {string} key - Command search text
 * @param {string[]} cmds - Candidate command list
 * @returns {Promise<object>} Match details containing has and cmd when a command matches
 */
export async function hasCmd(key, cmds) {
  let r = {}
  for(let cmd of cmds || []) {
    if(await f.matchPinyin(key, cmd)) {
      r.has = true
      r.cmd = cmd
    }
  }
  return r
}

/**
 * Normalize an editor navigation path and map the local fastjs-runtime dependency
 * @param {string} file - File path or file URL
 * @param {string} hwnd - Target window handle
 * @param {Object<string, string>|{sourcePathMappings?: Object<string, string>}} [sourcePathMappings] - Source prefix to absolute directory mappings
 * @returns {Promise<string>} Path suitable for editor navigation
 */
export async function normalizeGotoFilePath(file, hwnd, sourcePathMappings = {}) {
  file = _.replace(file, /^file:\/\/\/([a-z]:[\/\\])/i, '$1')
  // A direct map can also contain a prefix named "sourcePathMappings" with a string target.
  if(Object.hasOwn(sourcePathMappings, 'sourcePathMappings') &&
      typeof sourcePathMappings.sourcePathMappings !== 'string') {
    sourcePathMappings = sourcePathMappings.sourcePathMappings ?? {}
  }
  // Source-map prefixes are feature settings, never workstation-specific defaults.
  const normalizedFile = file.replaceAll('\\', '/')
  const mappings = Object.entries(sourcePathMappings).map(([sourcePrefix, targetDirectory]) => ({
    sourcePrefix: sourcePrefix.replaceAll('\\', '/').replace(/\/+$/, '') + '/', targetDirectory,
  })).filter(({sourcePrefix, targetDirectory}) => sourcePrefix !== '/' &&
    typeof targetDirectory === 'string' && targetDirectory !== '' &&
    (path.isAbsolute(targetDirectory) || path.win32.isAbsolute(targetDirectory)))
    .sort((a, b) => b.sourcePrefix.length - a.sourcePrefix.length)
  const mapping = mappings.find(({sourcePrefix}) => normalizedFile.startsWith(sourcePrefix))
  if(mapping) {
    file = mapping.targetDirectory.replaceAll('\\', '/').replace(/\/+$/, '') + '/' +
      normalizedFile.slice(mapping.sourcePrefix.length)
  }
  file = file.replace(/\?(?:v|entry)=[^:]+(?=:\d+(?::\d+)?$|$)/i, '')

  // The local runtime is a sibling of the application directory, whose name can be customized by the user.
  const runtimeDependency = /[^\\/]+[\\/]node_modules[\\/]fastjs-runtime(?=[\\/]|$)/i
  if(runtimeDependency.test(file)) {
    const fastjsRuntime = 'fastjs-runtime'
    const title = hwnd && hwnd !== '0' ? (await f.emit('getWindowTitle', {hwnd})).title : ''
    if(!_.startsWith(title, fastjsRuntime)) {
      file = _.replace(file, runtimeDependency, fastjsRuntime)
    }
  }
  return file
}

/**
 * Navigate to a location in a JavaScript file
 * @param {string} file - Target file path
 * @param {object} [options] - Navigation options
 * @param {boolean} [options.isCurrentWindow] - Whether to use the current window
 * @param {string} [options.process] - Process name
 * @param {string} [options.hwnd] - Handle of the window requesting navigation
 * @param {Object<string, string>} [options.sourcePathMappings] - Source prefix to absolute directory mappings
 * @returns {Promise<void>} Resolves after the navigation attempt finishes
 */
export async function gotoJs(file, {isCurrentWindow, process, hwnd, sourcePathMappings} = {}) {
  file = await normalizeGotoFilePath(file, hwnd, sourcePathMappings)
  if(await openFileWithIdeBridge(file, undefined, undefined, process, hwnd)) {
    return
  }
  f.__isGoingtoJs = true
  try {
    await gotoJs_(file, isCurrentWindow, process)
  } catch (e) {
  }
  f.__isGoingtoJs = false
}

/**
 * Switch to a process window matching the criteria
 * @param {string} process - Process name
 * @param {string} titleOrClassname - Window title or class name
 * @param {object} [options] - Window matching options
 * @param {boolean} [options.sure] - Whether to require an explicit attempt to select a matching window
 * @param {number} [options.timeout=3000] - Window wait timeout in milliseconds
 * @param {boolean} [options.isNotTitle] - Whether to invert the title match
 * @param {string} [options.url] - Browser URL
 * @returns {Promise<boolean|undefined>} True when foreground activation is confirmed; undefined on timeout
 */
export async function gotoProcess(process, titleOrClassname, {sure, timeout = 3000, isNotTitle, url} = {}) {
  let t = new Date()
  let titleReg = new RegExp(`\\b${_.escapeRegExp(titleOrClassname)}\\b`)
  if(_.startsWith(titleOrClassname, '^') || _.endsWith(titleOrClassname, '$')) {
    titleReg = new RegExp(titleOrClassname)
  }
  let n = sure ? 1 : 0
  
  function matchTitle() {
    if(!titleOrClassname) return true
    return _.startsWith(f.fast.currentWindow.title, titleOrClassname) ||
      titleReg.test(f.fast.currentWindow.title) ||
      titleReg.test(f.fast.currentWindow.className)
  }
  
  function notMatch() {
    if(n > 0) return true
    if(f.fast.currentWindow.process !== process) return true
    if(url) {
      if(!(f.fast?.currentUrl || '').includes?.(url)) return true
    }
    
    if(isNotTitle) {
      if(matchTitle()) return true
    } else {
      if(!matchTitle()) return true
    }
  }
  
  while (notMatch()) {
    n--
    if(new Date() - t > timeout) return
    let {ok} = await f.setTopWindow({
      data: JSON.stringify({
        process, title: titleOrClassname, isNotTitle, url
      })
    })
    
    await f.sleep(150)
    // Host confirms the foreground HWND; URL matching still requires the browser state.
    if(ok && !url) return true
  }
  return true
}

async function waitPopup() {
  await f.sleep(200)
  let t_ = new Date()
  let visiable
  while (true) {
    if(new Date() - t_ > 5000) break
    let t = await f.ctrlC()
    if(!t || !_.includes(t, '\n')) {
      visiable = true
      break
    }
    await f.sleep(20)
  }
  return visiable
}

/**
 * Locate a file in the specified editor process
 * Supports line and column numbers appended to the path, for example `xx.cs:11:3`
 * @param {string} process - Editor process name
 * @param {string} file - File path, optionally with line and column numbers
 * @param {number} [deep] - Recursive retry depth
 * @returns {Promise<void>} Resolves after the file navigation process finishes
 */
export async function gotoFile(process, file, deep) {
  const location = createNavigatePayload(file)
  if(await openFileWithIdeBridge(location.path, location.line, location.column, process)) {
    
    return
  }
  if(process === 'devenv') file = location.path
  
  if(!location.line && !location.column && process === f.fast.currentWindow.process && _.includes(f.fast.currentWindow.title, file)) return
  
  switch(process) {
    case 'idea64':
    case 'clion64':
      // language=HTML
      f.scriptWithoutHotkey(`
        esc
      `)
      // language=HTML
      await f.scriptSync(`
        ctrl shift n
        right
        left
      `)
      if(!(await waitPopup())) {
        return
      }
      // language=HTML
      await f.scriptSync(`
        ctrl a
      `)
      await f.ctrlV(file)
      await f.scriptSync(`
        sleep 300
        return
      `)
      break
    case 'devenv':
      // language=HTML
      await f.scriptSync(`
        ctrl  n
        sleep 480
        back
        "${file}"
        sleep 800
        return
      `)
      
      if(!deep) {
        let has = false
        let t_ = new Date()
        while (true) {
          if(new Date() - t_ > 1000) break
          has = _.includes(f.fast.currentWindow.title, file)
          
          if(has) {
            break
          }
          await f.sleep(20)
        }
        if(!has) {
          await gotoFile(process, location.line ? `${file}:${location.line}` : file, 1)
          return
        }
      }
      
      break
    default:
      break
  }
  if(process === 'devenv' && location.line) {
    await f.scriptSync(`ctrl g\n"${location.line}"\nreturn`)
  }
  await f.sleep(200)
}

/**
 * Find a file's project using the project roots reported by the bridge plugin
 * @param {string} file - File path or file URL
 * @param {object} bridge - Editor bridge object
 * @returns {object|null} Project identity, or null if unavailable
 */
function getBridgeProject(file, bridge) {
  if(typeof file !== 'string' || !file.trim() || !bridge?.clients) return null

  let filePath = file.trim()
  if(/^file:/i.test(filePath)) {
    try {
      filePath = decodeURIComponent(new URL(filePath).pathname)
    } catch (e) {
      return null
    }
  }
  filePath = filePath.replace(/:\d+:\d+$/, '')
  try { filePath = fs.realpathSync.native(filePath) } catch (e) {}
  filePath = path.win32.normalize(filePath.replace(/^\/([A-Za-z]:[\\/])/, '$1')).toLowerCase()

  let match = null
  let matchLength = -1
  for(const client of bridge.clients.values()) {
    for(const project of [...(client.source?.projects || []), ...(client.identity?.projects || [])]) {
      if(!project?.name || !project.basePath) continue
      const basePath = path.win32.normalize(project.basePath).toLowerCase()
      if(filePath !== basePath && !filePath.startsWith(`${basePath}\\`)) continue
      if(basePath.length > matchLength) {
        match = {...project, instanceId: client.source?.instanceId || client.identity?.instanceId}
        matchLength = basePath.length
      }
    }
  }
  return match
}

function getLocalRuntimeBridgeProject(file, bridge) {
  if(typeof file !== 'string' || !bridge?.clients) return null
  let filePath = file.replace(/:\d+:\d+$/, '')
  try { filePath = fs.realpathSync.native(filePath) } catch (e) {}
  filePath = path.win32.normalize(filePath).toLowerCase()

  for(const client of bridge.clients.values()) {
    for(const project of [...(client.source?.projects || []), ...(client.identity?.projects || [])]) {
      if(!project?.name || !project.basePath) continue
      try {
        const dependencies = JSON.parse(fs.readFileSync(path.join(project.basePath, 'package.json'), 'utf8')).dependencies
        const runtime = dependencies?.['fastjs-runtime']
        if(typeof runtime !== 'string' || !runtime.startsWith('file:')) continue
        const runtimePath = path.win32.normalize(fs.realpathSync.native(path.resolve(project.basePath, runtime.slice(5)))).toLowerCase()
        if(filePath === runtimePath || filePath.startsWith(`${runtimePath}\\`)) {
          return {...project, instanceId: client.source?.instanceId || client.identity?.instanceId}
        }
      } catch (e) {}
    }
  }
  return null
}

async function openFileWithIdeaFocusBridge(file, line, column, process, hwnd) {
  ({path: file, line, column} = createNavigatePayload(file, line, column))
  try { file = fs.realpathSync.native(file.replace(/:\d+:\d+$/, '')) } catch (e) {}
  const ideaProject = getBridgeProject(file, f.ideaFocusBridge) || getLocalRuntimeBridgeProject(file, f.ideaFocusBridge)
  const ideaWs = ideaProject && f.ideaFocusBridge?.getWs?.(ideaProject.name, ideaProject)
  const isIdeaBridgeConnected = ideaWs &&
    (ideaWs.readyState === ideaWs.OPEN || ideaWs.readyState === 1)
  if(!isIdeaBridgeConnected || !f.ideaFocusBridge?.openFile) return false
  
  try {
    const windows = f.ideaFocusBridge.clients.get(ideaProject.instanceId)?.identity?.nativeWindows
    const runtimeHwnd = [windows?.activeWindowHandle, ...(windows?.windows || []).map(window => window.handle)]
      .find(handle => handle && (!hwnd || BigInt(handle) === BigInt(hwnd))) || windows?.activeWindowHandle
    // Plugin navigation activates its editor even when the handshake HWND is missing or stale.
    if(runtimeHwnd) await f.setTopWindow({data: runtimeHwnd})
    
    await f.ideaFocusBridge.openFile(ideaProject.name, file, line, column, ideaProject)
    return true
  } catch (e) {
    f.error(`[Idea Focus Bridge ${f.t('跳转失败，继续使用原方式')}]: ${e.message}`, false)
    return false
  }
}

async function openFileWithVisualStudioBridge(file, line, column, process) {
  const project = getBridgeProject(file, f.visualStudioBridge)
  const ws = project && f.visualStudioBridge?.getWs?.(project.name, project)
  const connected = ws && (ws.readyState === ws.OPEN || ws.readyState === 1)
  if(!connected || !f.visualStudioBridge?.openFile) return false
  
  try {
    await f.setTopWindow({
      data: JSON.stringify({
        process: process || 'devenv',
        title: '^' + _.escapeRegExp(project.name) + ' ',
      })
    })
    await f.visualStudioBridge.openFile(project.name, file, line, column, project)
    return true
  } catch (e) {
    f.error(`[Visual Studio Bridge ${f.t('跳转失败，继续使用原方式')}]: ${e.message}`, false)
    return false
  }
}

async function openFileWithVsCodeBridge(file, line, column, process) {
  const project = getBridgeProject(file, f.vscodeBridge) || getLocalRuntimeBridgeProject(file, f.vscodeBridge)
  const ws = project && f.vscodeBridge?.getWs?.(project.name, project)
  const connected = ws && (ws.readyState === ws.OPEN || ws.readyState === 1)
  if(!connected || !f.vscodeBridge?.openFile) return false

  try {
    await f.setTopWindow({
      data: JSON.stringify({
        process: process || 'code',
        title: '^' + _.escapeRegExp(project.name) + ' ',
      })
    })
    await f.vscodeBridge.openFile(project.name, file, line, column, project)
    return true
  } catch (e) {
    f.error(`[VS Code Bridge ${f.t('跳转失败，继续使用原方式')}]: ${e.message}`, false)
    return false
  }
}

async function openFileWithIdeBridge(file, line, column, process, hwnd) {
  if(process === 'devenv') {
    return openFileWithVisualStudioBridge(file, line, column, process)
  }
  if(process === 'code') return openFileWithVsCodeBridge(file, line, column, process)
  return openFileWithIdeaFocusBridge(file, line, column, process, hwnd)
}

async function gotoJs_(file, isCurrentWindow, process) {
  file = _.replace(file, /^file:\/\/\/([a-z]:[\/\\])/i, '$1')
  file = f.path.normalize(file || '')
  let projectPath = f.jsPaths.map(f.path.normalize).find(v => file.toLowerCase().startsWith(v.toLowerCase())) || f.path.normalize(f.jsPath)
  file = _.replace(file, new RegExp(`^${_.escapeRegExp(projectPath)}(?=[\\\\/]|$)`, 'i'), '')
  
  let regex = /(?<fileName>.+?)(:(?<row>\d+):(?<col>\d+)|$)/g
  let matchArr
  while ((matchArr = regex.exec(file)) != null) {
    let {fileName, row, col} = matchArr.groups
    row = row || 0
    col = col || 0
    if(fileName) {
      col = parseInt(col) - 1
      process = process || (f.fast?.currentWindow?.process === 'devenv' ? 'devenv' : 'idea64')
      const hasPosition = !(row <= 0 && col <= 0)
      const bridgeOpened = hasPosition
        ? await openFileWithIdeBridge(fileName, row, col + 1, process)
        : await openFileWithIdeBridge(fileName, undefined, undefined, process)
      
      if(bridgeOpened) break
      
      if(!isCurrentWindow) {
        let title = '^' + _.escapeRegExp(path.basename(projectPath)) + ' '
        if(!(await gotoProcess(process, title))) return
      }
      await gotoFile(process, fileName)
      if(hasPosition) {
        // language=HTML
        await f.scriptSync(`
          sleep 200
          ctrl g
        `)
        if(!(await waitPopup())) return
        // language=HTML
        await f.scriptSync(`
          sleep 200
        `)
        await f.paste(`${row}:${col + 1}`)
        // language=HTML
        await f.scriptSync(`
          sleep 100
          return
        `)
      }
      break
    }
  }
}

export const greeks = {
  α: 'alpha',
  β: 'beta',
  γ: 'gamma',
  δ: 'delta',
  ε: 'epsilon',
  ζ: 'zeta',
  η: 'eta',
  θ: 'theta',
  ι: 'iota',
  κ: 'kappa',
  λ: 'lambda',
  μ: 'mu',
  ν: 'nu',
  ξ: 'xi',
  ο: 'omicron',
  π: 'pi',
  ρ: 'rho',
  σ: 'sigma',
  τ: 'tau',
  υ: 'upsilon',
  φ: 'phi',
  χ: 'chi',
  ψ: 'psi',
  ω: 'omega',
}

/**
 * Output notification information synchronously
 * @param {string} msg - Notification content
 * @param {boolean} isShow - Whether to display the notification
 * @param {string} tag - Log tag
 */
export function infoSync(msg, isShow, tag) {
  let info = {
    type: 'info', tag, content: `\r${msg}\r`, isLaterDisplay: isShow,
  }
  setTimeout(() => {
    f.sendToFast(info)
  }, 200)
  
  // language=HTML
  f.info(`
  
  `)
}

export const CacheType = {
  default: _.uniqueId(), pinyin: _.uniqueId(),
}
const caches = {
  [CacheType.default]: new cache.Cache()
}

/**
 * Read an in-memory cache of the specified type
 * @param {string} key - Task or cache key
 * @param {string} [type] - Cache type
 * @returns {*} Cached value
 */
export function getCache(key, type = CacheType.default) {
  if(!_.has(caches, type)) {
    return
  }
  return caches[type].get(key)
}

/**
 * Write to an in-memory cache of the specified type
 * @param {string} key - Task or cache key
 * @param {*} value - Cached value
 * @param {string} [type] - Cache type
 */
export function setCache(key, value, type = CacheType.default) {
  if(!_.has(caches, type)) {
    _.set(caches, type, new cache.Cache())
  }
  caches[type].put(key, value, 30 * 60_000)
}
