// Local general-purpose WebSocket service
// IDEA, VS Code, and Visual Studio plugin-specific logic resides in the bridge modules in this directory

import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __pathDirname } from 'node:path';
import WebSocket from 'ws'
import http from 'node:http'
import {listenFixed, setServiceEndpoint} from './service-endpoints.js'
import {publishServiceEndpoints} from './node-resume.js'
import f from './f.js'
import * as ideaSocket from './socket-idea.js'
import * as vscodeSocket from './socket-vscode.js'
import * as visualStudioSocket from './socket-visual-studio.js'
import * as editorBridge from './editor-bridge.js'
import {fastEndpoints} from './test-endpoints.js'
import {createBridgeSession} from './browser-bridge-auth.js'
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __pathDirname(__filename);


let socketBrowser
let browserTransport

/**
 * Start the browser socket service
 */
export async function start() {
  const transport = http.createServer((request, response) => { response.writeHead(426); response.end() })
  try {
    browserTransport = transport
    const port = await listenFixed(transport, fastEndpoints.EDITOR, '127.0.0.1')
    socketBrowser = new WebSocket.Server({
      server: transport, maxPayload: 3 * 1024 * 1024,
      /** Separate authenticated extension sessions from native editor clients before upgrade. */
      verifyClient({req}) {
        const host = req.headers.host
        if(![`127.0.0.1:${port}`, `localhost:${port}`].includes(host)) return false
        if((socketBrowser?.clients.size || 0) >= 128) return false
        if(req.url === '/ws1') return /^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin || '')
        return !req.headers.origin
      },
    })
    f.socketServer = socketBrowser
    socketBrowser.on('open', onOpen)
    socketBrowser.on('close', onClose)
    socketBrowser.on('error', onError)
    socketBrowser.on('connection', onConnection)
    transport.on('close', () => setServiceEndpoint('EDITOR', 0))
    transport.on('error', onError)
    setServiceEndpoint('EDITOR', port)
    await publishServiceEndpoints()
  } catch(e) {
    transport.close()
    setServiceEndpoint('EDITOR', 0)
    throw e
  }

}

await start()

function onOpen() {
  console.log('connected')
}

function onClose() {
  setServiceEndpoint('EDITOR', 0)
  browserTransport?.close()
  socketBrowser = null
  f.socketServer = null
  f.log('socketBrowser disconnected', false)
}

function onError(err) {
  f.error(err)
  try {
    setServiceEndpoint('EDITOR', 0)
    socketBrowser.close()
    browserTransport?.close()
  } catch (e) {
  }
}

let lastTimeFocusFast = 0

/** Deliver browser messages only after authentication, preserving existing page reply shapes. */
function receiveBrowserMessage(msg, ws, background) {
  if(!msg || typeof msg !== 'object' || Array.isArray(msg)) return
  msg.__from = background ? 'fastChromeBackground' : 'fastExtension'
  if(typeof msg.tid === 'string' && msg.tid.length <= 128 && !['__proto__', 'constructor', 'prototype'].includes(msg.tid)) {
    f.__msgsFromChrome = f.__msgsFromChrome || {}
    msg.__time = new Date()
    Object.defineProperty(msg, '__socket', {value: ws})
    f.__msgsFromChrome[msg.tid] = msg
    f.debounce('_0ezb2', () => {
      for(const [key, value] of Object.entries(f.__msgsFromChrome)) {
        if(value.__time && Date.now() - value.__time > 3000) delete f.__msgsFromChrome[key]
      }
    }, {delay: 3000})
  }
  if(background) {
    const first = !ws.browserBackground
    ws.browserBackground = true
    f.chrome.wsChromeBackground = ws
    if(first) f.notifyBrowserUrlChange(true)
  } else {
    if(Number.isSafeInteger(msg.timeFocus) && msg.timeFocus > 0 && msg.timeFocus >= lastTimeFocusFast && msg.timeFocus <= Date.now() + 1000) {
      lastTimeFocusFast = msg.timeFocus
      f.chrome.focusWsFast = ws
      f.chrome.focusWs = ws // Preserve legacy browser helpers through the authenticated page channel.
    }
    switch(msg.type) {
      case 'log': f.log(msg.msg, msg.isShow); break
      case 'error': f.error(msg.msg, msg.isShow); break
      case 'clickOk': f.__clickOk = true; break
      case 'hasOk': f.__hasOk = true; f.__hasResult = msg.result; break
      case 'focusOk': f.__focusOk = true; break
      case 'valueOk': f.__valueOk = true; break
      case 'getValueOk': f.__getValueResult = msg.result; f.__getValueOk = true; break
      default: break
    }
  }
  if(typeof msg.type === 'string' && Object.hasOwn(f.socketBrowserHandlers, msg.type)) {
    Promise.resolve(f.socketBrowserHandlers[msg.type]?.onMessage?.(msg, ws)).catch(() => {})
  }
}

