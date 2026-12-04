import redis from './redis.js'
import axios from 'axios'
import {To} from './channel.js'
import fetch from 'node-fetch'
import {pyCallbacks,  exe} from './f-state.js'
import {sendToFast} from './f-message.js'
import {bindScriptCallback, currentScriptIdentity, scriptIdentityDisplayId} from './script-identity.js'

let lastPyTid = 0

/**
 * Fetch response data with HTTP GET
 * @param {string} url - Request URL
 * @returns {Promise<*>} Response data
 */
export async function get(url) {
  let res = await axios.create({
    timeout: 8000
  }).get(url)
  return res.data
}

/**
 * Submit data with HTTP POST
 * @param {string} url - Request URL
 * @param {*} data - Request data
 * @returns {Promise<*>} Response data
 */
export async function post(url, data) {
  let res = await axios.create({
    timeout: 8000
  }).post(url, data)
  return res.data
}

/**
 * Retain the disabled hotkey synchronization entry point
 * @returns {void}
 */
export function sendHotkeyToFast() {
}

export const fastGrpc = {
  exe,
};

/**
 * Check for a heading containing the literal '清单' followed by a newline
 * @param {string} v - Text to check
 * @returns {boolean} Whether the text matches the list-heading format
 */
export function isShowAll(v) {
  return /^.*清单.*\r?\n/g.test(v);
}

/**
 * Translate text using the translation module
 * @param {string} text - Text to translate
 * @param {object} [options] Translation options, including a pronunciation audio directory
 * @returns {Promise<*>} Translation result
 */
export async function translate(text, options = {}) {
  const {translate} = await import('./translate.js')
  return await translate(text, undefined, options)
}

/**
 * Send a message through the current WebSocket
 * @param {string|object} msg - Message text or object
 * @param {string} [type] - Type of a text message
 * @param {boolean} [isEncode=false] - Whether to encode the message
 * @returns {void}
 */
export function send(msg, type, isEncode = false) {
  if(!msg) return
  if(f.ws.readyState !== f.ws.OPEN) {
    f.error(f.tLong({en: "Error: WebSocket is not open", "zh-CN": "错误: WebSocket 未连接", "zh-TW": "錯誤：WebSocket 未連線", es: "Error: WebSocket no está abierto", ja: "エラー: WebSocket が開いていません", de: "Fehler: WebSocket ist nicht geöffnet", fr: "Erreur : WebSocket n’est pas ouvert", ko: "오류: WebSocket이 연결되지 않았습니다"}), false)
    return
  }
  
  if(typeof msg === 'string') {
    
    if(!type) {
      f.error(f.tLong({en: "[Malformed message] missing type", "zh-CN": "[消息格式错误] type 为空", "zh-TW": "[訊息格式錯誤] 缺少 type", es: "[Mensaje mal formado] falta el tipo", ja: "[不正なメッセージ] type がありません", de: "[Fehlerhafte Nachricht] type fehlt", fr: "[Message malformé] type manquant", ko: "[잘못된 메시지] type이 없습니다"}), false)
      return
    }
    msg = {
      type,
      tid: new Date().getTime() + '',
      data: msg,
    }
    
  } else if(msg.type && msg.data) {
    if(type) {
      msg.type = type
    }
    if(!msg.tid) {
      msg.tid = new Date().getTime() + ''
    }
  }
  
  if(msg.type) {
    if(isEncode) {
      msg.isEncode = true
    }
    
    if(msg.isEncode) {
      f.ws.send(f.encoder.encode(JSON.stringify(msg)))
    } else {
      f.ws.send(JSON.stringify(msg))
    }
  }
}

/**
 * Publish a PyFast API call and register its response callback
 * @param {object} args - PyFast call arguments
 * @param {string} args.pyName - API filename without its extension
 * @param {string} [args.pyMethod='main'] - API method name
 * @param {Function} [callback] - Response callback
 * @returns {void}
 */
export function runPy(args, callback) {
  const tid = lastPyTid = Math.max(Date.now(), lastPyTid + 1)
  const identity = currentScriptIdentity()
  const callerIdentity = identity ? {
    scriptId: identity.scriptId,
    sourceId: scriptIdentityDisplayId(identity) ?? null,
    entryFile: identity.entryFile,
    language: identity.language,
    kind: identity.kind,
  } : undefined
  if(callback) pyCallbacks[tid] = bindScriptCallback(callback)
  f.publish(To.JsToPython, {
    ...args,
    tid,
    callerIdentity,
  })
}

/**
 * Collect notification content and send it after a short delay
 * @param {*} msg - Notification content
 * @param {string} [tag] - Notification tag
 * @returns {void}
 */
export function infoToFast(msg, tag) {
  import('./result-info.js').then(({default: info}) => {
    info.setMessage(`\r${msg}\r`)
    info.isLaterDisplay = true
    info.tag = tag
    setTimeout(() => {
      sendToFast(info)
    }, 200)
  })
}


export {
  redis,
  axios,
  fetch,
}
