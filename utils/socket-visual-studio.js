// WebSocket logic specific to Fast Visual Studio Bridge
// socket-browser.js provides the general WebSocket service; this module handles only Visual Studio plugin messages

import WebSocket from 'ws'
import fs from 'node:fs'
import path from 'node:path'
import f from './f.js'
import {
  normalizeEditorBridgePath,
  createNavigatePayload,
} from './editor-bridge-path.js'
import {createBridgeLiveChecker} from './editor-bridge-live.js'
import {packageClient, packageFile, packageWindowKey} from './editor-package-target.js'
import {isEditorFocusedState} from './editor-bridge-focus.js'

const visualStudioBridgeExtensionId =
  'FastVisualStudioBridge.27861355-A640-4497-911A-EA99B558E93F'
const visualStudioBridgeStartupGraceMs = 30_000

const visualStudioBridgeSubscriptions = f.__visualStudioBridgeSubscriptions ||
  (f.__visualStudioBridgeSubscriptions = new Map())
const visualStudioBridgeClients = f.__visualStudioBridgeClients ||
  (f.__visualStudioBridgeClients = new Map())
const visualStudioBridgeWsByProjectName = f.__visualStudioBridgeWsByProjectName ||
  (f.__visualStudioBridgeWsByProjectName = new Map())
const visualStudioBridgeInputStates = f.__visualStudioBridgeInputStates ||
  (f.__visualStudioBridgeInputStates = new Map())
const visualStudioBridgeStates = f.__visualStudioBridgeStates ||
  (f.__visualStudioBridgeStates = new Map())
const visualStudioBridgePendingCommands = f.__visualStudioBridgePendingCommands ||
  (f.__visualStudioBridgePendingCommands = new Map())

/**
 * Subscribe to Visual Studio Bridge plugin messages
 * Omit type to subscribe to all bridge messages; options.instanceId or
 * options.projectId can restrict the subscription to a specific Visual Studio instance or project
 * @param {string} type - Event type
 * @param {Function|Object} handler - Event handler
 * @param {Object} [options={}] - Optional settings
 * @returns {Function} An unsubscribe function
 */
export function subscribeVisualStudioBridge(type, handler, options = {}) {
  if (typeof type === 'function') {
    options = handler || {}
    handler = type
    type = '*'
  }
  if (!type || typeof type !== 'string') {
    throw new TypeError('socketBrowser.subscribeVisualStudioBridge: type must be a non-empty string')
  }
  if (typeof handler !== 'function') {
    throw new TypeError('socketBrowser.subscribeVisualStudioBridge: handler must be a function')
  }

  const subscription = {handler, ...options}
  if (!visualStudioBridgeSubscriptions.has(type)) {
    visualStudioBridgeSubscriptions.set(type, new Set())
  }
  visualStudioBridgeSubscriptions.get(type).add(subscription)

  return () => unsubscribeVisualStudioBridge(type, subscription)
}

/**
 * Unsubscribe from editor bridge events
 * @param {string} type - Event type
 * @param {Function|Object} subscription - Subscription record or handler
 * @returns {void} No return value
 */
export function unsubscribeVisualStudioBridge(type, subscription) {
  const subscriptions = visualStudioBridgeSubscriptions.get(type)
  if (!subscriptions) return

  if (typeof subscription === 'function') {
    for (const item of subscriptions) {
      if (item.handler === subscription) subscriptions.delete(item)
    }
  } else if (subscription) {
    subscriptions.delete(subscription)
  } else {
    subscriptions.clear()
  }

  if (subscriptions.size === 0) {
    visualStudioBridgeSubscriptions.delete(type)
  }
}

function isVisualStudioBridgeMessage(msg, ws) {
  if (!msg || typeof msg !== 'object') return false

  if (msg.type === 'bridge.hello' &&
    msg.payload?.client === 'fast-visual-studio-bridge') {
    ws.__visualStudioBridge = true
    ws.__visualStudioBridgeIdentity = msg.payload
  }

  if (!ws.__visualStudioBridge) return false

  if (msg.source?.nativeWindows) {
    ws.__visualStudioBridgeIdentity = {
      ...(ws.__visualStudioBridgeIdentity || {}),
      nativeWindows: msg.source.nativeWindows,
    }
  }

  if (msg.source?.instanceId) {
    ws.__visualStudioBridgeSource = msg.source
    visualStudioBridgeClients.set(msg.source.instanceId, {
      ws,
      source: msg.source,
      identity: ws.__visualStudioBridgeIdentity,
    })
    cacheVisualStudioBridgeProjects(msg, ws)
  }
  return true
}

function cacheVisualStudioBridgeProjects(msg, ws) {
  const projects = [
    ...(msg.source?.projects || []),
    ...(msg.payload?.projects || []),
  ]
  if (!Array.isArray(projects)) return

  ws.__visualStudioBridgeProjectNames = ws.__visualStudioBridgeProjectNames || new Set()
  for (const project of projects) {
    if (!project?.name) continue
    ws.__visualStudioBridgeProjectNames.add(project.name)
    visualStudioBridgeWsByProjectName.set(project.name, ws)
  }
  if (msg.source?.projectName) {
    ws.__visualStudioBridgeProjectNames.add(msg.source.projectName)
    visualStudioBridgeWsByProjectName.set(msg.source.projectName, ws)
  }
}

