import {randomUUID} from 'node:crypto'
import {AsyncLocalStorage} from 'node:async_hooks'
import {setTimeout, clearTimeout} from 'node:timers'
import {fileURLToPath} from 'node:url'
import _ from 'lodash'
import {busGrpc, grpc} from '../proto/bus.js'
import {To} from './channel.js'
import {resolveI18n} from './i18n.js'
import {hasOpenService, isOpenServiceReconnectError, onOpenServiceChange, openServiceClientInterceptor, resumeEnabled, waitForOpenService} from './open-service-auth.js'
import {serviceEndpoints, onEndpointChange} from './service-endpoints.js'
import {bindScriptCallback, currentScriptIdentity, scriptIdentityDisplayId} from './script-identity.js'
import {registerScriptCleanup, currentScriptTimerOwner} from './script-timers.js'
import {currentAutoDotToken, trackAutoDotWork} from './auto-dot-context.js'

for(const output of [process.stdout, process.stderr]) {
  output.on('error', error => {
    if(error.code !== 'EPIPE') throw error
  })
}

const address = () => `127.0.0.1:${serviceEndpoints.CSHARP}`
const reconnectDelay = 100
const reconnectOptions = {
  'grpc.initial_reconnect_backoff_ms': reconnectDelay,
  'grpc.max_reconnect_backoff_ms': 500,
  'grpc.max_receive_message_length': 32 * 1024 * 1024,
  'grpc.max_send_message_length': 32 * 1024 * 1024,
  interceptors: [openServiceClientInterceptor],
}
const clientId = `node-${process.pid}-${randomUUID()}`
let client = new busGrpc.MessageBus(address(), grpc.credentials.createInsecure(), reconnectOptions)
let temporaryClient = new busGrpc.MessageBus(address(), grpc.credentials.createInsecure(), {
  ...reconnectOptions, 'grpc.enable_retries': 0,
})
const temporaryCalls = new Set()
let temporarySession = 0
const handlers = new Map()
const inputTimingContext = new AsyncLocalStorage()
export {currentAutoDotToken, withAutoDotExecution, trackAutoDotWork, drainAutoDotWork} from './auto-dot-context.js'

/** Keeps temporary timing IDs separate from authorization and script identity. */
export function withInputTiming(id, action) {
  return inputTimingContext.run(typeof id === 'string' && /^[a-f0-9]{32}:[1-9][0-9]{0,8}$/.test(id) ? id : undefined, action)
}

/** Returns only the current diagnostic correlation ID. */
export function currentInputTimingId() {
  return inputTimingContext.getStore()
}

/** Sends bounded timing facts directly, without putting diagnostics in the result queue or opening UI. */
export function inputTimingPoint(phase, started = performance.now()) {
  const now = performance.now()
  const id = currentInputTimingId()
  if(id) publish(To.ListenCmdResult, {type: 'inputTiming', tag: id, content: phase + ';phaseMs=' + Math.max(0, now - started).toFixed(3)})
  return now
}
let subscription
let subscriptionTimer
let isShowInfoTime = new Date(0)
let sendToFastQueue = Promise.resolve()

function normalizeData(data) {
  if(data === undefined || data === null) return ''
  if(typeof data === 'object') return JSON.stringify(data)
  return String(data)
}

function createMessage(topic, data, source) {
  return {
    topic,
    data: normalizeData(data),
    source,
    message_id: randomUUID(),
  }
}

function dispatch(message) {
  for(const handler of handlers.get(message.topic)?.values() || []) handler(message.data)
}

/**
 * Publish a message and return the message object immediately
 * @param {string} topic - Message topic
 * @param {*} data - Message data
 * @param {string} [source='node'] - Message source
 * @returns {{topic: string, data: string, source: string, message_id: string}} Submitted message object
 */
export function publish(topic, data, source = 'node') {
  const message = createMessage(topic, data, source)
  const send = () => client.Publish(message, (error, reply) => {
    if(error && error.code !== grpc.status.UNAVAILABLE && !isOpenServiceReconnectError(error)) {
      process.stderr.write(`gRPC 消息发布失败: ${error.message}\n`)
    } else if(reply && !reply.ok && reply.error !== 'Receiver write failed.') {
      process.stderr.write(`gRPC 消息发布失败: ${reply.error}\n`)
    }
  })
  // Best-effort notifications must not accumulate stale actions during a host outage.
  // Callers that require backpressure use publishAsync instead.
  if(!resumeEnabled || hasOpenService()) send()
  return message
}

