// WebSocket logic specific to Fast Idea Bridge
// socket-browser.js provides the general WebSocket service; this module handles only IDEA plugin messages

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

const ideaFocusBridgePluginDirectory = 'fast-idea-bridge'
const ideaFocusBridgeStartupGraceMs = 30_000
const maxPendingProjectOpenings = 64

const ideaFocusBridgeSubscriptions = f.__ideaFocusBridgeSubscriptions ||
  (f.__ideaFocusBridgeSubscriptions = new Map())
const ideaFocusBridgeClients = f.__ideaFocusBridgeClients ||
  (f.__ideaFocusBridgeClients = new Map())
const ideaFocusBridgeWsByProjectName = f.__ideaFocusBridgeWsByProjectName ||
  (f.__ideaFocusBridgeWsByProjectName = new Map())
const ideaFocusBridgeInputStates = f.__ideaFocusBridgeInputStates ||
  (f.__ideaFocusBridgeInputStates = new Map())
const ideaFocusBridgeStates = f.__ideaFocusBridgeStates ||
  (f.__ideaFocusBridgeStates = new Map())
const ideaFocusBridgePendingCommands = f.__ideaFocusBridgePendingCommands ||
  (f.__ideaFocusBridgePendingCommands = new Map())

/**
 * Subscribe to Idea Focus Bridge plugin messages
 * Omit type to subscribe to all bridge messages; options.instanceId or
 * options.projectId can restrict the subscription to a specific IDEA instance or project
 * @param {string} type - Event type
 * @param {Function|Object} handler - Event handler
 * @param {Object} [options={}] - Optional settings
 * @returns {Function} An unsubscribe function
 */
export function subscribeIdeaFocusBridge(type, handler, options = {}) {
  if (typeof type === 'function') {
    options = handler || {}
    handler = type
    type = '*'
  }
  if (!type || typeof type !== 'string') {
    throw new TypeError('socketBrowser.subscribeIdeaFocusBridge: type must be a non-empty string')
  }
  if (typeof handler !== 'function') {
    throw new TypeError('socketBrowser.subscribeIdeaFocusBridge: handler must be a function')
  }

  const subscription = {handler, ...options}
  if (!ideaFocusBridgeSubscriptions.has(type)) {
    ideaFocusBridgeSubscriptions.set(type, new Set())
  }
  ideaFocusBridgeSubscriptions.get(type).add(subscription)
  if (type === 'project.opened') replayProjectOpenings(subscription)

  return () => unsubscribeIdeaFocusBridge(type, subscription)
}

/**
 * Unsubscribe from editor bridge events
 * @param {string} type - Event type
 * @param {Function|Object} subscription - Subscription record or handler
 * @returns {void} No return value
 */
export function unsubscribeIdeaFocusBridge(type, subscription) {
  const subscriptions = ideaFocusBridgeSubscriptions.get(type)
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
    ideaFocusBridgeSubscriptions.delete(type)
  }
}

function isIdeaFocusBridgeMessage(msg, ws) {
  if (!msg || typeof msg !== 'object') return false

  if (msg.type === 'bridge.hello' &&
    ['fast-idea-bridge', 'idea-focus-plugin'].includes(msg.payload?.client)) {
    ws.__ideaFocusBridge = true
    ws.__ideaFocusBridgeIdentity = msg.payload
  }

  if (!ws.__ideaFocusBridge) return false

  if (msg.source?.instanceId) {
    ws.__ideaFocusBridgeSource = msg.source
    ideaFocusBridgeClients.set(msg.source.instanceId, {
      ws,
      source: msg.source,
      identity: ws.__ideaFocusBridgeIdentity,
    })
    cacheIdeaFocusBridgeProjects(msg, ws)
  }
  return true
}

function cacheIdeaFocusBridgeProjects(msg, ws) {
  const projects = [
    ...(msg.source?.projects || []),
    ...(msg.payload?.projects || []),
  ]
  if (!Array.isArray(projects)) return

  ws.__ideaFocusBridgeProjectNames = ws.__ideaFocusBridgeProjectNames || new Set()
  for (const project of projects) {
    if (!project?.name) continue
    ws.__ideaFocusBridgeProjectNames.add(project.name)
    ideaFocusBridgeWsByProjectName.set(project.name, ws)
  }
  if (msg.source?.projectName) {
    ws.__ideaFocusBridgeProjectNames.add(msg.source.projectName)
    ideaFocusBridgeWsByProjectName.set(msg.source.projectName, ws)
  }
}