function notifyVisualStudioBridgeSubscribers(msg, ws) {
  if (!isVisualStudioBridgeMessage(msg, ws)) return false

  resolveVisualStudioBridgeCommand(msg, ws)
  cacheVisualStudioBridgeState(msg, ws)
  cacheVisualStudioBridgeInputState(msg, ws)

  const client = ws.__visualStudioBridgeSource || {}
  const subscriptions = new Set([
    ...(visualStudioBridgeSubscriptions.get('*') || []),
    ...(visualStudioBridgeSubscriptions.get(msg.type) || []),
  ])

  for (const subscription of subscriptions) {
    if (subscription.instanceId && subscription.instanceId !== client.instanceId) continue
    if (subscription.projectId && subscription.projectId !== client.projectId) continue

    Promise.resolve()
      .then(() => subscription.handler(msg, ws, client))
      .catch(err => f.error(err))
  }
  return true
}

function cacheVisualStudioBridgeState(msg, ws) {
  if (!['focus.changed', 'editor.state', 'editor.statusChanged'].includes(msg.type)) return

  const instanceId = msg.source?.instanceId || ws.__visualStudioBridgeSource?.instanceId
  if (!instanceId) return

  const previous = visualStudioBridgeStates.get(instanceId)
  if (msg.type === 'editor.statusChanged' && previous?.message?.payload) {
    const payload = msg.payload || {}
    const prior = previous.message.payload
    msg = {
      ...msg,
      payload: {
        ...prior,
        ...payload,
        ...(Object.prototype.hasOwnProperty.call(payload, 'activeEditor')
          ? {activeEditor: payload.activeEditor
              ? {...prior.activeEditor, ...payload.activeEditor}
              : prior.activeEditor && {...prior.activeEditor, ownsFocus: false}}
          : {}),
      },
    }
  }

  visualStudioBridgeStates.set(instanceId, {
    ws,
    message: msg,
    timestamp: Number(msg.timestamp) || Date.now(),
  })
}

function cacheVisualStudioBridgeInputState(msg, ws) {
  if (!['focus.changed', 'editor.state', 'editor.statusChanged'].includes(msg.type)) return

  const processId = Number(ws.__visualStudioBridgeIdentity?.processId)
  if (!Number.isSafeInteger(processId) || processId <= 0) return

  const focus = msg.payload?.focus
  const activeEditor = msg.payload?.activeEditor
  const available = !!focus && focus.enabled !== false &&
    focus.visible !== false && focus.showing !== false
  let inputable = false
  if (msg.type === 'editor.statusChanged' && typeof msg.payload?.inputable === 'boolean') {
    inputable = msg.payload.inputable
  } else if (available && focus.type === 'textInput') {
    inputable = focus.input?.editable === true
  } else if (available && focus.type === 'editor') {
    inputable = activeEditor?.ownsFocus === true &&
      (activeEditor?.editable === true ||
        activeEditor?.editable === undefined && activeEditor?.file?.writable !== false)
  }

  const connectionId = ws.__visualStudioBridgeIdentity?.connectionId
  const previous = visualStudioBridgeInputStates.get(processId)
  const changed = !previous || previous.connectionId !== connectionId || previous.inputable !== inputable

  visualStudioBridgeInputStates.set(processId, {
    processId,
    inputable,
    instanceId: msg.source?.instanceId,
    connectionId,
    timestamp: Number(msg.timestamp) || Date.now(),
  })
  if (changed) publishVisualStudioBridgeInputState({
      processId,
      inputable,
      connected: true,
      connectionId,
      sequence: Number(msg.sequence) || 0,
    })
}

function publishVisualStudioBridgeInputState(state) {
  Promise.resolve(f.emit('setVisualStudioInputable', state)).catch(err => f.error(err))
}

/**
 * Get input-availability state records for each editor process
 * @returns {Array<Object>} Input-availability state records for each editor process
 */
export function getVisualStudioBridgeInputStates() {
  return [...visualStudioBridgeInputStates.values()]
}

function visualStudioBridgeHandleKeys(value) {
  if (value === undefined || value === null || value === '') return []

  const text = String(value).trim().toLowerCase()
  if (!text) return []

  const keys = new Set([text])
  try {
    let number
    if (/^0x[0-9a-f]+$/i.test(text)) number = BigInt(text)
    else if (/^\d+$/.test(text)) number = BigInt(text)
    if (number !== undefined) {
      keys.add(number.toString(10))
      keys.add(`0x${number.toString(16)}`)
    }
  } catch (e) {
  }
  return [...keys]
}

function getCurrentVisualStudioBridgeWindow(ws) {
  const currentHwndKeys = new Set(
    visualStudioBridgeHandleKeys(f.fast?.currentWindow?.hwnd)
  )
  if (currentHwndKeys.size === 0) return null

  const windows = ws?.__visualStudioBridgeIdentity?.nativeWindows?.windows
  if (!Array.isArray(windows)) return null

  return windows.find(window => visualStudioBridgeHandleKeys(window?.handle)
    .concat(visualStudioBridgeHandleKeys(window?.handleHex))
    .some(handle => currentHwndKeys.has(handle)))
}

function isCurrentVisualStudioBridgeWindow(ws) {
  return !!getCurrentVisualStudioBridgeWindow(ws)
}

function isCurrentVisualStudioBridgeIdeWindow() {
  try {
    if (typeof f.isVisualStudio === 'function') return f.isVisualStudio()
  } catch (e) {
  }
  return f.fast?.currentWindow?.process === 'devenv'
}

/**
 * Check whether the editor bridge plugin is installed
 * @returns {boolean} Whether the bridge plugin is installed
 */
