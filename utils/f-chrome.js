import _ from 'lodash'
export {registerBrowserExtension, refreshBrowserNativeHost} from './browser-native-host.js'

let browserUrlSignalInFlight = false
let queuedBrowserUrlSignal = null

/** Match a tab title to the native browser caption's 255-character limit. */
function matchesBrowserTitle(nativeTitle, tabTitle, process) {
  if(typeof tabTitle !== 'string' || !tabTitle) return false
  const suffixes = process === 'chrome' ? ['Google Chrome', 'Google Chrome Canary', 'Chromium', 'Chrome'] : ['Microsoft Edge']
  return [tabTitle, ...suffixes.map(suffix => tabTitle + ' - ' + suffix)]
    .some(title => title.slice(0, 255) === nativeTitle)
}

/** Reject malformed or old observations before forwarding a URL to the Host. */
function validBrowserObservation(response, context, startedAt) {
  const data = response?.data
  if(response?.__from !== 'fastChromeBackground' || response.ok !== true ||
    !data || data.focused !== true || !matchesBrowserTitle(context.title, data.title, context.process) ||
    !Number.isInteger(data.tabId) || data.tabId < 0 || !Number.isInteger(data.windowId) || data.windowId < 0 ||
    !Number.isInteger(data.revision) || data.revision < 0 ||
    !Number.isSafeInteger(data.observedAt) || data.observedAt < Math.max(context.requestedAt, startedAt - 25) ||
    data.observedAt > Date.now() + 25 || typeof data.url !== 'string' || !data.url ||
    data.url.length > 32768 || /[\u0000-\u001f\u007f]/.test(data.url)) return false
  try {
    new URL(data.url)
    return true
  } catch {
    return false
  }
}

/** Query every currently connected background and accept one unambiguous focused tab. */
async function queryBackgroundCurrentUrl(context, generation) {
  const sockets = [...(f.socketServer?.clients || [])].filter(socket => socket.browserBackground && socket.readyState === 1)
  if(!sockets.length) return null
  const startedAt = Date.now()
  const pending = []
  try {
    for(const socket of sockets) {
      const tid = _.uniqueId('current-url-')
      pending.push({socket, tid})
      socket.send(JSON.stringify({type: 'getCurrentUrl', tid}))
    }
    const deadline = startedAt + 450
    while(Date.now() < deadline) {
      if(generation !== f.fast?._currentUrlCache?.generation ||
        pending.some(({socket}) => !socket.browserBackground || socket.readyState !== 1)) return null
      const replies = pending.map(({socket, tid}) => {
        const reply = f.__msgsFromChrome?.[tid]
        return reply?.__socket === socket ? reply : null
      })
      if(replies.every(Boolean)) {
        if(replies.some(reply => reply.__from !== 'fastChromeBackground' || reply.ok !== true ||
          typeof reply.data?.focused !== 'boolean')) return null
        const focused = replies.filter(reply => reply.data.focused)
        return focused.length === 1 && validBrowserObservation(focused[0], context, startedAt) ? focused[0].data : null
      }
      await f.sleep(Math.min(10, deadline - Date.now()))
    }
    return null
  } catch {
    return null
  } finally {
    for(const {tid} of pending) delete f.__msgsFromChrome?.[tid]
  }
}