function notifyIdeaFocusBridgeSubscribers(msg, ws) {
  if (!isIdeaFocusBridgeMessage(msg, ws)) return false

  resolveIdeaFocusBridgeCommand(msg, ws)
  cacheIdeaFocusBridgeState(msg, ws)
  cacheIdeaFocusBridgeInputState(msg, ws)

  const client = ws.__ideaFocusBridgeSource || {}
  const specificSubscriptions = ideaFocusBridgeSubscriptions.get(msg.type) || []
  if (msg.type === 'project.opened' && ![...specificSubscriptions].some(subscription =>
    matchesProjectOpening(subscription, msg, client))) {
    retainProjectOpening(msg, ws, client)
  }
  const subscriptions = new Set([
    ...(ideaFocusBridgeSubscriptions.get('*') || []),
    ...specificSubscriptions,
  ])

  for (const subscription of subscriptions) {
    if (subscription.instanceId && subscription.instanceId !== client.instanceId) continue
    const projectId = msg.type === 'project.opened' ? msg.payload?.project?.projectId : client.projectId
    if (subscription.projectId && subscription.projectId !== projectId) continue

    Promise.resolve()
      .then(() => subscription.handler(msg, ws, client))
      .catch(err => f.error(err))
  }
  return true
}

/** Matches filters against the opened project, which may not own editor focus. */
function matchesProjectOpening(subscription, message, client) {
  return (!subscription.instanceId || subscription.instanceId === client.instanceId) &&
    (!subscription.projectId || subscription.projectId === message.payload?.project?.projectId)
}

/** Holds fresh openings that arrive before the startup feature has subscribed. */
function retainProjectOpening(message, ws, client) {
  const projectId = message.payload?.project?.projectId
  const until = message.payload?.startupFullScreenUntil
  const now = Date.now()
  if (typeof projectId !== 'string' || !projectId || !Number.isFinite(until) || until <= now) return
  const pending = ws.__ideaPendingProjectOpenings ||= new Map()
  for (const [id, opening] of pending) {
    if (opening.message.payload.startupFullScreenUntil <= now) pending.delete(id)
  }
  if (pending.get(projectId)?.message.payload.startupFullScreenUntil >= until) return
  pending.delete(projectId)
  if (pending.size === maxPendingProjectOpenings) pending.delete(pending.keys().next().value)
  pending.set(projectId, {message, client})
}

/** Delivers each buffered opening once, only while its original connection is current. */
function replayProjectOpenings(subscription) {
  const now = Date.now()
  for (const {ws} of ideaFocusBridgeClients.values()) {
    if (ws?.readyState !== WebSocket.OPEN || !ws.__ideaPendingProjectOpenings) continue
    for (const [id, {message, client}] of ws.__ideaPendingProjectOpenings) {
      if (message.payload.startupFullScreenUntil <= now) {
        ws.__ideaPendingProjectOpenings.delete(id)
      } else if (matchesProjectOpening(subscription, message, client)) {
        ws.__ideaPendingProjectOpenings.delete(id)
        Promise.resolve().then(() => {
          if (ideaFocusBridgeSubscriptions.get('project.opened')?.has(subscription) &&
            ideaFocusBridgeClients.get(client.instanceId)?.ws === ws && ws.readyState === WebSocket.OPEN) {
            return subscription.handler(message, ws, client)
          }
        }).catch(err => f.error(err))
      }
    }
  }
}

function cacheIdeaFocusBridgeState(msg, ws) {
  if (!['focus.changed', 'editor.state', 'editor.statusChanged'].includes(msg.type)) return

  const instanceId = msg.source?.instanceId || ws.__ideaFocusBridgeSource?.instanceId
  if (!instanceId) return

  ideaFocusBridgeStates.set(instanceId, {
    ws,
    message: msg,
    timestamp: Number(msg.timestamp) || Date.now(),
  })
}

function cacheIdeaFocusBridgeInputState(msg, ws) {
  if (!['focus.changed', 'editor.state', 'editor.statusChanged'].includes(msg.type)) return

  const processId = Number(ws.__ideaFocusBridgeIdentity?.processId)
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

  const connectionId = ws.__ideaFocusBridgeIdentity?.connectionId
  const previous = ideaFocusBridgeInputStates.get(processId)
  const changed = !previous || previous.connectionId !== connectionId || previous.inputable !== inputable

  ideaFocusBridgeInputStates.set(processId, {
    processId,
    inputable,
    instanceId: msg.source?.instanceId,
    connectionId,
    timestamp: Number(msg.timestamp) || Date.now(),
  })
  if (changed) publishIdeaFocusBridgeInputState({
      processId,
      inputable,
      connected: true,
      connectionId,
      sequence: Number(msg.sequence) || 0,
    })
}

function publishIdeaFocusBridgeInputState(state) {
  Promise.resolve(f.emit('setIdeaInputable', state)).catch(err => f.error(err))
}

/**
 * Get input-availability state records for each editor process
 * @returns {Array<Object>} Input-availability state records for each editor process
 */