export function isVisualStudioBridgeInstalled() {
  const localAppData = process.env.LOCALAPPDATA
  if (!localAppData) return false

  const visualStudioRoot = path.join(localAppData, 'Microsoft', 'VisualStudio')
  try {
    for (const instance of fs.readdirSync(visualStudioRoot, {withFileTypes: true})) {
      if (!instance.isDirectory()) continue
      const extensionsRoot = path.join(visualStudioRoot, instance.name, 'Extensions')
      if (!fs.existsSync(extensionsRoot)) continue

      for (const extension of fs.readdirSync(extensionsRoot, {withFileTypes: true})) {
        if (!extension.isDirectory()) continue
        const manifest = path.join(extensionsRoot, extension.name, 'extension.vsixmanifest')
        if (!fs.existsSync(manifest)) continue
        if (fs.readFileSync(manifest, 'utf8').includes(visualStudioBridgeExtensionId)) {
          return true
        }
      }
    }
  } catch (e) {
  }
  return false
}

function getCurrentVisualStudioBridgeClient() {
  if (!isCurrentVisualStudioBridgeIdeWindow()) return null

  const state = getCurrentVisualStudioBridgeState()
  const clients = [...visualStudioBridgeClients.values()]
    .filter(client => client.ws?.readyState === WebSocket.OPEN)
  if (state?.ws) {
    const stateClient = clients.find(client => client.ws === state.ws)
    if (stateClient) return stateClient
  }

  const hwndMatch = clients.find(client => isCurrentVisualStudioBridgeWindow(client.ws))
  if (hwndMatch) return hwndMatch
  return clients.length === 1 ? clients[0] : null
}

function warnCurrentVisualStudioBridgeUnavailable() {
  if (!isCurrentVisualStudioBridgeIdeWindow()) {
    clearCurrentVisualStudioBridgeWarningTimer()
    return
  }
  if (getCurrentVisualStudioBridgeClient()) {
    clearCurrentVisualStudioBridgeWarningTimer()
    return
  }

  const currentHwnd = String(f.fast?.currentWindow?.hwnd || '')
  const warningReady = f.__visualStudioBridgeWarningReady?.hwnd === currentHwnd
  if (warningReady) {
    f.__visualStudioBridgeWarningReady = null
  } else {
    const pending = f.__visualStudioBridgeWarningTimer
    if (pending?.hwnd === currentHwnd) return
    clearCurrentVisualStudioBridgeWarningTimer()

    const timer = setTimeout(() => {
      if (f.__visualStudioBridgeWarningTimer?.timer !== timer) return
      f.__visualStudioBridgeWarningTimer = null
      if (!isCurrentVisualStudioBridgeIdeWindow() ||
        String(f.fast?.currentWindow?.hwnd || '') !== currentHwnd ||
        getCurrentVisualStudioBridgeClient()) return
      f.__visualStudioBridgeWarningReady = {hwnd: currentHwnd}
      warnCurrentVisualStudioBridgeUnavailable()
    }, visualStudioBridgeStartupGraceMs)

    f.__visualStudioBridgeWarningTimer = {hwnd: currentHwnd, timer}
    return
  }

  const now = Date.now()
  const lastWarning = Number(f.__visualStudioBridgeLastWarningAt) || 0
  if (now - lastWarning < 3000) return
  f.__visualStudioBridgeLastWarningAt = now
  if (isVisualStudioBridgeInstalled()) return
  f.log(f.tLong({en: "Fast Visual Studio Bridge was not detected. Install and enable the plugin first.", "zh-CN": "未检测到 Fast Visual Studio Bridge 插件，请先安装并启用该插件。", "zh-TW": "未偵測到 Fast Visual Studio Bridge。請先安裝並啟用此外掛。", es: "No se detectó Fast Visual Studio Bridge. Instale y habilite primero el complemento.", ja: "Fast Visual Studio Bridge が見つかりません。先にプラグインをインストールして有効にしてください。", de: "Fast Visual Studio Bridge wurde nicht erkannt. Installieren und aktivieren Sie zuerst das Plugin.", fr: "Fast Visual Studio Bridge n’a pas été détecté. Installez et activez d’abord le plug-in.", ko: "Fast Visual Studio Bridge 플러그인을 찾을 수 없습니다. 먼저 플러그인을 설치하고 활성화하세요."}), true)
}

function clearCurrentVisualStudioBridgeWarningTimer() {
  const pending = f.__visualStudioBridgeWarningTimer
  if (!pending) return
  clearTimeout(pending.timer)
  f.__visualStudioBridgeWarningTimer = null
}

function getCurrentVisualStudioBridgeState() {
  const states = [...visualStudioBridgeStates.values()]
    .filter(state => state.ws?.readyState === WebSocket.OPEN)
    .sort((a, b) => b.timestamp - a.timestamp)
  if (states.length === 0 || !isCurrentVisualStudioBridgeIdeWindow()) return null

  // Prefer the native-window match. Fast may report a focused child HWND,
  // while the plugin advertises the visible top-level Visual Studio HWND.
  const hwndMatch = states.find(state => isCurrentVisualStudioBridgeWindow(state.ws))
  if (hwndMatch) return hwndMatch

  // If HWND representations differ, use the active window title to select
  // one solution/project or file without broadcasting to every VS instance.
  const title = String(f.fast?.currentWindow?.title || '').toLowerCase()
  if (title) {
    const titleMatches = states.filter(state => {
      const editor = state.message?.payload?.activeEditor
      const source = state.ws?.__visualStudioBridgeSource
      return [editor?.project?.name, editor?.file?.name, source?.projectName]
        .some(value => value && title.includes(String(value).toLowerCase()))
    })
    if (titleMatches.length === 1) return titleMatches[0]
  }

  // A single connected VS bridge is unambiguous even when its HWND is a
  // child handle that is not present in nativeWindows.windows.
  return states.length === 1 ? states[0] : null
}