/**
 * Publish a message and wait for server acknowledgement
 * @param {string} topic - Message topic
 * @param {*} data - Message data
 * @param {string} [source='node'] - Message source
 * @returns {Promise<object>} Server acknowledgement
 */
export function publishAsync(topic, data, source = 'node') {
  const message = createMessage(topic, data, source)
  return new Promise((resolve, reject) => {
    waitForOpenService().then(() => client.Publish(message, (error, reply) => {
      if(error) {
        reject(error)
      } else if(!reply?.ok) {
        reject(new Error(reply?.error || 'gRPC 消息发布失败'))
      } else {
        resolve(reply)
      }
    })).catch(reject)
  })
}

/**
 * Keep waiting until the message client connection is ready
 * @returns {Promise<void>} Resolves when the connection is ready
 */
export function waitForReady() {
  return new Promise(resolve => {
    const check = () => {
      if(resumeEnabled && !hasOpenService()) return setTimeout(check, reconnectDelay)
      client.waitForReady(Date.now() + reconnectDelay, error => {
        if(!error) {
          resolve()
          return
        }
        setTimeout(check, reconnectDelay)
      })
    }
    check()
  })
}

function isAuthenticated() { return hasOpenService() }

/**
 * Publish a channel message to Fast
 * @param {string} channel - Fast channel
 * @param {*} message - Message content
 * @returns {object} Submitted message object
 */
export function publishToFast(channel, message) {
  return publish(channel, message, 'node')
}

/**
 * Publish a channel message to Fast and wait for acknowledgement
 * @param {string} channel - Fast channel
 * @param {*} message - Message content
 * @returns {Promise<object>} Server acknowledgement
 */
export function publishToFastAsync(channel, message) {
  return publishAsync(channel, message, 'node')
}

/**
 * Wait for the Fast gRPC connection to become ready
 * @returns {Promise<void>} Resolves when the connection is ready
 */
export function waitForGrpcReady() {
  return waitForReady()
}

/**
 * Subscribe to one or more Fast channels
 * @param {string|string[]} channels - Channels to subscribe to
 * @param {function(string, string): void} handler - Handler receiving the channel and message
 * @returns {Function[]} List of unsubscribe functions
 */
export function subscribeToFast(channels, handler) {
  return channels.flat().map(channel => subscribe(channel, message => handler(channel, message)))
}

/**
 * Set the most recent notification display time
 * @param {Date|number|null} time - Display time; null resets it
 * @returns {void}
 */
export function setShowInfoTime(time) {
  isShowInfoTime = time || new Date(0)
}

/**
 * Send command results serially to keep consecutive notifications in order
 * @param {object|string} resultObj - Command result object or text
 * @returns {Promise<void>} Promise that resolves when the queued send completes
 */
export function sendToFast(resultObj) {
  let inputTimingPhase = inputTimingPoint('node-result-enqueue')
  if(resultObj?.tag === '__temp') return sendTemporaryInfo(resultObj.content)
  if(typeof resultObj === 'string') resultObj = {type: 'info', content: resultObj}
  if(currentAutoDotToken()) resultObj.autoDotToken = currentAutoDotToken()
  for(const [key, value] of Object.entries(resultObj)) resultObj[key] = resolveI18n(value, globalThis.f?.locale)
  if(!resultObj.isLaterDisplay &&
    globalThis.f?.fast?.hasPerfectMatch &&
    new Date() - isShowInfoTime > 500) {
    resultObj.isLaterDisplay = !resultObj.isLaterDisplay
  }

  const serializedResult = JSON.stringify(resultObj)
  const send = () => {
    inputTimingPhase = inputTimingPoint('node-result-queue-released', inputTimingPhase)
    return publishToFastAsync(To.ListenCmdResult, serializedResult).then(reply => {
      inputTimingPoint('node-result-ack', inputTimingPhase)
      return reply
    })
  }
  sendToFastQueue = sendToFastQueue.then(send, send)
  trackAutoDotWork(sendToFastQueue)
  return sendToFastQueue.catch(error => {
    process.stderr.write(`gRPC 消息发布失败: ${error.message}\n`)
  })
}