export function getIdeaFocusBridgeInputStates() {
  return [...ideaFocusBridgeInputStates.values()]
}

function ideaFocusBridgeHandleKeys(value) {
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

function getCurrentIdeaFocusBridgeWindow(ws) {
  const currentHwndKeys = new Set(
    ideaFocusBridgeHandleKeys(f.fast?.currentWindow?.hwnd)
  )
  if (currentHwndKeys.size === 0) return null

  const windows = ws?.__ideaFocusBridgeIdentity?.nativeWindows?.windows
  if (!Array.isArray(windows)) return null

  return windows.find(window => ideaFocusBridgeHandleKeys(window?.handle)
    .concat(ideaFocusBridgeHandleKeys(window?.handleHex))
    .some(handle => currentHwndKeys.has(handle)))
}

function isCurrentIdeaFocusBridgeWindow(ws) {
  return !!getCurrentIdeaFocusBridgeWindow(ws)
}

function isCurrentIdeaFocusBridgeIdeWindow() {
  try {
    if (typeof f.isIdea64 === 'function') return f.isIdea64()
  } catch (e) {
  }
  return ['idea64', 'clion64'].includes(f.fast?.currentWindow?.process)
}

function getCurrentIdeaFocusBridgeClient() {
  if (!isCurrentIdeaFocusBridgeIdeWindow()) return null

  return [...ideaFocusBridgeClients.values()]
    .find(client => client.ws?.readyState === WebSocket.OPEN &&
      isCurrentIdeaFocusBridgeWindow(client.ws)) || null
}

function getAnyIdeaFocusBridgeClient() {
  return [...ideaFocusBridgeClients.values()]
    .find(client => client.ws?.readyState === WebSocket.OPEN) || null
}

function warnCurrentIdeaFocusBridgeUnavailable() {
  if (!isCurrentIdeaFocusBridgeIdeWindow()) {
    clearCurrentIdeaFocusBridgeWarningTimer()
    return
  }
  if (getAnyIdeaFocusBridgeClient()) {
    clearCurrentIdeaFocusBridgeWarningTimer()
    return
  }

  const currentHwnd = String(f.fast?.currentWindow?.hwnd || '')
  const warningReady = f.__ideaFocusBridgeWarningReady?.hwnd === currentHwnd
  if (warningReady) {
    f.__ideaFocusBridgeWarningReady = null
  } else {
    const pending = f.__ideaFocusBridgeWarningTimer
    if (pending?.hwnd === currentHwnd) return
    clearCurrentIdeaFocusBridgeWarningTimer()

    const timer = setTimeout(() => {
      if (f.__ideaFocusBridgeWarningTimer?.timer !== timer) return
      f.__ideaFocusBridgeWarningTimer = null
      if (!isCurrentIdeaFocusBridgeIdeWindow() ||
        String(f.fast?.currentWindow?.hwnd || '') !== currentHwnd ||
        getAnyIdeaFocusBridgeClient()) return
      f.__ideaFocusBridgeWarningReady = {hwnd: currentHwnd}
      warnCurrentIdeaFocusBridgeUnavailable()
    }, ideaFocusBridgeStartupGraceMs)

    f.__ideaFocusBridgeWarningTimer = {hwnd: currentHwnd, timer}
    return
  }

  const now = Date.now()
  const lastWarning = Number(f.__ideaFocusBridgeLastWarningAt) || 0
  if (now - lastWarning < 3000) return
  f.__ideaFocusBridgeLastWarningAt = now
  if (isIdeaFocusBridgeInstalled()) return
  f.log(f.tLong({en: "The current IDEA window does not have the Fast Idea Bridge plugin installed or connected. Install and enable Fast Idea Bridge first.", "zh-CN": "当前 IDEA 窗口没有安装或连接 Fast Idea Bridge 插件，请先安装并启用 Fast Idea Bridge。", "zh-TW": "目前的 IDEA 視窗未安裝或連線 Fast Idea Bridge 外掛，請先安裝並啟用 Fast Idea Bridge。", es: "La ventana actual de IDEA no tiene instalado ni conectado el complemento Fast Idea Bridge. Instálelo y actívelo primero.", ja: "現在の IDEA ウィンドウに Fast Idea Bridge プラグインがインストールまたは接続されていません。先にインストールして有効にしてください。", de: "Im aktuellen IDEA-Fenster ist das Fast Idea Bridge-Plugin nicht installiert oder verbunden. Installieren und aktivieren Sie es zuerst.", fr: "Le plug-in Fast Idea Bridge n’est pas installé ou connecté dans la fenêtre IDEA actuelle. Installez-le et activez-le d’abord.", ko: "현재 IDEA 창에 Fast Idea Bridge 플러그인이 설치되거나 연결되어 있지 않습니다. 먼저 Fast Idea Bridge를 설치하고 활성화하세요."}), false)
}

function clearCurrentIdeaFocusBridgeWarningTimer() {
  const pending = f.__ideaFocusBridgeWarningTimer
  if (!pending) return
  clearTimeout(pending.timer)
  f.__ideaFocusBridgeWarningTimer = null
}

function getCurrentIdeaFocusBridgeState() {
  const states = [...ideaFocusBridgeStates.values()]
    .filter(state => state.ws?.readyState === WebSocket.OPEN)
    .sort((a, b) => b.timestamp - a.timestamp)
  if (states.length === 0 || !isCurrentIdeaFocusBridgeIdeWindow()) return null

  const hwndMatch = states.find(state => isCurrentIdeaFocusBridgeWindow(state.ws))
  if (hwndMatch) return hwndMatch

  const title = String(f.fast?.currentWindow?.title || '').toLowerCase()
  if (title) {
    const titleMatches = states.filter(state => {
      const editor = state.message?.payload?.activeEditor
      const source = state.ws?.__ideaFocusBridgeSource
      return [editor?.project?.name, editor?.file?.name, source?.projectName]
        .some(value => value && title.includes(String(value).toLowerCase()))
    })
    if (titleMatches.length === 1) return titleMatches[0]
  }

  return states.length === 1 ? states[0] : null
}

function getCurrentIdeaFocusBridgeEditor() {
  warnCurrentIdeaFocusBridgeUnavailable()
  return getCurrentIdeaFocusBridgeState()?.message?.payload?.activeEditor || null
}

function isCurrentIdeaFocusBridgeEditorFocused() {
  return isEditorFocusedState(getCurrentIdeaFocusBridgeState())
}

/**
 * Get the current bridge project name
 * @returns {string|null} The current project name, or null if unavailable
 */
export function getCurrentIdeaFocusBridgeProjectName() {
  return getCurrentIdeaFocusBridgeEditor()?.project?.name || null
}

/**
 * Get the current bridge project root directory
 * @returns {string|null} The project root directory, or null if unavailable
 */
export function getCurrentIdeaFocusBridgeProjectBasePath() {
  const currentState = getCurrentIdeaFocusBridgeState()
  const state = currentState || [...ideaFocusBridgeStates.values()]
    .filter(item => item.ws?.readyState === WebSocket.OPEN)
    .sort((a, b) => b.timestamp - a.timestamp)[0]
  const client = [...ideaFocusBridgeClients.values()]
    .find(item => item.ws === state?.ws) || getAnyIdeaFocusBridgeClient()
  const windowProject = getCurrentIdeaFocusBridgeWindow(state?.ws)?.project

  return windowProject?.basePath ||
    state?.message?.payload?.activeEditor?.project?.basePath ||
    state?.message?.source?.projectBasePath ||
    state?.ws?.__ideaFocusBridgeSource?.projectBasePath ||
    client?.source?.projectBasePath ||
    client?.identity?.projectBasePath || null
}

/**
 * Get the current bridge file path
 * @returns {string|null} The current file path, or null if unavailable
 */
export function getCurrentIdeaFocusBridgeFilePath() {
  return getCurrentIdeaFocusBridgeEditor()?.file?.path || null
}

/**
 * Get the current bridge line number
 * @returns {number|null} The current line number, or null if unavailable
 */
export function getCurrentIdeaFocusBridgeLine() {
  return getCurrentIdeaFocusBridgeEditor()?.caret?.lineNumber ?? null
}

/**
 * Get the current bridge line text
 * @returns {Promise<string|null>} Resolves to the current line's text, or null if unavailable
 */
export function getCurrentIdeaFocusBridgeLineContent() {
  // Older plugins implement this command but omit its capability from bridge.hello; this read-only command can be tried for backward compatibility.
  const target = currentIdeaFocusBridgeCommandTarget(null, false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {
    type: 'command.getCurrentLineContent',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
}

function onIdeaFocusBridgeClose(ws) {
  ideaFocusBridgeLive.invalidate(ws)
  const instanceId = ws.__ideaFocusBridgeSource?.instanceId
  if (instanceId && ideaFocusBridgeClients.get(instanceId)?.ws === ws) {
    ideaFocusBridgeClients.delete(instanceId)
  }
  if (instanceId && ideaFocusBridgeStates.get(instanceId)?.ws === ws) {
    ideaFocusBridgeStates.delete(instanceId)
  }
  const processId = Number(ws.__ideaFocusBridgeIdentity?.processId)
  if (Number.isSafeInteger(processId) &&
    ideaFocusBridgeInputStates.get(processId)?.connectionId ===
      ws.__ideaFocusBridgeIdentity?.connectionId) {
    ideaFocusBridgeInputStates.delete(processId)
    publishIdeaFocusBridgeInputState({
      processId,
      connected: false,
      connectionId: ws.__ideaFocusBridgeIdentity?.connectionId,
    })
  }
  for (const projectName of ws.__ideaFocusBridgeProjectNames || []) {
    if (ideaFocusBridgeWsByProjectName.get(projectName) === ws) {
      ideaFocusBridgeWsByProjectName.delete(projectName)
    }
  }
}

function ideaFocusBridgeProjectMatches(projectName, options = {}) {
  const matches = []
  for (const client of ideaFocusBridgeClients.values()) {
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
export function findIdeaFocusBridgeByProjectName(projectName, options = {}) {
  if (!projectName || typeof projectName !== 'string') return null

  if (!options.instanceId) {
    const ws = ideaFocusBridgeWsByProjectName.get(projectName) ||
      [...ideaFocusBridgeWsByProjectName.entries()]
        .find(([name]) => name.toLowerCase() === projectName.toLowerCase())?.[1]
    if (ws) {
      for (const client of ideaFocusBridgeClients.values()) {
        if (client.ws !== ws) continue
        const project = (client.source?.projects || []).find(item =>
          item?.name?.toLowerCase() === projectName.toLowerCase())
        if (project) return {client, project}
      }
    }
  }

  const matches = ideaFocusBridgeProjectMatches(projectName, options)
  if (matches.length === 0) return null
  if (matches.length > 1) {
    throw new Error(`Multiple Idea Focus Bridge clients found for project: ${projectName}`)
  }
  return matches[0]
}

/**
 * Get the bridge connection for the specified project
 * @param {string} projectName - Project name
 * @param {Object} [options={}] - Optional settings
 * @returns {*} The matching WebSocket connection, or null if no match exists
 */
export function getIdeaFocusBridgeWs(projectName, options = {}) {
  return findIdeaFocusBridgeByProjectName(projectName, options)?.client.ws || null
}

/**
 * Send a message to a bridge client
 * @param {string} projectName - Project name
 * @param {Object} message - Bridge message
 * @param {Object} [options={}] - Optional settings
 */
export function sendToIdeaFocusBridgeProject(projectName, message, options = {}) {
  const match = options.client
    ? {client: options.client, project: options.project || null}
    : findIdeaFocusBridgeByProjectName(projectName, options)
  if (!match) {
    throw new Error(`Idea Focus Bridge project not found: ${projectName}`)
  }

  const {client, project} = match
  const ws = client.ws
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    throw new Error(`Idea Focus Bridge WebSocket is not open: ${projectName}`)
  }

  if (!message || typeof message !== 'object' || !message.type) {
    throw new TypeError('sendToIdeaFocusBridgeProject: message.type is required')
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
 * Check whether the editor bridge plugin is installed
 * @returns {boolean} Whether the bridge plugin is installed
 */
export function isIdeaFocusBridgeInstalled() {
  const roots = [process.env.APPDATA, process.env.LOCALAPPDATA]
    .filter(Boolean)
    .map(root => path.join(root, 'JetBrains'))
  try {
    for (const root of roots) {
      if (!fs.existsSync(root)) continue
      for (const product of fs.readdirSync(root, {withFileTypes: true})) {
        if (!product.isDirectory()) continue
        const pluginRoot = path.join(root, product.name, 'plugins', ideaFocusBridgePluginDirectory)
        if (!fs.existsSync(pluginRoot)) continue
        if (fs.readdirSync(pluginRoot, {withFileTypes: true})
          .some(item => item.isFile() && /\.jar$/i.test(item.name))) return true
      }
    }
  } catch (e) {
  }
  return false
}

/**
 * Send a bridge request and wait for its response
 * @param {string} projectName - Project name
 * @param {Object} message - Bridge message
 * @param {Object} [options={}] - Optional settings
 * @returns {Promise<Object>} The bridge response
 */
export function sendToIdeaFocusBridgeProjectAndWait(projectName, message, options = {}) {
  const id = message?.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const timeoutMs = options.timeoutMs ?? 800
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      ideaFocusBridgePendingCommands.delete(id)
      resolve({success: false, command: message?.type, error: {code: 'TIMEOUT', message: 'Bridge command timed out'}})
    }, timeoutMs)
    ideaFocusBridgePendingCommands.set(id, {resolve, timer, responseSocket: options.responseSocket})
    try {
      sendToIdeaFocusBridgeProject(projectName, {...message, id}, options)
    } catch (error) {
      clearTimeout(timer)
      ideaFocusBridgePendingCommands.delete(id)
      resolve({success: false, command: message?.type, error: {code: 'NOT_CONNECTED', message: error.message}})
    }
  })
}

function resolveIdeaFocusBridgeCommand(msg, ws) {
  if (msg?.type !== 'command.result' || !msg.replyTo) return
  const pending = ideaFocusBridgePendingCommands.get(msg.replyTo)
  if (!pending || pending.responseSocket && pending.responseSocket !== ws) return
  clearTimeout(pending.timer)
  ideaFocusBridgePendingCommands.delete(msg.replyTo)
  pending.resolve(msg.payload || null)
}

function currentIdeaFocusBridgeCommandTarget(capability = 'copyResourcePath', requireProject = true) {
  const state = getCurrentIdeaFocusBridgeState()
  const stateClient = state?.ws
    ? [...ideaFocusBridgeClients.values()].find(client => client.ws === state.ws)
    : null
  const client = stateClient || getCurrentIdeaFocusBridgeClient()
  const source = stateClient?.source || client?.source
  const project = state?.message?.payload?.activeEditor?.project
  const projectName = project?.name || source?.projectName
  const capabilities = client?.identity?.capabilities
  if (!client || !source?.instanceId || requireProject && !projectName ||
    capability && (!Array.isArray(capabilities) || !capabilities.includes(capability))) return null
  return {
    projectName,
    client,
    project,
    options: {
      instanceId: source.instanceId,
      projectId: project?.projectId || source.projectId,
      projectBasePath: project?.basePath || source.projectBasePath,
    },
  }
}

function getCurrentIdeaFocusBridgeLiveTarget() {
  const target = currentIdeaFocusBridgeCommandTarget(null, false)
  if (!target?.client?.ws) return null
  return {...target, key: target.client.ws}
}

const ideaFocusBridgeLive = createBridgeLiveChecker({
  getTarget: getCurrentIdeaFocusBridgeLiveTarget,
  check: (target, timeoutMs) => sendToIdeaFocusBridgeProjectAndWait(target.projectName, {
    type: 'command.ping',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false, timeoutMs}).then(result => result?.success === true),
})

/**
 * Check whether the editor bridge connection is live
 * @returns {Promise<boolean>} Whether the connection is live
 */
export function isIdeaFocusBridgeLive() {
  return ideaFocusBridgeLive.isLive()
}

/**
 * Copy the path of the resource selected in the editor
 * @returns {Promise<Object|null>} The bridge response, or null if unavailable
 */
export function copySelectedIdeaResourcePath() {
  const target = currentIdeaFocusBridgeCommandTarget('copyResourcePath')
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {
    type: 'command.copyResourcePath',
    payload: {},
  }, target.options)
}

/**
 * Get the current bridge's selected text
 * @returns {Promise<string|null>} The selected text, or null if unavailable
 */
export function getCurrentIdeaFocusBridgeSelectedText() {
  warnCurrentIdeaFocusBridgeUnavailable()
  const target = currentIdeaFocusBridgeCommandTarget('getSelectedText', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {
    type: 'command.getSelectedText',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
}

export function deleteSelectionInIdeaFocusBridge(expectedText) {
  if (typeof expectedText !== 'string') return Promise.resolve(null)
  const target = currentIdeaFocusBridgeCommandTarget('deleteSelection', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {
    type: 'command.deleteSelection',
    payload: {expectedText},
  }, {...target.options, client: target.client, project: target.project})
}

export function inputInIdeaFocusBridge(text) {
  if (typeof text !== 'string') return Promise.resolve(null)
  const target = currentIdeaFocusBridgeCommandTarget('input', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {
    type: 'command.input',
    payload: {text},
  }, {...target.options, client: target.client, project: target.project})
}

/**
 * Get the current bridge's input availability
 * @returns {Promise<boolean|null>} Whether input is available, or null if unavailable
 */
export function getCurrentIdeaFocusBridgeInputable() {
  const target = currentIdeaFocusBridgeCommandTarget('getInputable', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {
    type: 'command.getInputable',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false}).then(result => result?.success === true ? result.data === true : null)
}

export function getCurrentIdeaFocusBridgeEditorFocused() {
  const target = currentIdeaFocusBridgeCommandTarget('isEditorFocused', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {
    type: 'command.isEditorFocused',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false}).then(result => result?.success === true ? result.data === true : null)
}

/**
 * Get the current bridge's editing context
 * @returns {Promise<*>} The current editing context
 */
export function getCurrentIdeaFocusBridgeContext() {
  const target = currentIdeaFocusBridgeCommandTarget('getContext', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {
    type: 'command.getContext',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
}

/**
 * Get the current bridge's object information
 * @returns {Promise<Object|null>} The current object information, or null if unavailable
 */
export function getCurrentIdeaFocusBridgeObjectInfo() {
  const target = currentIdeaFocusBridgeCommandTarget('getObjectInfo', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {
    type: 'command.getObjectInfo',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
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
export function openFileInIdeaFocusBridge(projectName, filePath, line, column, options = {}) {
  const payload = createNavigatePayload(filePath, line, column, {
    ...options,
    callerName: 'openFileInIdeaFocusBridge',
  })
  return sendToIdeaFocusBridgeProject(projectName, {
    type: 'command.navigate',
    payload,
  }, options)
}

function normalizeIdeaFocusBridgePath(filePath) {
  return normalizeEditorBridgePath(filePath, 'openFileInIdeaFocusBridge')
}

/**
 * Find text through the editor bridge
 * @param {string} projectName - Project name
 * @param {string} query - Text to find
 * @param {Object} [options={}] - Optional settings
 * @returns {Promise<Object>} The bridge response
 */
export function findInIdeaFocusBridge(projectName, query, options = {}) {
  if (typeof query !== 'string' || !query) {
    throw new TypeError('findInIdeaFocusBridge: query must be a non-empty string')
  }

  const payload = {
    query,
    caseSensitive: options.caseSensitive ?? false,
    regex: options.regex ?? false,
    select: options.select ?? false,
  }
  if (options.path) payload.path = normalizeIdeaFocusBridgePath(options.path)
  if (Number.isInteger(options.startOffset)) payload.startOffset = options.startOffset

  return sendToIdeaFocusBridgeProjectAndWait(projectName, {
    type: 'command.find',
    payload,
  }, options)
}

export function ctrlWInIdeaFocusBridge() {
  const target = currentIdeaFocusBridgeCommandTarget('ctrlW')
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName,
    {type: 'command.ctrlW'}, target.options)
}

export function ctrlShiftWInIdeaFocusBridge() {
  const target = currentIdeaFocusBridgeCommandTarget('ctrlShiftW')
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName,
    {type: 'command.ctrlShiftW'}, target.options)
}

export function shiftHomeInIdeaFocusBridge() {
  const target = currentIdeaFocusBridgeCommandTarget('shiftHome')
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName,
    {type: 'command.shiftHome'}, target.options)
}

export function homeInIdeaFocusBridge() {
  const target = currentIdeaFocusBridgeCommandTarget('home', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {type: 'command.home'}, {...target.options, client: target.client, project: target.project})
}

export function endInIdeaFocusBridge() {
  const target = currentIdeaFocusBridgeCommandTarget('end', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {type: 'command.end'}, {...target.options, client: target.client, project: target.project})
}

export function directionInIdeaFocusBridge(command, count) {
  const target = currentIdeaFocusBridgeCommandTarget('direction', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {type: 'command.direction', payload: {command, count}}, {...target.options, client: target.client, project: target.project})
}

export function inputTopInIdeaFocusBridge(code) {
  if (typeof code !== 'string') return Promise.resolve(null)
  const target = currentIdeaFocusBridgeCommandTarget('inputTop', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {type: 'command.inputTop', payload: {code}}, {...target.options, client: target.client, project: target.project})
}

export function shiftDownInIdeaFocusBridge(count = 1) {
  const target = currentIdeaFocusBridgeCommandTarget('shiftDown', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {type: 'command.shiftDown', payload: {count}}, {...target.options, client: target.client, project: target.project})
}

export function shiftUpInIdeaFocusBridge(count = 1) {
  const target = currentIdeaFocusBridgeCommandTarget('shiftUp', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName, {type: 'command.shiftUp', payload: {count}}, {...target.options, client: target.client, project: target.project})
}

export function moveUpIfLastLineInIdeaFocusBridge() {
  const target = currentIdeaFocusBridgeCommandTarget('moveUpIfLastLine')
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName,
    {type: 'command.moveUpIfLastLine'}, target.options)
}

/** Executes an IntelliJ Platform action in the current IDEA instance. */
export function executeIdeCommandInIdeaFocusBridge(commandId, ...args) {
  const target = currentIdeaFocusBridgeCommandTarget('executeIdeCommand', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName,
    {type: 'command.executeIdeCommand', payload: {commandId, args}},
    {instanceId: target.options.instanceId, client: target.client, project: null, timeoutMs: 10_000})
}

/** Captures the focused IDEA editor's native undo boundary without transporting text. */
export function beginInputUndoInIdeaFocusBridge() {
  const target = currentIdeaFocusBridgeCommandTarget('beginInputUndo', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName,
    {type: 'command.beginInputUndo'}, {...target.options, client: target.client, project: target.project})
}

/** Restores only the editor associated with the supplied one-use undo checkpoint. */
export function undoInputInIdeaFocusBridge(token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return Promise.resolve(null)
  const target = currentIdeaFocusBridgeCommandTarget('undoInput', false)
  if (!target) return Promise.resolve(null)
  return sendToIdeaFocusBridgeProjectAndWait(target.projectName,
    {type: 'command.undoInput', payload: {token}},
    {...target.options, client: target.client, project: target.project, timeoutMs: 10_000})
}

/** Fresh, pinned request for package preselection; never saves the editor. */
async function getCurrentIdeaPackageFile() {
  if (!(['idea64', 'clion64'].includes(String(f.fast?.currentWindow?.process || '').toLowerCase()))) return null
  const key = packageWindowKey(f.fast?.currentWindow)
  const client = packageClient(ideaFocusBridgeClients, ideaFocusBridgeStates, f.fast?.currentWindow, true)
  if (!client) return null
  const instanceId = client.source.instanceId
  const result = await sendToIdeaFocusBridgeProjectAndWait(null, {
    type: 'command.getObjectInfo', target: {instanceId}, payload: {},
  }, {client, project: null, instanceId, responseSocket: client.ws, timeoutMs: 1200})
  if (key !== packageWindowKey(f.fast?.currentWindow) ||
      ideaFocusBridgeClients.get(instanceId)?.ws !== client.ws ||
      packageClient(ideaFocusBridgeClients, ideaFocusBridgeStates, f.fast?.currentWindow, true)?.ws !== client.ws) return null
  return packageFile(result)
}

f.ideaFocusBridge = f.ideaFocusBridge || {}
Object.assign(f.ideaFocusBridge, {
  getCurrentPackageFile: getCurrentIdeaPackageFile,
  subscribe: subscribeIdeaFocusBridge,
  unsubscribe: unsubscribeIdeaFocusBridge,
  clients: ideaFocusBridgeClients,
  wsByProjectName: ideaFocusBridgeWsByProjectName,
  getWs: getIdeaFocusBridgeWs,
  findByProjectName: findIdeaFocusBridgeByProjectName,
  sendToProject: sendToIdeaFocusBridgeProject,
  sendToProjectAndWait: sendToIdeaFocusBridgeProjectAndWait,
  copySelectedResourcePath: copySelectedIdeaResourcePath,
  openFile: openFileInIdeaFocusBridge,
  find: findInIdeaFocusBridge,
  ctrlW: ctrlWInIdeaFocusBridge,
  ctrlShiftW: ctrlShiftWInIdeaFocusBridge,
  shiftHome: shiftHomeInIdeaFocusBridge,
  home: homeInIdeaFocusBridge,
  end: endInIdeaFocusBridge,
  direction: directionInIdeaFocusBridge,
  inputTop: inputTopInIdeaFocusBridge,
  shiftDown: shiftDownInIdeaFocusBridge,
  shiftUp: shiftUpInIdeaFocusBridge,
  moveUpIfLastLine: moveUpIfLastLineInIdeaFocusBridge,
  executeIdeCommand: executeIdeCommandInIdeaFocusBridge,
  deleteSelection: deleteSelectionInIdeaFocusBridge,
  input: inputInIdeaFocusBridge,
  beginInputUndo: beginInputUndoInIdeaFocusBridge,
  undoInput: undoInputInIdeaFocusBridge,
  getInputStates: getIdeaFocusBridgeInputStates,
  isInstalled: isIdeaFocusBridgeInstalled,
  getCurrentProjectName: getCurrentIdeaFocusBridgeProjectName,
  getCurrentProjectBasePath: getCurrentIdeaFocusBridgeProjectBasePath,
  getCurrentFilePath: getCurrentIdeaFocusBridgeFilePath,
  isLive: isIdeaFocusBridgeLive,
  getCurrentLine: getCurrentIdeaFocusBridgeLine,
  getCurrentLineContent: getCurrentIdeaFocusBridgeLineContent,
  getCurrentInputable: getCurrentIdeaFocusBridgeInputable,
  getCurrentContext: getCurrentIdeaFocusBridgeContext,
  getCurrentObjectInfo: getCurrentIdeaFocusBridgeObjectInfo,
  getCurrentSelectedText: getCurrentIdeaFocusBridgeSelectedText,
  isEditorFocused: getCurrentIdeaFocusBridgeEditorFocused,
  getCurrentEditor: getCurrentIdeaFocusBridgeEditor,
})
f.socketBrowser = f.socketBrowser || {}
f.socketBrowser.subscribeIdeaFocusBridge = subscribeIdeaFocusBridge
f.socketBrowser.unsubscribeIdeaFocusBridge = unsubscribeIdeaFocusBridge
f.subscribeIdeaFocusBridge = subscribeIdeaFocusBridge

/**
 * Handle a bridge message
 * @param {Object} msg - Received bridge message
 * @param {Object} ws - WebSocket connection
 * @returns {*} Whether the message was handled
 */
export { notifyIdeaFocusBridgeSubscribers as handleMessage };
/**
 * Handle a bridge connection closing
 * @param {Object} ws - WebSocket connection
 */
export { onIdeaFocusBridgeClose as handleClose };