function getCurrentVisualStudioBridgeEditor() {
  warnCurrentVisualStudioBridgeUnavailable()
  return getCurrentVisualStudioBridgeState()?.message?.payload?.activeEditor || null
}

function isCurrentVisualStudioBridgeEditorFocused() {
  return isEditorFocusedState(getCurrentVisualStudioBridgeState())
}

/**
 * Get the current bridge project name
 * @returns {string|null} The current project name, or null if unavailable
 */
export function getCurrentVisualStudioBridgeProjectName() {
  const state = getCurrentVisualStudioBridgeState()
  return getCurrentVisualStudioBridgeEditor()?.project?.name ||
    state?.message?.source?.projectName ||
    state?.ws?.__visualStudioBridgeSource?.projectName || null
}

/**
 * Get the current bridge project root directory
 * @returns {string|null} The project root directory, or null if unavailable
 */
export function getCurrentVisualStudioBridgeProjectBasePath() {
  const state = getCurrentVisualStudioBridgeState()
  return getCurrentVisualStudioBridgeWindow(state?.ws)?.project?.basePath ||
    state?.message?.payload?.activeEditor?.project?.basePath ||
    state?.message?.source?.projectBasePath ||
    state?.ws?.__visualStudioBridgeSource?.projectBasePath || null
}

/**
 * Get the current bridge file path
 * @returns {string|null} The current file path, or null if unavailable
 */
export function getCurrentVisualStudioBridgeFilePath() {
  return getCurrentVisualStudioBridgeEditor()?.file?.path || null
}

/**
 * Get the current bridge line number
 * @returns {Promise<number|null>} The current line number, or null if unavailable
 */
export function getCurrentVisualStudioBridgeLine() {
  const target = currentVisualStudioBridgeCommandTarget('getCurrentLine', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.getCurrentLine',
    payload: {},
  }, {...target.options, includeTarget: false}).then(result => Number.isInteger(result?.data) ? result.data : null)
}

/**
 * Get the current bridge line text
 * @returns {Promise<string|null>} Resolves to the current line's text, or null if unavailable
 */