/** Answer the Host's nonce-bound browser URL request with one fresh observation or an empty URL. */
export async function refreshBrowserUrl(context = {}) {
  const request = {
    requestId: context?.requestId, hwnd: context?.hwnd, title: context?.title,
    process: context?.process, requestedAt: context?.requestedAt,
  }
  const startedAt = Date.now()
  const generation = f.fast?._currentUrlCache?.generation
  const runtimeWindow = f.fast?.currentWindow
  const runtimeIdentity = [String(runtimeWindow?.hwnd ?? ''), runtimeWindow?.title, runtimeWindow?.process]
  let url = ''
  let observedAt = startedAt
  try {
    if(typeof request.requestId === 'string' && request.requestId &&
      typeof request.hwnd === 'string' && request.hwnd && typeof request.title === 'string' &&
      ['chrome', 'msedge'].includes(request.process) && Number.isSafeInteger(request.requestedAt) &&
      startedAt >= request.requestedAt && startedAt - request.requestedAt <= 900) {
      const observation = await queryBackgroundCurrentUrl(request, generation)
      const currentWindow = f.fast?.currentWindow
      const changedRuntimeFocus = runtimeIdentity.some((value, index) =>
        value !== [String(currentWindow?.hwnd ?? ''), currentWindow?.title, currentWindow?.process][index])
      if(observation && generation === f.fast?._currentUrlCache?.generation &&
        Date.now() - request.requestedAt <= 900 &&
        (!changedRuntimeFocus || String(currentWindow?.hwnd ?? '') === request.hwnd &&
          currentWindow?.title === request.title && currentWindow?.process === request.process)) {
        url = observation.url
        observedAt = observation.observedAt
      }
    }
  } finally {
    let timer
    try {
      const response = await Promise.race([
        Promise.resolve().then(() => f.setCurrentUrl({data: JSON.stringify({...request, url, observedAt})})).catch(() => null),
        new Promise(resolve => { timer = setTimeout(() => resolve(null), 200) }),
      ])
      if(response?.ok === true && generation === f.fast?._currentUrlCache?.generation) {
        if(url) f.confirmCurrentUrlCache(request, url, observedAt, generation)
        else f.invalidateCurrentUrlCache()
      }
    } finally {
      clearTimeout(timer)
    }
  }
}

/** Coalesce browser change and heartbeat signals before asking the Host for a fresh nonce. */
export function notifyBrowserUrlChange(invalidate = false) {
  if(invalidate) f.invalidateCurrentUrlCache()
  queuedBrowserUrlSignal = queuedBrowserUrlSignal === true || invalidate
  if(browserUrlSignalInFlight) return
  browserUrlSignalInFlight = true
  void (async () => {
    try {
      while(queuedBrowserUrlSignal !== null) {
        const nextInvalidate = queuedBrowserUrlSignal
        queuedBrowserUrlSignal = null
        let timer
        try {
          await Promise.race([
            f.emit('refreshBrowserUrl', {invalidate: nextInvalidate}),
            new Promise(resolve => { timer = setTimeout(resolve, 700) }),
          ])
        } catch {
          // The next background signal or focus event can retry.
        } finally {
          clearTimeout(timer)
        }
      }
    } finally {
      browserUrlSignalInFlight = false
    }
  })()
}

/** Read the authenticated background or active-page connection used by the Chrome helpers. */
function chromeExtensionConnected() {
  return f.chrome?.wsChromeBackground?.readyState === 1 || f.chrome?.focusWsFast?.readyState === 1
}

/** Report missing Fast Bridge setup only when the operation saw no connected extension. */
function reportChromeDisconnection(wasConnected = false) {
  if(wasConnected || chromeExtensionConnected()) return false
  const locale = f.normalizeLocale(f.locale)
  const docsLocale = ['zh-CN', 'zh-TW', 'es', 'ja', 'de', 'fr', 'ko'].includes(locale) ? locale.toLowerCase() : 'en'
  const title = f.tLong({
    en: 'Browser extension not connected',
    'zh-CN': '浏览器扩展未连接',
    'zh-TW': '瀏覽器擴充功能未連線',
    es: 'La extensión del navegador no está conectada',
    ja: 'ブラウザー拡張機能が接続されていません',
    de: 'Die Browser-Erweiterung ist nicht verbunden',
    fr: 'L’extension de navigateur n’est pas connectée',
    ko: '브라우저 확장 프로그램이 연결되지 않았습니다',
  })
  const help = f.tLong({
    en: 'Installation and connection guide',
    'zh-CN': '安装与连接说明',
    'zh-TW': '安裝與連線說明',
    es: 'Guía de instalación y conexión',
    ja: 'インストールと接続の手順',
    de: 'Anleitung zur Installation und Verbindung',
    fr: 'Guide d’installation et de connexion',
    ko: '설치 및 연결 안내',
  })
  f.error(`${title}\n[${help}](https://fastgoto.com/${docsLocale}/docs/extensions/#fast-bridge)`)
  return true
}

/**
 * Send a message to the Chrome extension background and wait for a response
 * @param {object} [msg={}] - Message to send
 * @param {number} [timeout=6000] - Response timeout in milliseconds
 * @param {{showDisconnected?: boolean}} [options] - Suppress the setup hint for background requests
 * @returns {Promise<*>} Extension response, or undefined on timeout
 */