/** Publishes literal temporary plaintext only to a connected Host that explicitly supports it. */
async function sendTemporaryInfo(content) {
  if(typeof content !== 'string' || !hasOpenService()) return false
  const session = temporarySession
  // Stay within clipboard discovery's existing 500 ms command deadline.
  const deadline = Date.now() + 400
  let timer
  let capability
  try {
    capability = await Promise.race([
      f.emit('temporaryInfoCapabilities', {}),
      new Promise(resolve => { timer = setTimeout(() => resolve(null), 400) }),
    ])
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
  if(capability?.supported !== true || !hasOpenService() || session !== temporarySession || Date.now() >= deadline) return false
  const message = createMessage(To.ListenCmdResult, {type: 'info', tag: '__temp', content, isLaterDisplay: false}, 'node')
  return new Promise(resolve => {
    const call = temporaryClient.Publish(message, {deadline: new Date(deadline), waitForReady: false}, (error, reply) => {
      temporaryCalls.delete(call)
      resolve(!error && reply?.ok === true)
    })
    temporaryCalls.add(call)
  })
}

let pendingLog

function sendLogBatch(batch, isShow = batch.isShow, runner = batch.runner, tag, includeTag = false) {
  if(pendingLog !== batch) return
  clearTimeout(batch.timer)
  pendingLog = undefined
  if(!batch.content && !includeTag) return

  const message = {
    isLaterDisplay: !isShow,
    ...(includeTag ? {tag} : {}),
    type: 'log',
    content: `\ue607 ${runner}\n` + batch.content.toString() + (batch.content.stack || ''),
  }
  if(batch.scriptId) {
    message.scriptId = batch.scriptId
    message.sourceId = batch.sourceId
  }
  sendToFast(message)
}

function toStrFromObj(msg) {
  if(!msg) {
    return ''
  }

  let r = msg
  const facade = globalThis.f
  if(typeof msg === 'object') {
    if(msg instanceof Error) {
      r = msg.stack || String(msg)
      // Localize known infrastructure errors only; retain the original Error and stack.
      let displayMessage
      if(msg.code === "CONTENT_PASSWORD_REQUIRED") displayMessage = facade?.tLong?.({"zh-CN": "请先配置内容加密密码", "en": "Configure the content encryption password first", "zh-TW": "請先設定內容加密密碼", "ja": "先にコンテンツ暗号化パスワードを設定してください", "es": "Configure primero la contraseña de cifrado de contenido", "de": "Zuerst das Passwort für die Inhaltsverschlüsselung konfigurieren", "fr": "Configurez d’abord le mot de passe de chiffrement du contenu", ko: "먼저 콘텐츠 암호화 비밀번호를 설정하세요"})
      if(msg.code === "CONTENT_PASSWORD_INVALID") displayMessage = facade?.tLong?.({"zh-CN": "内容加密配置无效, 请重新保存内容加密密码", "en": "Content encryption configuration is invalid; save the password again", "zh-TW": "內容加密設定無效，請重新儲存內容加密密碼", "ja": "コンテンツ暗号化設定が無効です。パスワードを保存し直してください", "es": "La configuración de cifrado no es válida; vuelva a guardar la contraseña", "de": "Ungültige Inhaltsverschlüsselung; Passwort erneut speichern", "fr": "Configuration de chiffrement non valide ; enregistrez à nouveau le mot de passe", ko: "콘텐츠 암호화 설정이 올바르지 않습니다. 비밀번호를 다시 저장하세요"})
      if(msg.code === "CONTENT_DECRYPT_FAILED") displayMessage = facade?.tLong?.({"zh-CN": "内容解密失败: 密码不匹配或密文无效", "en": "Content decryption failed: password mismatch or invalid ciphertext", "zh-TW": "內容解密失敗：密碼不符或密文無效", "ja": "復号に失敗しました：パスワードが一致しないか暗号文が無効です", "es": "Error de descifrado: contraseña incorrecta o texto cifrado no válido", "de": "Entschlüsselung fehlgeschlagen: falsches Passwort oder ungültiger Geheimtext", "fr": "Échec du déchiffrement : mot de passe incorrect ou texte chiffré non valide", ko: "콘텐츠 복호화 실패: 비밀번호가 일치하지 않거나 암호문이 올바르지 않습니다"})
      if(displayMessage) r = r.replace(msg.message, () => displayMessage)
      if(!Array.isArray(facade?.jsPaths) || typeof facade?.path?.normalize !== 'function') return r
      r = _.replace(r, /file:\/\/\/.+?:\d+:\d+|(?<=\().+?(?=\))/g, v => {
        let file = _.replace(v, /^file:\/\/\/([a-z]:[\/\\])/i, '$1').replace(/\?(?:v|entry)=[^:]+/, '')
        let projectPaths = facade.jsPaths.filter(v => typeof v === 'string').map(v => facade.path.normalize(v).toLowerCase())
        let filePath = facade.path.normalize(file).toLowerCase()
        if(!projectPaths.some(projectPath => filePath === projectPath || filePath.startsWith(projectPath + facade.path.sep)) || filePath.includes('node_modules')) return v
        return `[//!!${v.replace(/\?(?:v|entry)=[^:]+/, '')}!!//](@goto ${file})(${facade.tLong({"zh-CN": "定位", "en": "Go to source", "zh-TW": "定位", "ja": "ソースへ移動", "es": "Ir al código", "de": "Zur Quelle", "fr": "Aller au code", ko: "소스로 이동"})})`
      })

      return r
    }
    try {
      let msgYml = facade.yml.stringify(msg)
      r = '  ' + msgYml.replace(/\n/g, '\n  ') // Indent objects with two spaces
    } catch (e) {
      if(msg.stack) {
        r = msg.stack
      } else {
        try {
          r = JSON.stringify(msg)
        } catch (e) {
        }
      }
    }
  }
  return r
}


let timeLastGrpcConn = new Date(0)
let lastFromFile
/**
 * Record an error and optionally send it to Fast for display
 * @param {*} msg - Error content
 * @param {boolean} [isShow=true] - Whether to display immediately
 * @param {string} [tag] - Message tag
 * @returns {void}
 */
export function error(msg, isShow = true, tag) {
  if(msg === '') {
    return
  }
  const rpcFailure = typeof msg === 'string' && /^grpc: \w+\r?\nError: (\d+) \w+: ([^\r\n]*)/.exec(msg)
  if(rpcFailure && isOpenServiceReconnectError({code: Number(rpcFailure[1]), details: rpcFailure[2]})) return
  const facade = globalThis.f
  if(typeof facade?.moment !== 'function' || typeof facade?.getFromFile !== 'function' ||
    typeof facade?.formatInputText !== 'function') {
    const text = Array.isArray(msg) ? msg.map(toStrFromObj).join('\n') : toStrFromObj(msg)
    process.stderr.write(String(text) + '\n')
    return
  }

  if(_.startsWith(msg, 'grpc:') && msg.includes('connection')) {
    if(new Date() - timeLastGrpcConn > 30_000) {
      timeLastGrpcConn = new Date()
    } else {
      return
    }
  }

  if(typeof msg === 'string' && (/^ {2,}/.test(msg) || /^\r?\n/.test(msg))) {
    msg = f.formatInputText(' ' + msg)
  }


  let msg2 = toStrFromObj(msg)
  if(msg instanceof Array) {
    let strs = []
    for(let e of msg) {
      strs.push(toStrFromObj(e))
    }
    msg2 = strs.join('\n')
  }
  
  let isDiffFromFile = false
  if(!/__from__.+__/g.test(msg2)) {
    let fromFile = f.getFromFile(msg instanceof Error ? msg : undefined)
    if(fromFile) {
      msg2 = _.trimEnd(msg2)
      if(!_.isEmpty(_.trim(msg2)) && lastFromFile !== fromFile) {
        lastFromFile=fromFile
        isDiffFromFile = true
        msg2 += `\n__from__${fromFile}__\n`
      }
    }
  }

  if(new Date() - f.timeInputManual > 30_000) {
    isShow = false
  }

  // Capture the entry identity now: a later flush can run in another script's context.
  const identity = currentScriptIdentity()
  const scriptId = identity?.scriptId || undefined
  const sourceId = scriptIdentityDisplayId(identity)
  if(pendingLog && (pendingLog.scriptId !== scriptId || pendingLog.sourceId !== sourceId)) sendLogBatch(pendingLog)

  let runner = f.moment().format('HH:mm:ss')
  if(new Date() - f.timeRunJsCmd < 1300) {
    runner = _.trim(f.simpleName(f.child)) + runner
  }

  if(pendingLog) {
    pendingLog.content = pendingLog.content ? pendingLog.content + '\n\n' + msg2 : msg2
  } else {
    pendingLog = {content: msg2, scriptId, sourceId, isShow, runner}
  }
  const batch = pendingLog
  if(tag || isDiffFromFile) {
    sendLogBatch(batch, isShow, runner, tag, true)
    return
  }
  if(!batch.timer) batch.timer = setTimeout(() => sendLogBatch(batch), 200)
}

/**
 * Displays informational output and requests Host INFO logging with an optional script ID.
 * @param {*} msg - Message content
 * @param {boolean} [isShow=false] - Whether to display immediately
 * @param {string} [tag] - Message tag. Existing calls may pass a message options object.
 * @param {boolean} [isFromSelf=false] - Whether the message comes from the current process
 * @returns {void|Promise<boolean>} Temporary messages return their delivery result.
 */
export function log(msg, isShow, tag, isFromSelf) {
  if(tag && typeof tag === 'object') {
    ({tag, isFromSelf} = tag)
  }
  if(tag === '__temp' || msg === 'showFindChildName') return info(msg, isShow, tag, isFromSelf)
  const identity = currentScriptIdentity()
  sendInfo()
  info(msg, isShow, tag, isFromSelf)
  sendInfo({scriptLog: true, identity})
}

let infoList = []
let lastInfoSepTime = 0

function handleInfo(msg, isFromSelf) {
  if(typeof msg === 'string' && /^\s{2,}/.test(msg) && msg.includes('\n')) {
    if(/^\r?\n +/g.test(msg)) {
      msg = f.formatInputText(_.first(msg.match(/(?<=\r?\n) */) || ['']) + msg)
    } else if(/^ +\n/g.test(msg)) {
      msg = f.formatInputText(' ' + msg)
    } else {
      msg = f.trimStartLines(msg)
    }
  }

  let isOnlyShowInfo = f.isOnlyShowInfo
  if(isOnlyShowInfo) {
    if(!lastInfoSepTime || new Date() - lastInfoSepTime > 500) {
      lastInfoSepTime = new Date()
      info('   ' + `--------------------------------------------------------------------`,
        false, null, true)
    }
  }

  // info from an in command automatically includes f.child
  let isOnlyOneShowInfo = f.isOnlyOneShowInfo && new Date() - f.isOnlyOneShowInfo < 200
  let isForInput = new Date() - f.inputTime < 500 &&
    !_.isEmpty(_.trim(f.child)) &&
    !isFromSelf && !isOnlyOneShowInfo

  let hasTitle = false
  if(!isFromSelf && (isOnlyShowInfo || isForInput) && !isOnlyOneShowInfo) {
    let e = new Error()
    let files = f.getFilesFromException(e)
      let inFile = _.find(files, (file, k) => _.includes(file, '\\in\\'))
      if(inFile) {
        // Translate display metadata only; keep f.child as the execution selector.
        const sourceLocation = inFile.replace(/:\d+:\d+$/, '')
        const sourceFile = sourceLocation.startsWith('file:') ? fileURLToPath(sourceLocation) : sourceLocation
        const displayChild = f.translateCmd(sourceFile, f.child, f.locale)
        let fileName = _.first(inFile.match(/(?<=[\\\/])[^\\\/]+?(?=\.js)/g))
        fileName = _.replace(fileName, /^\d+\s*-?\s*/g, '')
        if(!tagCurrent) {
          tagCurrent = 'childInfo'
        }

        if(isForInput) {
          msg = f.trimStartLines(msg)
          msg = `### //● ${_.trim(f.simpleName(displayChild))}  - ${fileName}//\n${_.replace(msg, /\n/g, '\n')}`
          return msg
        } else {
          msg = _.trimEnd(msg)
          msg = `### //● ${_.trim(f.simpleName(displayChild))}  - ${fileName}//\n${_.replace(msg, /\n/g, '\n')}`
          msg += isOnlyOneShowInfo ? '' : '\n'
          hasTitle = true
        }

        msg = _.replace(msg, f.types, '<type>')
      } else {
        let fromFile = _.find(f.getFilesFromException(e), (file, k) => {
          return f.isValidFileRowCol(file)
        })
        f.lastRunnedJs = fromFile
      }
  }

  let hasIcon = /^[\ue000-\uf000]/g.test(msg)
  let msg2 = toStrFromObj(msg)
  if(msg instanceof Array) {
    let strs = []
    for(let e of msg) {
      strs.push(toStrFromObj(e))
    }
    msg2 = strs.join('\n')
  }

  let lines = _.split(msg2, /\r?\n/g)
  let spaceStartMin = '                  '
  _.forEach(lines, (line, i) => {
    if(_.isEmpty(_.trim(line))) return
    if((hasTitle || hasIcon) && i == 0) return


    let space = _.first(line.match(/^\s*/g))
    if(_.size(space) < _.size(spaceStartMin)) {
      spaceStartMin = space
    }
  })

  if(_.size(spaceStartMin) > 0) {
    let replacement = hasTitle ? '\n  ' : '\n'
    if(_.includes(msg2, '\n') && !(hasTitle || hasIcon)) {
      msg2 = _.replace(msg2, new RegExp(`(^|\\n)${_.escapeRegExp(spaceStartMin)}`, 'g'), replacement)
    } else if(_.includes(msg2, '\n')) {
      msg2 = _.replace(msg2, new RegExp(`\\n${_.escapeRegExp(spaceStartMin)}`, 'g'), replacement)
    } else {
      msg2 = _.trim(msg2)
    }
  }
  return msg2
}


let tagCurrent
let isShowInfo
let infoShowTime

function sendInfo({scriptLog, identity} = {}) {
  if(_.size(infoList) === 0) {
    return
  }

  let content = _.join(infoList, '\n=\n').replace(/\s+$/, '')
  content = _.replace(content, /\n{4,}/g, '\n\n\n')
  sendToFast({
    type: 'info',
    ...(scriptLog ? {scriptLog: true} : {}),
    ...(identity?.scriptId ? {scriptId: identity.scriptId, sourceId: scriptIdentityDisplayId(identity)} : {}),
    tag: tagCurrent,
    isLaterDisplay: !isShowInfo,
    content,
  })

  infoList = []
  tagCurrent = null
  isShowInfo = false
}

const replaces = {
  '✔': '\ue686',
  '✖': '\ue63a',
}
const replaceRegExp = /[✔✖]/g

/**
 * Create a source-file marker
 * @param {string} [fromFile=f.getCallPosition(1)] - Source-file path or identifier
 * @returns {string} Formatted source-file marker
 */
export function createFromMarker(fromFile) {
  fromFile = fromFile || f.getCallPosition(1)
  return `\n__from__${fromFile}__\n`
}

/**
 * Format an informational message and optionally send it to Fast
 * __temp keeps literal text and Copy in memory for this viewing session; the next wake clears it if 10 seconds old.
 * @param {*} msg - Message content
 * @param {boolean} [isShow=false] - Whether to display immediately
 * @param {string} [tag] - Message tag. Existing calls may pass a message options object.
 * @param {boolean} [isFromSelf=false] - Whether the message comes from the current process
 * @returns {void|Promise<boolean>} Temporary messages return their delivery result.
 */
export function info(msg, isShow, tag, isFromSelf) {
  if(tag && typeof tag === 'object') {
    ({tag, isFromSelf} = tag)
  }
  if(tag === '__temp') return sendTemporaryInfo(msg)
  if(msg === 'showFindChildName') {
    if(!f.fast.hasPerfectMatch) {
      isShowInfo = true
      infoShowTime = new Date()
      setShowInfoTime(infoShowTime)
    } else {
      isShowInfo = false
      infoShowTime = new Date(0)
      setShowInfoTime(infoShowTime)
    }
    sendInfo()
    return
  }
  let isForFindChildName = new Date() - f.timeFindChildName < 1000
  if(isForFindChildName) {
    msg = f.trimStartLines(msg)
  }

  if(msg === '') {
    return
  }

  if(tag) {
    if(tagCurrent) {
      if(tagCurrent !== tag) {
        sendInfo()
      } else {
        infoList.pop()
      }
    }

    tagCurrent = tag
  }

  // format md code
  msg = _.replace(msg, /(?<=(\r?\n|^)(?<indent> *)(?<ref>('|```))[a-zA-Z$_][a-zA-Z$0-9_]* *\r?\n)(?<body>[\s\S]+?)(?=(\r?\n *\k<ref> *(\r?\n|$)|$))/g, (v, ...args) => {
    if(v.includes('__indent__')) return v
    let {indent} = _.last(args)
    let nIndent = _.size(indent)
    if(nIndent) {
      let lines = _.split(v, /\r?\n/g)
      if(_.some(lines, (line, k) => !_.isEmpty(_.trim(line)) &&
        _.size(_.first(line.match(/^\s*/) || [])) < nIndent)) {
        lines = _.map(lines, (line, k) => {
          if(k === 0) return line
          return indent + line
        })
        v = _.join(lines, '\n')
      }
    }
    return v
  })
  let msg_ = handleInfo(msg, isFromSelf)
  msg_ = f.handleEmptyRemove(msg_)
  msg_ = _.replace(msg_, replaceRegExp, v => replaces[v])
  
  
  if(!/__from__/g.test(msg_)) {
    let fromFile = f.getFromFile()
    
    if(fromFile) {
      msg_ = _.trimEnd(msg_)
      if(!_.isEmpty(_.trim(msg_))) {
        msg_ += createFromMarker(fromFile)
      }
    }
  }
  
  infoList.push(msg_)
  if(isShow) {
    infoShowTime = new Date()
    setShowInfoTime(infoShowTime)
  } else if(isShow !== false && new Date() - infoShowTime < 500) {
    isShow = true
  }
  isShowInfo = isShowInfo || isShow

  let hasPerfectMatch = f.fast.hasPerfectMatch
  f.debounce('_ipozn', () => {
    if((!hasPerfectMatch && f.fast.hasPerfectMatch) || isForFindChildName) {
      isShowInfo = false
    }
    sendInfo()
  }, {delay: 150})
}

/**
 * Ask Fast to display a message in a popup
 * @param {*} msg - Popup content
 * @param {boolean} [isAutoClose=true] - Whether to close the popup automatically
 * @param {string} [tag] - Popup deduplication tag. Existing calls may pass a popup options object.
 * @param {boolean} [isError=false] - Whether to use error styling
 * @returns {void}
 */
export function show(msg, isAutoClose = true, tag, isError) {
  if(tag && typeof tag === 'object') {
    ({tag, isError} = tag)
  }
  if(_.isNil(isAutoClose)) isAutoClose = true
  if(isError !== true) isError = false
  if(msg === '') {
    return
  }
 
  let max = 20000
  if(_.isString(msg)) {
    if(_.size(msg) > max + 50 && !f.isShowAll(msg))
      msg = msg.substring(0, max - 10) +
        ` ...${_.size(msg) - max - 10}... ` +
        msg.substring(_.size(msg) - 10)
  } else if(_.isArray(msg)) {
    msg = _.map(msg, v => {
      if(_.isString(v) && _.size(v) > max + 50 && !f.isShowAll(v)) {
        return v.substring(0, max - 10) +
          ` ...${_.size(v) - max - 10}... ` +
          v.substring(_.size(v) - 10)
      }
      return v
    })
  }
  let type = typeof msg[1]
  if(typeof msg === 'string' && /^\s*\n.*/.test(msg)) {
    msg = f.formatInputText(msg)
    msg = _.replace(msg, /\r?/g, '')
  } else if(_.isArray(msg)) {
    if(_.size(msg) === 2 && _.includes(msg[0], '\n')) {
      msg = [msg[0] + (_.isObject(msg[1]) ?
        _.replace(f.yml.stringify(msg[1]), /\r?\n/g, '\n       ') :
        msg[1])]

    } else {

      msg = _.map(msg, (v, k) => {
        if(_.isString(v)) {
          if(_.includes(v, '\r') && !/[^\r]\n/g.test(v)) {
            return _.replace(v, /\r/g, '');
          }
        } else if(_.isArray(v)) {

          return _.map(v, (v, k) => {
            if(_.isString(v)) {
              if(_.includes(v, '\r') && !/[^\r]\n/g.test(v)) {
                return _.replace(v, /\r/g, '');
              }
            }
            return v
          });
        } else if(_.isObject(v)) {
          return f.yml.stringify(v)
        }
        return v
      })
    }
  }
  let msg2 = msg
  // Indent objects with two spaces
  if(_.isObject(msg)) {
    if(_.isArray(msg) && _.includes(msg[0], ':|')) {
      let startCount = _.size(_.first(_.split(msg[0], ':|'))) + 3
      msg[0] = _.replace(msg[0], /\n/, `<${type}>\n`)

      let msgYml
      if(_.isNil(msg[1])) {
        msgYml = ''
      } else {

        try {
          msgYml = f.yml.stringify(msg[1])
        } catch (e) {
          msgYml = JSON.stringify(msg[1])
        }
      }
      if(msgYml) {
        msg2 = msg[0] + msgYml.replace(/\n/g, '\n' + _.repeat(' ', startCount))
      }
    } else {
      let msgYml
      try {
        msgYml = f.yml.stringify(msg)
      } catch (e) {
        msgYml = JSON.stringify(msg)
      }
      if(msgYml) {
        msg2 = '  ' + msgYml.replace(/\n/g, '\n  ')
      }
    }
  }

  if(!f.handleEmptyRemove) return
  msg2 = f.handleEmptyRemove(msg2)
  msg2 = _.replace(msg2, replaceRegExp, v => replaces[v])
  msg2 = _.replace(msg2, /\r?\n\s+(?=$)/g, '') // ✖ Trailing blank lines
  if(_.isEmpty(_.trim(msg2))) return
  
  
  let fromFile = f.getFilesFromException(new Error())[1]
  if(fromFile) {
    msg2 += `\n__from__${fromFile}__\n`
  }
  sendToFast({
    type: 'showMsg',
    tag,
    isAutoClose: !!isAutoClose,
    content: msg2,
    isError,
  })
}


function reconnectSubscription(delay = 0) {
  clearTimeout(subscriptionTimer)
  const previous = subscription
  subscription = undefined
  previous?.cancel()
  subscriptionTimer = setTimeout(() => {
    if(handlers.size === 0) return
    if(!hasOpenService()) return reconnectSubscription(reconnectDelay)
    const current = client.Subscribe({client_id: clientId, topics: [...handlers.keys()]})
    subscription = current
    current.on('data', message => {
      if(subscription === current && hasOpenService()) dispatch(message)
    })
    current.on('error', error => {
      if(subscription !== current) return
      if(error.code !== grpc.status.CANCELLED && error.code !== grpc.status.UNAVAILABLE && !isOpenServiceReconnectError(error)) {
        process.stderr.write(`gRPC 消息订阅失败: ${error.message}\n`)
      }
      reconnectSubscription(reconnectDelay)
    })
    current.on('end', () => {
      if(subscription !== current) return
      reconnectSubscription(reconnectDelay)
    })
  }, delay)
}

onEndpointChange(name => {
  if(name !== 'CSHARP') return
  client.close()
  temporaryClient.close()
  client = new busGrpc.MessageBus(address(), grpc.credentials.createInsecure(), reconnectOptions)
  temporaryClient = new busGrpc.MessageBus(address(), grpc.credentials.createInsecure(), {...reconnectOptions, 'grpc.enable_retries': 0})
})

onOpenServiceChange(() => {
  temporarySession++
  for(const call of temporaryCalls) call.cancel()
  temporaryCalls.clear()
  reconnectSubscription()
})

/**
 * Register a local message-topic handler
 * @param {string} topic - Message topic
 * @param {function(string): void} handler - Message handler
 * @returns {Function} Unsubscribe function
 */
export function subscribe(topic, handler) {
  let topicHandlers = handlers.get(topic)
  if(!topicHandlers) {
    topicHandlers = new Map()
    handlers.set(topic, topicHandlers)
  }
  const owner = currentScriptTimerOwner()
  for(const callback of topicHandlers.values()) {
    if(callback.original === handler && callback.owner === owner) return callback.unsubscribe
  }
  const bound = bindScriptCallback(handler)
  let active = true
  let unregister = () => {}
  const unsubscribe = () => {
    if(!active) return
    active = false
    unregister()
    topicHandlers.delete(callback)
    if(topicHandlers.size === 0 && handlers.get(topic) === topicHandlers) {
      handlers.delete(topic)
      reconnectSubscription()
    }
  }
  const callback = message => { if(active) return bound(message) }
  callback.original = handler
  callback.owner = owner
  callback.unsubscribe = unsubscribe
  topicHandlers.set(callback, callback)
  unregister = registerScriptCleanup(unsubscribe)
  if(active && topicHandlers.size === 1) reconnectSubscription()
  return unsubscribe
}

/**
 * Start or reconnect the message subscription stream
 * @returns {void}
 */
export function start() {
  reconnectSubscription()
}