export function getCurrentVisualStudioBridgeLineContent() {
  const target = currentVisualStudioBridgeCommandTarget('getCurrentLineContent', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.getCurrentLineContent',
    payload: {},
  }, {...target.options, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
}

function onVisualStudioBridgeClose(ws) {
  visualStudioBridgeLive.invalidate(ws)
  const instanceId = ws.__visualStudioBridgeSource?.instanceId
  if (instanceId && visualStudioBridgeClients.get(instanceId)?.ws === ws) {
    visualStudioBridgeClients.delete(instanceId)
  }
  if (instanceId && visualStudioBridgeStates.get(instanceId)?.ws === ws) {
    visualStudioBridgeStates.delete(instanceId)
  }
  const processId = Number(ws.__visualStudioBridgeIdentity?.processId)
  if (Number.isSafeInteger(processId) &&
    visualStudioBridgeInputStates.get(processId)?.connectionId ===
      ws.__visualStudioBridgeIdentity?.connectionId) {
    visualStudioBridgeInputStates.delete(processId)
    publishVisualStudioBridgeInputState({
      processId,
      connected: false,
      connectionId: ws.__visualStudioBridgeIdentity?.connectionId,
    })
  }
  for (const projectName of ws.__visualStudioBridgeProjectNames || []) {
    if (visualStudioBridgeWsByProjectName.get(projectName) === ws) {
      visualStudioBridgeWsByProjectName.delete(projectName)
    }
  }
}

function visualStudioBridgeProjectMatches(projectName, options = {}) {
  const matches = []
  for (const client of visualStudioBridgeClients.values()) {
    if (options.instanceId && client.source?.instanceId !== options.instanceId) continue

    const projects = [
      ...(client.source?.projects || []),
      ...(client.identity?.projects || []),
    ]
    const seen = new Set()
    for (const project of projects) {
      if (!project?.name) continue
      const projectKey = project.projectId || project.name.toLowerCase()
      if (seen.has(projectKey)) continue
      seen.add(projectKey)
      if (project.name.toLowerCase() !== projectName.toLowerCase()) continue
      if (options.projectId && project.projectId !== options.projectId) continue
      if (options.projectBasePath && String(project.basePath || '').toLowerCase() !== options.projectBasePath.toLowerCase()) continue
      matches.push({client, project})
    }
    if (client.source?.projectName?.toLowerCase() === projectName.toLowerCase()
      && !projects.some(project => project?.name?.toLowerCase() === projectName.toLowerCase())) {
      matches.push({
        client,
        project: {
          name: client.source.projectName,
          projectId: client.source.projectId,
          basePath: client.source.projectBasePath,
        },
      })
    }
  }
  return matches
}

/**
 * Find the bridge client and project matching the specified project name
 * @param {string} projectName - Project name
 * @param {Object} [options={}] - Optional settings
 * @returns {Object|null} The matching bridge client and project, or null if no match exists
 */
export function findVisualStudioBridgeByProjectName(projectName, options = {}) {
  if (!projectName || typeof projectName !== 'string') return null

  if (!options.instanceId) {
    const ws = visualStudioBridgeWsByProjectName.get(projectName) ||
      [...visualStudioBridgeWsByProjectName.entries()]
        .find(([name]) => name.toLowerCase() === projectName.toLowerCase())?.[1]
    if (ws) {
      for (const client of visualStudioBridgeClients.values()) {
        if (client.ws !== ws) continue
        const project = (client.source?.projects || []).find(item =>
          item?.name?.toLowerCase() === projectName.toLowerCase())
        if (project) return {client, project}
      }
    }
  }

  const matches = visualStudioBridgeProjectMatches(projectName, options)
  if (matches.length === 0) return null
  if (matches.length > 1) {
    throw new Error(`Multiple Visual Studio Bridge clients found for project: ${projectName}`)
  }
  return matches[0]
}

/**
 * Get the bridge connection for the specified project
 * @param {string} projectName - Project name
 * @param {Object} [options={}] - Optional settings
 * @returns {*} The matching WebSocket connection, or null if no match exists
 */
export function getVisualStudioBridgeWs(projectName, options = {}) {
  return findVisualStudioBridgeByProjectName(projectName, options)?.client.ws || null
}

/**
 * Send a message to a bridge client
 * @param {string} projectName - Project name
 * @param {Object} message - Bridge message
 * @param {Object} [options={}] - Optional settings
 */
export function sendToVisualStudioBridgeProject(projectName, message, options = {}) {
  const match = options.client
    ? {client: options.client, project: options.project || null}
    : findVisualStudioBridgeByProjectName(projectName, options)
  if (!match) {
    if (message?.type === 'command.isFullScreen' || message?.type === 'command.fullScreen') {
      f.show([`${f.tLong({en: "[Visual Studio full screen] target project not found; project=", "zh-CN": "[Visual Studio 全屏] 找不到目标项目；项目=", "zh-TW": "[Visual Studio 全螢幕] 找不到目標專案；專案=", es: "[Visual Studio pantalla completa] no se encontró el proyecto de destino; proyecto=", ja: "[Visual Studio 全画面] 対象プロジェクトが見つかりません; プロジェクト=", de: "[Visual Studio Vollbild] Zielprojekt nicht gefunden; Projekt=", fr: "[Visual Studio plein écran] projet cible introuvable ; projet=", ko: "[Visual Studio 전체 화면] 대상 프로젝트를 찾을 수 없습니다. 프로젝트="})}${projectName}${f.tLong({en: "; instance=", "zh-CN": "，实例=", "zh-TW": "，執行個體=", es: "; instancia=", ja: "、インスタンス=", de: "; Instanz=", fr: " ; instance=", ko: "; 인스턴스="})}${options.instanceId || 'unknown'}`], true)
    }
    throw new Error(`Visual Studio Bridge project not found: ${projectName}`)
  }

  return sendToVisualStudioBridgeClient(match.client, match.project, message, options)
}

/**
 * Send a message to a bridge client
 * @param {Object} client - Bridge client
 * @param {Object} project - Project information
 * @param {Object} message - Bridge message
 */
export function sendToVisualStudioBridgeClient(client, project, message, options = {}) {
  if (!client) {
    throw new Error('Visual Studio Bridge client target is not available')
  }

  const ws = client.ws
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    if (message?.type === 'command.isFullScreen' || message?.type === 'command.fullScreen') {
      f.show([`${f.tLong({en: "[Visual Studio full screen] target WebSocket is not open; project=", "zh-CN": "[Visual Studio 全屏] 目标 WebSocket 未打开；项目=", "zh-TW": "[Visual Studio 全螢幕] 目標 WebSocket 未開啟；專案=", es: "[Visual Studio pantalla completa] el WebSocket de destino no está abierto; proyecto=", ja: "[Visual Studio 全画面] 対象 WebSocket が開いていません; プロジェクト=", de: "[Visual Studio Vollbild] Ziel-WebSocket ist nicht geöffnet; Projekt=", fr: "[Visual Studio plein écran] le WebSocket cible n’est pas ouvert ; projet=", ko: "[Visual Studio 전체 화면] 대상 WebSocket이 연결되지 않았습니다. 프로젝트="})}${project?.name || 'unknown'}${f.tLong({en: "; state=", "zh-CN": "，状态=", "zh-TW": "，狀態=", es: "; estado=", ja: "、状態=", de: "; Status=", fr: " ; état=", ko: "; 상태="})}${ws?.readyState ?? 'missing'}`], true)
    }
    throw new Error(`Visual Studio Bridge WebSocket is not open: ${project?.name || 'current project'}`)
  }

  if (!message || typeof message !== 'object' || !message.type) {
    throw new TypeError('sendToVisualStudioBridgeProject: message.type is required')
  }

  const outgoing = {
    ...message,
    id: message.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    ...(options.includeTarget === false ? {} : {target: {
      ...(message.target || {}),
      instanceId: message.target?.instanceId || client.source.instanceId,
      ...(project ? {
        projectId: message.target?.projectId || project.projectId,
        projectBasePath: message.target?.projectBasePath || project.basePath,
      } : {}),
    }}),
  }
  ws.send(JSON.stringify(outgoing))
  return outgoing.id
}

/**
 * Send a bridge request and wait for its response
 * @param {Object} client - Bridge client
 * @param {Object} project - Project information
 * @param {Object} message - Bridge message
 * @param {Object} [options={}] - Optional settings
 * @returns {Promise<Object>} The bridge response
 */