export async function sendToChromeBackground(msg = {}, timeout = 6000, {showDisconnected = true} = {}) {
  let tid = _.uniqueId()
  const message = JSON.stringify({
    ...msg,
    tid,
  })
  let lastSentSocket
  let wasConnected = false
  
  let t_ = new Date()
  while (!f.__msgsFromChrome?.[tid]) {
    if(new Date() - t_ > timeout) {
      if(showDisconnected) reportChromeDisconnection(wasConnected)
      return
    }
    wasConnected ||= chromeExtensionConnected()

    const socket = f.chrome?.wsChromeBackground
    if(socket?.readyState === 1 && socket !== lastSentSocket) {
      try {
        socket.send(message)
        lastSentSocket = socket
      } catch(e) {
        // The socket may have just disconnected; resend with the same tid after reconnecting
      }
    }
    await f.sleep(20)
  }
  
  return _.get(f.__msgsFromChrome, tid)
}

/**
 * Send a message to the Fast extension on the current page and wait for a response
 * @param {object} [msg={}] - Message to send
 * @param {number} [timeout=6000] - Response timeout in milliseconds
 * @param {{showDisconnected?: boolean}} [options] - Suppress the setup hint when a caller owns the timeout
 * @returns {Promise<*>} Page response, or undefined on timeout
 */
export async function sendToChrome(msg = {}, timeout = 6000, {showDisconnected = true} = {}) {
  let tid = _.uniqueId()
  let wasConnected = chromeExtensionConnected()
  f.chrome?.focusWsFast?.send(JSON.stringify({
    ...msg,
    tid,
  }))
  
  
  let t_ = new Date()
  while (!_.has(f.__msgsFromChrome, tid)) {
    if(new Date() - t_ > timeout) {
      if(showDisconnected) reportChromeDisconnection(wasConnected)
      return
    }
    wasConnected ||= chromeExtensionConnected()
    await f.sleep(20)
  }
  
  return _.get(f.__msgsFromChrome, tid)
}


export const chrome = {
  // Button names on the current page
  buttons: [],
  focusWs: null, // Active page WebSocket
  focusWsFast: null, // Page Fast extension
  focusWsFastBackground: null, // Page Fast background extension
};