/** Forget sockets before reconnecting pages can receive stale commands or replies. */
function forgetBrowserPage(ws) {
  if(!ws) return
  if(f.chrome.focusWsFast === ws) f.chrome.focusWsFast = null
  if(f.chrome.focusWs === ws) f.chrome.focusWs = null
  for(const [tid, message] of Object.entries(f.__msgsFromChrome || {})) {
    if(message.__socket === ws) delete f.__msgsFromChrome[tid]
  }
}

/** Authenticate every local bridge before releasing data to its admitted client family. */
function onConnection(ws, req) {
  const browser = req.url === '/ws1'
  const session = createBridgeSession(ws, req)
  Object.defineProperty(ws, 'bridgeAuthenticated', {get: () => session.authenticated})
  const pages = new Map()
  ws.on('message', async data => {
    try {
      const msg = await session.accept(data)
      if(!msg) return
      if(!browser) return handleMessage(msg, ws)
      if(msg.type === 'browserPage' || msg.type === 'browserPageClosed') {
        if(typeof msg.channel !== 'string' || !/^[0-9a-f-]{36}$/.test(msg.channel)) return
        if(msg.type === 'browserPageClosed') {
          forgetBrowserPage(pages.get(msg.channel))
          pages.delete(msg.channel)
          return
        }
        if(!pages.has(msg.channel)) {
          if(pages.size >= 1000) return
          const page = {
            get readyState() { return pages.has(msg.channel) ? ws.readyState : 3 },
            /** Keep existing runtime send calls scoped to one authenticated live document. */
            send(raw) {
              if(!pages.has(msg.channel) || !session.authenticated) return
              const message = typeof raw === 'string' ? JSON.parse(raw) : raw
              ws.send(JSON.stringify({type: 'browserPage', channel: msg.channel, data: message}))
            },
          }
          pages.set(msg.channel, page)
        }
        receiveBrowserMessage(msg.data, pages.get(msg.channel), false)
      } else {
        receiveBrowserMessage(msg, ws, true)
      }
    } catch {
      // Untrusted input never enters application diagnostics or a browser handler.
    }
  })
  ws.on('close', () => {
    session?.dispose()
    for(const page of pages.values()) forgetBrowserPage(page)
    pages.clear()
    if(ws.browserBackground) {
      ws.browserBackground = false
      if(f.chrome.wsChromeBackground === ws) {
        f.chrome.wsChromeBackground = [...(f.socketServer?.clients || [])]
          .find(socket => socket !== ws && socket.browserBackground && socket.readyState === 1) || null
      }
      f.notifyBrowserUrlChange(true)
    }
    ideaSocket.handleClose(ws)
    vscodeSocket.handleClose(ws)
    visualStudioSocket.handleClose(ws)
  })
}



export * from "./editor-bridge.js";
export * from "./socket-idea.js";
export * from "./socket-vscode.js";
export * from "./socket-visual-studio.js";
/**
 * Dispatch an authenticated native message only to its admitted editor family.
 * @param {Object} msg - Received bridge message
 * @param {Object} ws - WebSocket connection
 * @returns {*} Whether the message was handled
 */
export function handleMessage(msg, ws) {
  const adapters = {idea: ideaSocket, vscode: vscodeSocket, visualstudio: visualStudioSocket}
  const clients = {idea: ['fast-idea-bridge', 'idea-focus-plugin'], vscode: ['fast-vscode-bridge'], visualstudio: ['fast-visual-studio-bridge']}
  const adapter = adapters[ws.bridgeClient]
  if(!adapter || !msg || msg.__from || !msg.source || typeof msg.source.instanceId !== 'string' ||
    !msg.source.instanceId || msg.source.instanceId.length > 128 ||
    msg.source.processId !== undefined && msg.source.processId !== ws.bridgePeerPid) {
    ws.close(1008, 'Local bridge identity mismatch')
    return false
  }
  if(!ws.bridgeInstanceId) {
    // Periodic editor events may race the UI-thread hello; the hello schedules a complete fresh state.
    if(msg.type !== 'bridge.hello') return false
    if(!clients[ws.bridgeClient].includes(msg.payload?.client) ||
      msg.payload.processId !== ws.bridgePeerPid || msg.payload.instanceId !== msg.source.instanceId) {
      ws.close(1008, 'Local bridge identity mismatch')
      return false
    }
    ws.bridgeInstanceId = msg.source.instanceId
  } else if(msg.source.instanceId !== ws.bridgeInstanceId || msg.type === 'bridge.hello') {
    ws.close(1008, 'Local bridge identity mismatch')
    return false
  }
  return adapter.handleMessage(msg, ws)
}
/**
 * Handle a bridge connection closing
 * @param {Object} ws - WebSocket connection
 */
export function handleClose(ws) {
    ideaSocket.handleClose(ws)
    vscodeSocket.handleClose(ws)
    visualStudioSocket.handleClose(ws)
  }