export function sendToVisualStudioBridgeClientAndWait(client, project, message, options = {}) {
  const id = message?.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const timeoutMs = options.timeoutMs ?? 800
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      visualStudioBridgePendingCommands.delete(id)
      resolve({success: false, command: message?.type, error: {code: 'TIMEOUT', message: 'Bridge command timed out'}})
    }, timeoutMs)
    visualStudioBridgePendingCommands.set(id, {resolve, timer, responseSocket: options.responseSocket})
    try {
      sendToVisualStudioBridgeClient(client, project, {...message, id}, options)
    } catch (error) {
      clearTimeout(timer)
      visualStudioBridgePendingCommands.delete(id)
      resolve({success: false, command: message?.type, error: {code: 'NOT_CONNECTED', message: error.message}})
    }
  })
}

/**
 * Send a bridge request and wait for its response
 * @param {string} projectName - Project name
 * @param {Object} message - Bridge message
 * @param {Object} [options={}] - Optional settings
 * @returns {Promise<Object>} The bridge response
 */
export function sendToVisualStudioBridgeProjectAndWait(projectName, message, options = {}) {
  const id = message?.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const timeoutMs = options.timeoutMs ?? 800
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      visualStudioBridgePendingCommands.delete(id)
      resolve({success: false, command: message?.type, error: {code: 'TIMEOUT', message: 'Bridge command timed out'}})
    }, timeoutMs)
    visualStudioBridgePendingCommands.set(id, {resolve, timer, responseSocket: options.responseSocket})
    try {
      sendToVisualStudioBridgeProject(projectName, {...message, id}, options)
    } catch (error) {
      clearTimeout(timer)
      visualStudioBridgePendingCommands.delete(id)
      resolve({success: false, command: message?.type, error: {code: 'NOT_CONNECTED', message: error.message}})
    }
  })
}

function resolveVisualStudioBridgeCommand(msg, ws) {
  if (msg?.type !== 'command.result' || !msg.replyTo) return
  const pending = visualStudioBridgePendingCommands.get(msg.replyTo)
  if (!pending || pending.responseSocket && pending.responseSocket !== ws) return
  clearTimeout(pending.timer)
  visualStudioBridgePendingCommands.delete(msg.replyTo)
  pending.resolve(msg.payload || null)
}

function currentVisualStudioBridgeCommandTarget(capability = 'copyResourcePath', requireProject = true) {
  const state = getCurrentVisualStudioBridgeState()
  const stateClient = state?.ws
    ? [...visualStudioBridgeClients.values()].find(client => client.ws === state.ws)
    : null
  const client = stateClient || getCurrentVisualStudioBridgeClient()
  const source = stateClient?.source || client?.source
  const project = stateClient
    ? state?.message?.payload?.activeEditor?.project
    : null
  const identityProjects = client?.identity?.projects
  const fallbackProject = Array.isArray(identityProjects) && identityProjects.length === 1
    ? identityProjects[0]
    : null
  const projectName = project?.name || source?.projectName || fallbackProject?.name
  const capabilities = client?.identity?.capabilities
  if (!client || !source?.instanceId || requireProject && !projectName ||
    capability && (!Array.isArray(capabilities) || !capabilities.includes(capability))) return null
  return {
    projectName,
    client,
    project: {
      ...(project || {}),
      name: projectName,
      projectId: project?.projectId || source.projectId || fallbackProject?.projectId,
      basePath: project?.basePath || source.projectBasePath || fallbackProject?.basePath,
    },
    options: {
      instanceId: source.instanceId,
      projectId: project?.projectId || source.projectId || fallbackProject?.projectId,
      projectBasePath: project?.basePath || source.projectBasePath || fallbackProject?.basePath,
    },
  }
}

function getCurrentVisualStudioBridgeLiveTarget() {
  const target = currentVisualStudioBridgeCommandTarget(null, false)
  if (!target?.client?.ws) return null
  return {...target, key: target.client.ws}
}

const visualStudioBridgeLive = createBridgeLiveChecker({
  getTarget: getCurrentVisualStudioBridgeLiveTarget,
  check: (target, timeoutMs) => sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.ping',
    payload: {},
  }, {...target.options, includeTarget: false, timeoutMs}).then(result => result?.success === true),
})

/**
 * Check whether the editor bridge connection is live
 * @returns {Promise<boolean>} Whether the connection is live
 */
export function isVisualStudioBridgeLive() {
  return visualStudioBridgeLive.isLive()
}

/**
 * Copy the path of the resource selected in the editor
 * @returns {Promise<Object|null>} The bridge response, or null if unavailable
 */
export function copySelectedVisualStudioResourcePath() {
  const target = currentVisualStudioBridgeCommandTarget('copyResourcePath')
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.copyResourcePath',
    payload: {},
  }, target.options)
}

/**
 * Get the current bridge's selected text
 * @returns {Promise<string|null>} The selected text, or null if unavailable
 */
export function getCurrentVisualStudioBridgeSelectedText() {
  warnCurrentVisualStudioBridgeUnavailable()
  const target = currentVisualStudioBridgeCommandTarget('getSelectedText', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.getSelectedText',
    payload: {},
  }, {...target.options, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
}

export function deleteSelectionInVisualStudioBridge(expectedText) {
  if (typeof expectedText !== 'string') return Promise.resolve(null)
  const target = currentVisualStudioBridgeCommandTarget('deleteSelection', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.deleteSelection',
    payload: {expectedText},
  }, target.options)
}

export function inputInVisualStudioBridge(text) {
  if (typeof text !== 'string') return Promise.resolve(null)
  const target = currentVisualStudioBridgeCommandTarget('input', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.input',
    payload: {text},
  }, target.options)
}