/** Focus the domain's Chrome tab, opening its HTTP(S) URL when no matching tab exists. */
export async function gotoChrome(domain) {
  const isRunning = await f.isRunningProcess('chrome')
  if(!isRunning) {
    let launchSucceeded = false
    let wasConnected = false
    f.cmd('start chrome', err => {
      launchSucceeded = !err
      if(err) f.error(err, true)
    })
    const t_ = new Date()
    while(f.chrome?.wsChromeBackground?.readyState !== 1) {
      if(new Date() - t_ > 6000) {
        if(launchSucceeded) reportChromeDisconnection(wasConnected)
        return {success: false}
      }
      wasConnected ||= chromeExtensionConnected()
      await f.sleep(100)
    }
  }
  const response = await f.sendToChromeBackground({
    type: 'goto',
    domain,
  })
  let result = response?.data
  if(result?.reason === 'tab_not_found') {
    let url
    try {
      const target = domain.trim()
      url = new URL(/^https?:\/\//i.test(target) ? target : 'https://' + target)
      if(!['http:', 'https:'].includes(url.protocol)) return {success: false, reason: 'invalid_domain'}
    } catch {
      return {success: false, reason: 'invalid_domain'}
    }
    // Encode the PowerShell command so URL characters cannot expand through CMD.
    const command = `Start-Process chrome -ArgumentList '${url.href.replace(/'/g, "''")}' -ErrorAction Stop`
    const error = await new Promise(resolve => f.cmd(
      'powershell.exe -NoProfile -NonInteractive -EncodedCommand ' + Buffer.from(command, 'utf16le').toString('base64'),
      err => resolve(err),
    ))
    if(error) return {success: false, reason: 'open_failed'}
    const started = Date.now()
    do {
      await f.sleep(100)
      result = (await f.sendToChromeBackground({type: 'goto', domain}, 6000, {showDisconnected: false}))?.data
    } while(result?.reason === 'tab_not_found' && Date.now() - started < 6000)
  }
  if(result?.success && !result.pageAnnounced) {
    // The extension-cached HWND may be stale; use the C# quick lookup for the Chrome window.
    const foreground = await f.setTopWindow({data: {process: 'chrome'}})
    if(!foreground?.ok) return {...result, success: false, reason: 'foreground_failed'}
  }
  return result||{}
}

/**
 * Click an element matching the selector on the Chrome page
 * @param {string} selector - Element selector, such as a:contains("下载")
 * @param {boolean} [isMouse=false] - Whether to click the element at its screen coordinates
 * @returns {Promise<boolean|undefined>} True after a successful extension click; undefined for mouse clicks or on timeout
 */
export async function clickChrome(selector, isMouse) {
  let timeout = 6000
  if(isMouse) {
    const {x, y} = await positionChrome(selector, {timeout}) ?? {}
    if(x) {
      // language=HTML
      await f.scriptSync(`
        click(${x}, ${y})
      `)
      await f.sleep(300)
    }
    return
  }
  
  
  let t_ = new Date()
  let wasConnected = false
  f.__clickOk = false
  while (!(f.__clickOk)) {
    if(new Date() - t_ > 6000) {
      if(reportChromeDisconnection(wasConnected)) return
      f.error(`${f.tLong({en: "Not found", "zh-CN": "未找到", "zh-TW": "找不到", es: "No encontrado", ja: "見つかりません", de: "Nicht gefunden", fr: "Introuvable", ko: "찾을 수 없음"})}: ${selector}\n${f.tLong({en: "Type", "zh-CN": "类型", "zh-TW": "類型", es: "Tipo", ja: "種類", de: "Typ", fr: "Type", ko: "유형"})}: Chrome click ${f.tLong({en: "error", "zh-CN": "异常", "zh-TW": "錯誤", es: "error", ja: "エラー", de: "Fehler", fr: "erreur", ko: "오류"})}\n${f.tLong({en: "File", "zh-CN": "文件", "zh-TW": "檔案", es: "Archivo", ja: "ファイル", de: "Datei", fr: "Fichier", ko: "파일"})}: ${f.getCallPosition()}`)
      return
    }
    wasConnected ||= chromeExtensionConnected()
    f.chrome?.focusWsFast?.send(JSON.stringify({
      type: 'click',
      selector,
    }))
    await f.sleep(100)
  }
  
  return true
}

/**
 * Check whether an element matching the selector exists on the Chrome page
 * @param {string} selector - Element selector
 * @returns {Promise<boolean|undefined>} Whether the element exists, or undefined on timeout
 */
export async function hasChrome(selector) {
  let t_ = new Date()
  let wasConnected = false
  f.__hasOk = false
  while (!(f.__hasOk)) {
    if(new Date() - t_ > 6000) {
      reportChromeDisconnection(wasConnected)
      return
    }
    wasConnected ||= chromeExtensionConnected()
    f.chrome?.focusWsFast?.send(JSON.stringify({
      type: 'has',
      selector,
    }))
    await f.sleep(100)
  }
  
  return f.__hasResult
}

/**
 * Get the value of an element matching the selector on the Chrome page
 * @param {string} selector - Element selector
 * @param {boolean} [isImmediately=false] - Whether to request the value immediately
 * @returns {Promise<*>} Element value
 */
export async function getValueChrome(selector, isImmediately) {
  let t_ = new Date()
  let wasConnected = false
  f.__getValueOk = false
  while (!(f.__getValueOk)) {
    if(new Date() - t_ > 6000) {
      if(reportChromeDisconnection(wasConnected)) return
      f.error(`${f.tLong({en: "Not found", "zh-CN": "未找到", "zh-TW": "找不到", es: "No encontrado", ja: "見つかりません", de: "Nicht gefunden", fr: "Introuvable", ko: "찾을 수 없음"})}: ${selector}\n${f.tLong({en: "Type", "zh-CN": "类型", "zh-TW": "類型", es: "Tipo", ja: "種類", de: "Typ", fr: "Type", ko: "유형"})}: Chrome getValue ${f.tLong({en: "error", "zh-CN": "异常", "zh-TW": "錯誤", es: "error", ja: "エラー", de: "Fehler", fr: "erreur", ko: "오류"})}\n${f.tLong({en: "File", "zh-CN": "文件", "zh-TW": "檔案", es: "Archivo", ja: "ファイル", de: "Datei", fr: "Fichier", ko: "파일"})}: ${f.getCallPosition()}`)
      return
    }
    wasConnected ||= chromeExtensionConnected()
    f.chrome?.focusWsFast?.send(JSON.stringify({
      type: 'getValue',
      selector,
      isImmediately,
    }))
    await f.sleep(100)
  }
  
  return f.__getValueResult
}

/**
 * Get Chrome page elements and convert their positions to screen coordinates
 * @param {string} selector - Element selector
 * @param {Object} [options={}] - Position lookup options
 * @param {number} [options.height] - Height adjustment for the browser content area
 * @param {number} [options.timeout=6000] - Timeout for waiting for the element, in milliseconds
 * @param {boolean} [options.more=false] - Whether to retain multiple elements or complete position information
 * @returns {Promise<object|object[]|undefined>} Element position, or undefined if not found
 */
export async function positionChrome(selector, {height, timeout = 6000, more} = {}) {
  let t_ = new Date()
  let wasConnected = false
  while (true) {
    if(new Date() - t_ > timeout) {
      if(reportChromeDisconnection(wasConnected)) return
      f.error(`${f.tLong({en: "Not found", "zh-CN": "未找到", "zh-TW": "找不到", es: "No encontrado", ja: "見つかりません", de: "Nicht gefunden", fr: "Introuvable", ko: "찾을 수 없음"})}: ${selector}\n${f.tLong({en: "Type", "zh-CN": "类型", "zh-TW": "類型", es: "Tipo", ja: "種類", de: "Typ", fr: "Type", ko: "유형"})}: Chrome ${f.getFunNameFromException()} ${f.tLong({en: "error", "zh-CN": "异常", "zh-TW": "錯誤", es: "error", ja: "エラー", de: "Fehler", fr: "erreur", ko: "오류"})}\n${f.tLong({en: "File", "zh-CN": "文件", "zh-TW": "檔案", es: "Archivo", ja: "ファイル", de: "Datei", fr: "Fichier", ko: "파일"})}: ${f.getCallPosition()}`)
      return
    }
    wasConnected ||= chromeExtensionConnected()
    let r = await f.sendToChrome({
      type: 'position',
      selector,
      height,
    }, 300, {showDisconnected: false})
    if(r) {
      if(_.isArray(r.value)) {
        r.value = _.map(r.value, (v, k) => {
          return {
            x: parseInt(v.x + v.width / 2),
            y: parseInt(v.y + v.height / 2)
          }
        })
        if(!more && r?.value?.[0]?.x) {
          return r.value[0]
        }
        return r.value
      }
      
      if(!more) {
        return {
          x: parseInt(r.x + r.width / 2),
          y: parseInt(r.y + r.height / 2)
        }
      }
      
      return r
    }
  }
}

/**
 * Focus an element matching the selector on the Chrome page
 * @param {string} selector - Element selector
 */
export async function focusChrome(selector) {
  let t_ = new Date()
  let wasConnected = false
  f.__focusOk = false
  while (!(f.__focusOk)) {
    if(new Date() - t_ > 6000) {
      if(reportChromeDisconnection(wasConnected)) return
      f.error(`${f.tLong({en: "Not found", "zh-CN": "未找到", "zh-TW": "找不到", es: "No encontrado", ja: "見つかりません", de: "Nicht gefunden", fr: "Introuvable", ko: "찾을 수 없음"})}: ${selector}\n${f.tLong({en: "Type", "zh-CN": "类型", "zh-TW": "類型", es: "Tipo", ja: "種類", de: "Typ", fr: "Type", ko: "유형"})}: Chrome focus ${f.tLong({en: "error", "zh-CN": "异常", "zh-TW": "錯誤", es: "error", ja: "エラー", de: "Fehler", fr: "erreur", ko: "오류"})}\n${f.tLong({en: "File", "zh-CN": "文件", "zh-TW": "檔案", es: "Archivo", ja: "ファイル", de: "Datei", fr: "Fichier", ko: "파일"})}: ${f.getCallPosition()}`, false)
      return
    }
    wasConnected ||= chromeExtensionConnected()
    f.chrome?.focusWsFast?.send(JSON.stringify({
      type: 'focus',
      selector,
    }))
    
    await f.sleep(100)
  }
  
  return true
}