/**
 * Get the current bridge's input availability
 * @returns {Promise<boolean|null>} Whether input is available, or null if unavailable
 */
export function getCurrentVisualStudioBridgeInputable() {
  const target = currentVisualStudioBridgeCommandTarget('getInputable', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.getInputable',
    payload: {},
  }, {...target.options, includeTarget: false}).then(result => result?.success === true ? result.data === true : null)
}

export function getCurrentVisualStudioBridgeEditorFocused() {
  const target = currentVisualStudioBridgeCommandTarget('isEditorFocused', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.isEditorFocused',
    payload: {},
  }, {...target.options, includeTarget: false}).then(result => result?.success === true ? result.data === true : null)
}

/**
 * Get the current bridge's editing context
 * @returns {Promise<*>} The current editing context
 */
export function getCurrentVisualStudioBridgeContext() {
  const target = currentVisualStudioBridgeCommandTarget('getContext', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.getContext',
    payload: {},
  }, {...target.options, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
}

/**
 * Get the current bridge's object information
 * @returns {Promise<Object|null>} The current object information, or null if unavailable
 */
export function getCurrentVisualStudioBridgeObjectInfo() {
  const target = currentVisualStudioBridgeCommandTarget('getObjectInfo', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.getObjectInfo',
    payload: {},
  }, {...target.options, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
}

/**
 * Open a file through the editor bridge
 * @param {string} projectName - Project name
 * @param {string} filePath - File path
 * @param {number} line - Line number
 * @param {number} column - Column number
 * @param {Object} [options={}] - Optional settings
 * @returns {string} The outgoing navigation message ID
 */
export function openFileInVisualStudioBridge(projectName, filePath, line, column, options = {}) {
  const payload = createNavigatePayload(filePath, line, column, {
    ...options,
    callerName: 'openFileInVisualStudioBridge',
  })
  return sendToVisualStudioBridgeProject(projectName, {
    type: 'command.navigate',
    payload,
  }, options)
}

function normalizeVisualStudioBridgePath(filePath) {
  return normalizeEditorBridgePath(filePath, 'openFileInVisualStudioBridge')
}

/**
 * Find text through the editor bridge
 * @param {string} projectName - Project name
 * @param {string} query - Text to find
 * @param {Object} [options={}] - Optional settings
 * @returns {Promise<Object>} The bridge response
 */
export function findInVisualStudioBridge(projectName, query, options = {}) {
  if (typeof query !== 'string' || !query) {
    throw new TypeError('findInVisualStudioBridge: query must be a non-empty string')
  }

  const payload = {
    query,
    caseSensitive: options.caseSensitive ?? false,
    regex: options.regex ?? false,
    select: options.select ?? false,
  }
  if (options.path) payload.path = normalizeVisualStudioBridgePath(options.path)
  if (Number.isInteger(options.startOffset)) payload.startOffset = options.startOffset

  return sendToVisualStudioBridgeProjectAndWait(projectName, {
    type: 'command.find',
    payload,
  }, options)
}

export function findInCurrentVisualStudioDocument(query, options = {}) {
  if (typeof query !== 'string' || !query) {
    throw new TypeError('findInCurrentVisualStudioDocument: query must be a non-empty string')
  }

  const openClients = [...visualStudioBridgeClients.values()]
    .filter(item => item.ws?.readyState === WebSocket.OPEN)
  const client = getCurrentVisualStudioBridgeClient() || (openClients.length === 1 ? openClients[0] : null)
  if (!client?.source?.instanceId) return Promise.resolve(null)
  const payload = {
    query,
    caseSensitive: options.caseSensitive ?? false,
    regex: options.regex ?? false,
    select: options.select ?? false,
  }
  if (Number.isInteger(options.startOffset)) payload.startOffset = options.startOffset
  return sendToVisualStudioBridgeClientAndWait(client, {name: 'current document'}, {
    type: 'command.find',
    payload,
    target: {instanceId: client.source.instanceId},
  }, options)
}

export function ctrlWInVisualStudioBridge() {
  const target = currentVisualStudioBridgeCommandTarget('ctrlW')
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.ctrlW',
  }, target.options)
}

export function ctrlShiftWInVisualStudioBridge() {
  const target = currentVisualStudioBridgeCommandTarget('ctrlShiftW')
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.ctrlShiftW',
  }, target.options)
}

export function shiftHomeInVisualStudioBridge() {
  const target = currentVisualStudioBridgeCommandTarget('shiftHome')
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.shiftHome',
  }, target.options)
}

export function homeInVisualStudioBridge() {
  const target = currentVisualStudioBridgeCommandTarget('home', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, null, {type: 'command.home'}, {...target.options, project: null})
}

export function endInVisualStudioBridge() {
  const target = currentVisualStudioBridgeCommandTarget('end', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, null, {type: 'command.end'}, {...target.options, project: null})
}

export function directionInVisualStudioBridge(command, count) {
  const target = currentVisualStudioBridgeCommandTarget('direction', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, null, {type: 'command.direction', payload: {command, count}}, {...target.options, project: null})
}

export function inputTopInVisualStudioBridge(code) {
  if (typeof code !== 'string') return Promise.resolve(null)
  const target = currentVisualStudioBridgeCommandTarget('inputTop', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, null, {type: 'command.inputTop', payload: {code}}, {...target.options, project: null})
}

export function shiftDownInVisualStudioBridge(count = 1) {
  const target = currentVisualStudioBridgeCommandTarget('shiftDown', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, null, {type: 'command.shiftDown', payload: {count}}, {...target.options, project: null})
}

export function shiftUpInVisualStudioBridge(count = 1) {
  const target = currentVisualStudioBridgeCommandTarget('shiftUp', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, null, {type: 'command.shiftUp', payload: {count}}, {...target.options, project: null})
}

export function moveUpIfLastLineInVisualStudioBridge() {
  const target = currentVisualStudioBridgeCommandTarget('moveUpIfLastLine')
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, target.project, {
    type: 'command.moveUpIfLastLine',
  }, target.options)
}

/** Executes a Visual Studio command in the current IDE instance. */
export function executeIdeCommandInVisualStudioBridge(commandId, ...args) {
  const target = currentVisualStudioBridgeCommandTarget('executeIdeCommand', false)
  if (!target) return Promise.resolve(null)
  return sendToVisualStudioBridgeClientAndWait(target.client, null, {
    type: 'command.executeIdeCommand', payload: {commandId, args},
  }, {instanceId: target.options.instanceId, project: null, timeoutMs: 10_000})
}

/** Fresh, pinned request for package preselection; never saves the editor. */
async function getCurrentVisualStudioPackageFile() {
  if (!(String(f.fast?.currentWindow?.process || '').toLowerCase() === 'devenv')) return null
  const key = packageWindowKey(f.fast?.currentWindow)
  const client = packageClient(visualStudioBridgeClients, visualStudioBridgeStates, f.fast?.currentWindow, true)
  if (!client) return null
  const instanceId = client.source.instanceId
  const result = await sendToVisualStudioBridgeClientAndWait(client, null, {
    type: 'command.getObjectInfo', target: {instanceId}, payload: {},
  }, {client, project: null, instanceId, responseSocket: client.ws, timeoutMs: 1200})
  if (key !== packageWindowKey(f.fast?.currentWindow) ||
      visualStudioBridgeClients.get(instanceId)?.ws !== client.ws ||
      packageClient(visualStudioBridgeClients, visualStudioBridgeStates, f.fast?.currentWindow, true)?.ws !== client.ws) return null
  return packageFile(result)
}

f.visualStudioBridge = f.visualStudioBridge || {}
Object.assign(f.visualStudioBridge, {
  getCurrentPackageFile: getCurrentVisualStudioPackageFile,
  subscribe: subscribeVisualStudioBridge,
  unsubscribe: unsubscribeVisualStudioBridge,
  clients: visualStudioBridgeClients,
  wsByProjectName: visualStudioBridgeWsByProjectName,
  getWs: getVisualStudioBridgeWs,
  findByProjectName: findVisualStudioBridgeByProjectName,
  sendToProject: sendToVisualStudioBridgeProject,
  sendToProjectAndWait: sendToVisualStudioBridgeProjectAndWait,
  copySelectedResourcePath: copySelectedVisualStudioResourcePath,
  openFile: openFileInVisualStudioBridge,
  find: findInVisualStudioBridge,
  findCurrentDocument: findInCurrentVisualStudioDocument,
  ctrlW: ctrlWInVisualStudioBridge,
  ctrlShiftW: ctrlShiftWInVisualStudioBridge,
  shiftHome: shiftHomeInVisualStudioBridge,
  home: homeInVisualStudioBridge,
  end: endInVisualStudioBridge,
  direction: directionInVisualStudioBridge,
  inputTop: inputTopInVisualStudioBridge,
  shiftDown: shiftDownInVisualStudioBridge,
  shiftUp: shiftUpInVisualStudioBridge,
  moveUpIfLastLine: moveUpIfLastLineInVisualStudioBridge,
  executeIdeCommand: executeIdeCommandInVisualStudioBridge,
  deleteSelection: deleteSelectionInVisualStudioBridge,
  input: inputInVisualStudioBridge,
  isInstalled: isVisualStudioBridgeInstalled,
  getInputStates: getVisualStudioBridgeInputStates,
  getCurrentProjectName: getCurrentVisualStudioBridgeProjectName,
  getCurrentProjectBasePath: getCurrentVisualStudioBridgeProjectBasePath,
  getCurrentFilePath: getCurrentVisualStudioBridgeFilePath,
  isLive: isVisualStudioBridgeLive,
  getCurrentLine: getCurrentVisualStudioBridgeLine,
  getCurrentLineContent: getCurrentVisualStudioBridgeLineContent,
  getCurrentInputable: getCurrentVisualStudioBridgeInputable,
  getCurrentContext: getCurrentVisualStudioBridgeContext,
  getCurrentObjectInfo: getCurrentVisualStudioBridgeObjectInfo,
  getCurrentSelectedText: getCurrentVisualStudioBridgeSelectedText,
  isEditorFocused: getCurrentVisualStudioBridgeEditorFocused,
  getCurrentEditor: getCurrentVisualStudioBridgeEditor,
})
f.socketBrowser = f.socketBrowser || {}
f.socketBrowser.subscribeVisualStudioBridge = subscribeVisualStudioBridge
f.socketBrowser.unsubscribeVisualStudioBridge = unsubscribeVisualStudioBridge
f.subscribeVisualStudioBridge = subscribeVisualStudioBridge

/**
 * Handle a bridge message
 * @param {Object} msg - Received bridge message
 * @param {Object} ws - WebSocket connection
 * @returns {*} Whether the message was handled
 */
export { notifyVisualStudioBridgeSubscribers as handleMessage };
/**
 * Handle a bridge connection closing
 * @param {Object} ws - WebSocket connection
 */
export { onVisualStudioBridgeClose as handleClose };
