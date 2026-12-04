// WebSocket logic specific to Fast VS Code Bridge
// socket-browser.js provides the general WebSocket service; this module handles only VS Code plugin messages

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

const vscodeBridgeExtensionId = 'mmsan.scs'

const subscriptions = f.__vscodeBridgeSubscriptions ||
  (f.__vscodeBridgeSubscriptions = new Map())
const clients = f.__vscodeBridgeClients ||
  (f.__vscodeBridgeClients = new Map())
const wsByProjectName = f.__vscodeBridgeWsByProjectName ||
  (f.__vscodeBridgeWsByProjectName = new Map())
const states = f.__vscodeBridgeStates ||
  (f.__vscodeBridgeStates = new Map())
const inputStates = f.__vscodeBridgeInputStates ||
  (f.__vscodeBridgeInputStates = new Map())
const pendingCommands = f.__vscodeBridgePendingCommands ||
  (f.__vscodeBridgePendingCommands = new Map())

function subscribe(type, handler, options = {}) {
  if (typeof type === 'function') {
    options = handler || {}
    handler = type
    type = '*'
  }
  if (!type || typeof type !== 'string') throw new TypeError('vscodeBridge.subscribe: type must be a non-empty string')
  if (typeof handler !== 'function') throw new TypeError('vscodeBridge.subscribe: handler must be a function')
  const item = {handler, ...options}
  if (!subscriptions.has(type)) subscriptions.set(type, new Set())
  subscriptions.get(type).add(item)
  return () => unsubscribe(type, item)
}

function unsubscribe(type, item) {
  const values = subscriptions.get(type)
  if (!values) return
  if (typeof item === 'function') {
    for (const value of values) if (value.handler === item) values.delete(value)
  } else if (item) values.delete(item)
  else values.clear()
  if (values.size === 0) subscriptions.delete(type)
}

function cacheProjects(msg, ws) {
  const projects = [...(msg.source?.projects || []), ...(msg.payload?.projects || [])]
  ws.__vscodeBridgeProjectNames = ws.__vscodeBridgeProjectNames || new Set()
  for (const project of projects) {
    if (!project?.name) continue
    ws.__vscodeBridgeProjectNames.add(project.name)
    wsByProjectName.set(project.name, ws)
  }
  if (msg.source?.projectName) {
    ws.__vscodeBridgeProjectNames.add(msg.source.projectName)
    wsByProjectName.set(msg.source.projectName, ws)
  }
}

function identify(msg, ws) {
  if (!msg || typeof msg !== 'object') return false
  if (msg.type === 'bridge.hello' && msg.payload?.client === 'fast-vscode-bridge') {
    ws.__vscodeBridge = true
    ws.__vscodeBridgeIdentity = msg.payload
  }
  if (!ws.__vscodeBridge) return false
  if (msg.source?.instanceId) {
    ws.__vscodeBridgeSource = msg.source
    clients.set(msg.source.instanceId, {ws, source: msg.source, identity: ws.__vscodeBridgeIdentity})
    cacheProjects(msg, ws)
  }
  return true
}

/**
 * Handle a bridge message
 * @param {Object} msg - Received bridge message
 * @param {Object} ws - WebSocket connection
 * @returns {*} Whether the message was handled
 */
export function handleMessage(msg, ws) {
  if (!identify(msg, ws)) return false
  resolveCommand(msg, ws)
  const eventTypes = ['focus.changed', 'editor.state', 'editor.statusChanged']
  if (eventTypes.includes(msg.type)) {
    const instanceId = msg.source?.instanceId || ws.__vscodeBridgeSource?.instanceId
    if (instanceId) states.set(instanceId, {ws, message: msg, timestamp: Number(msg.timestamp) || Date.now()})
    cacheInputState(msg, ws)
  }
  const source = ws.__vscodeBridgeSource || {}
  const handlers = new Set([...(subscriptions.get('*') || []), ...(subscriptions.get(msg.type) || [])])
  for (const item of handlers) {
    if (item.instanceId && item.instanceId !== source.instanceId) continue
    if (item.projectId && item.projectId !== source.projectId) continue
    Promise.resolve().then(() => item.handler(msg, ws, source)).catch(err => f.error(err))
  }
  return true
}

function cacheInputState(msg, ws) {
  const processId = Number(ws.__vscodeBridgeIdentity?.processId)
  if (!Number.isSafeInteger(processId) || processId <= 0) return
  const focus = msg.payload?.focus
  const editor = msg.payload?.activeEditor
  const available = !!focus && focus.enabled !== false && focus.visible !== false && focus.showing !== false
  const inputable = msg.type === 'editor.statusChanged' && typeof msg.payload?.inputable === 'boolean'
    ? msg.payload.inputable
    : available && (focus.type === 'textInput' && focus.input?.editable === true ||
      focus.type === 'editor' && editor?.ownsFocus === true && editor?.editable === true)
  const connectionId = ws.__vscodeBridgeIdentity?.connectionId
  const previous = inputStates.get(processId)
  const changed = !previous || previous.connectionId !== connectionId || previous.inputable !== inputable
  const state = {
    processId, inputable, connected: true, instanceId: msg.source?.instanceId,
    connectionId,
    timestamp: Number(msg.timestamp) || Date.now(), sequence: Number(msg.sequence) || 0,
  }
  inputStates.set(processId, state)
  if (changed) Promise.resolve(f.emit('setVsCodeInputable', state)).catch(err => f.error(err))
}

function projectMatches(projectName, options = {}) {
  const matches = []
  for (const client of clients.values()) {
    if (options.instanceId && client.source?.instanceId !== options.instanceId) continue
    const projects = [...(client.source?.projects || []), ...(client.identity?.projects || [])]
    const seen = new Set()
    for (const project of projects) {
      if (!project?.name) continue
      const key = project.projectId || `${project.name}:${project.basePath}`.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      if (project.name.toLowerCase() !== projectName.toLowerCase()) continue
      if (options.projectId && project.projectId !== options.projectId) continue
      if (options.projectBasePath && String(project.basePath || '').toLowerCase() !== options.projectBasePath.toLowerCase()) continue
      matches.push({client, project})
    }
  }
  return matches
}

function findByProjectName(projectName, options = {}) {
  if (!projectName || typeof projectName !== 'string') return null
  if (!options.instanceId) {
    const ws = wsByProjectName.get(projectName) || [...wsByProjectName.entries()]
      .find(([name]) => name.toLowerCase() === projectName.toLowerCase())?.[1]
    if (ws) {
      for (const client of clients.values()) {
        if (client.ws !== ws) continue
        const project = [...(client.source?.projects || []), ...(client.identity?.projects || [])]
          .find(value => value?.name?.toLowerCase() === projectName.toLowerCase())
        if (project) return {client, project}
      }
    }
  }
  const matches = projectMatches(projectName, options)
  if (matches.length === 0) return null
  if (matches.length > 1) throw new Error(`Multiple VS Code Bridge clients found for project: ${projectName}`)
  return matches[0]
}

function getWs(projectName, options = {}) {
  return findByProjectName(projectName, options)?.client.ws || null
}

function sendToProject(projectName, message, options = {}) {
  const match = options.client
    ? {client: options.client, project: options.project || null}
    : findByProjectName(projectName, options)
  if (!match) throw new Error(`VS Code Bridge project not found: ${projectName}`)
  const {client, project} = match
  if (!client.ws || client.ws.readyState !== WebSocket.OPEN) throw new Error(`VS Code Bridge WebSocket is not open: ${projectName}`)
  if (!message || typeof message !== 'object' || !message.type) throw new TypeError('vscodeBridge.sendToProject: message.type is required')
  const outgoing = {
    ...message,
    id: message.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    ...(options.includeTarget === false ? {} : {target: {
      ...(message.target || {}), instanceId: message.target?.instanceId || client.source.instanceId,
      ...(project ? {
        projectId: message.target?.projectId || project.projectId,
        projectBasePath: message.target?.projectBasePath || project.basePath,
      } : {}),
    }}),
  }
  client.ws.send(JSON.stringify(outgoing))
  return outgoing.id
}

function sendToProjectAndWait(projectName, message, options = {}) {
  const id = message?.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const timeoutMs = options.timeoutMs ?? 800
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      pendingCommands.delete(id)
      resolve({success: false, command: message?.type, error: {code: 'TIMEOUT', message: 'Bridge command timed out'}})
    }, timeoutMs)
    pendingCommands.set(id, {resolve, timer, responseSocket: options.responseSocket})
    try {
      sendToProject(projectName, {...message, id}, options)
    } catch (error) {
      clearTimeout(timer)
      pendingCommands.delete(id)
      resolve({success: false, command: message?.type, error: {code: 'NOT_CONNECTED', message: error.message}})
    }
  })
}

function resolveCommand(msg, ws) {
  if (msg?.type !== 'command.result' || !msg.replyTo) return
  const pending = pendingCommands.get(msg.replyTo)
  if (!pending || pending.responseSocket && pending.responseSocket !== ws) return
  clearTimeout(pending.timer)
  pendingCommands.delete(msg.replyTo)
  pending.resolve(msg.payload || null)
}

function normalizePath(filePath) {
  return normalizeEditorBridgePath(filePath, 'vscodeBridge')
}

function openFile(projectName, filePath, line, column, options = {}) {
  const payload = createNavigatePayload(filePath, line, column, {
    ...options,
    callerName: 'vscodeBridge.openFile',
  })
  return sendToProject(projectName, {type: 'command.navigate', payload}, options)
}

function find(projectName, query, options = {}) {
  if (typeof query !== 'string' || !query) throw new TypeError('vscodeBridge.find: query must be a non-empty string')
  const payload = {
    query, caseSensitive: options.caseSensitive ?? false,
    regex: options.regex ?? false, select: options.select ?? false,
  }
  if (options.path) payload.path = normalizePath(options.path)
  if (Number.isInteger(options.startOffset)) payload.startOffset = options.startOffset
  return sendToProjectAndWait(projectName, {type: 'command.find', payload}, options)
}

function ctrlW() {
  const target = currentCommandTarget('ctrlW', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName,
    {type: 'command.ctrlW'}, {...target.options, client: target.client, project: target.project})
}

function ctrlShiftW() {
  const target = currentCommandTarget('ctrlShiftW', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName,
    {type: 'command.ctrlShiftW'}, {...target.options, client: target.client, project: target.project})
}

function shiftHome() {
  const target = currentCommandTarget('shiftHome', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName,
    {type: 'command.shiftHome'}, {...target.options, client: target.client, project: target.project})
}

function isCodeWindow() {
  try { if (typeof f.isCode === 'function') return f.isCode() } catch (e) {}
  return String(f.fast?.currentWindow?.process || '').toLowerCase() === 'code'
}

function currentState() {
  if (!isCodeWindow()) return null
  const openStates = [...states.values()].filter(state => state.ws?.readyState === WebSocket.OPEN)
  const title = String(f.fast?.currentWindow?.title || '').toLowerCase()
  const titleMatches = openStates.filter(state => {
    const editor = state.message?.payload?.activeEditor
    return [editor?.project?.name, editor?.file?.name]
      .some(value => value && title.includes(String(value).toLowerCase()))
  })
  const candidates = titleMatches.length ? titleMatches : openStates
  return candidates.sort((a, b) => b.timestamp - a.timestamp)[0] || null
}

function currentEditor() {
  return currentState()?.message?.payload?.activeEditor || null
}

function isInstalled() {
  const roots = [
    process.env.VSCODE_EXTENSIONS,
    process.env.VSCODE_PORTABLE && path.join(process.env.VSCODE_PORTABLE, 'extensions'),
    process.env.USERPROFILE && path.join(process.env.USERPROFILE, '.vscode', 'extensions'),
    process.env.USERPROFILE && path.join(process.env.USERPROFILE, '.vscode-insiders', 'extensions'),
  ].filter(Boolean)
  try {
    for (const root of roots) {
      if (!fs.existsSync(root)) continue
      for (const item of fs.readdirSync(root, {withFileTypes: true})) {
        if (!item.isDirectory() || !item.name.toLowerCase().startsWith(`${vscodeBridgeExtensionId}.`)) continue
        const packagePath = path.join(root, item.name, 'package.json')
        if (!fs.existsSync(packagePath)) continue
        const manifest = JSON.parse(fs.readFileSync(packagePath, 'utf8'))
        if (`${manifest.publisher}.${manifest.name}`.toLowerCase() === vscodeBridgeExtensionId) return true
      }
    }
  } catch (e) {
  }
  return false
}

function currentCommandTarget(capability = 'copyResourcePath', requireProject = true) {
  const state = currentState()
  const stateClient = state?.ws
    ? [...clients.values()].find(client => client.ws === state.ws)
    : null
  const client = stateClient || getCurrentVsCodeBridgeClient()
  const source = state?.ws?.__vscodeBridgeSource || client?.source
  const project = state?.message?.payload?.activeEditor?.project
  const identityProjects = client?.identity?.projects
  const fallbackProject = Array.isArray(identityProjects) && identityProjects.length === 1
    ? identityProjects[0]
    : null
  const projectName = project?.name || source?.projectName || fallbackProject?.name
  const capabilities = client?.identity?.capabilities
  if (!source?.instanceId || requireProject && !projectName ||
    capability && (!Array.isArray(capabilities) || !capabilities.includes(capability))) return null
  return {
    projectName,
    client,
    project,
    options: {
      instanceId: source.instanceId,
      projectId: project?.projectId || source.projectId || fallbackProject?.projectId,
      projectBasePath: project?.basePath || source.projectBasePath || fallbackProject?.basePath,
    },
  }
}

function getCurrentVsCodeBridgeClient() {
  if (!isCodeWindow()) return null

  const state = currentState()
  const openClients = [...clients.values()]
    .filter(client => client.ws?.readyState === WebSocket.OPEN)
  if (state?.ws) {
    const stateClient = openClients.find(client => client.ws === state.ws)
    if (stateClient) return stateClient
  }

  const title = String(f.fast?.currentWindow?.title || '').toLowerCase()
  if (title) {
    const titleMatches = openClients.filter(client => {
      const source = client.source || {}
      const projects = [...(source.projects || []), ...(client.identity?.projects || [])]
      return [source.projectName, ...projects.map(project => project?.name)]
        .some(value => value && title.includes(String(value).toLowerCase()))
    })
    if (titleMatches.length === 1) return titleMatches[0]
  }

  return openClients.length === 1 ? openClients[0] : null
}

function getCurrentVsCodeBridgeLiveTarget() {
  const target = currentCommandTarget(null, false)
  if (!target?.client?.ws) return null
  return {...target, key: target.client.ws}
}

const vscodeBridgeLive = createBridgeLiveChecker({
  getTarget: getCurrentVsCodeBridgeLiveTarget,
  check: (target, timeoutMs) => sendToProjectAndWait(target.projectName, {
    type: 'command.ping',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false, timeoutMs}).then(result => result?.success === true),
})

/**
 * Check whether the editor bridge connection is live
 * @returns {Promise<boolean>} Whether the connection is live
 */
export function isVsCodeBridgeLive() {
  return vscodeBridgeLive.isLive()
}

function copySelectedResourcePath() {
  const target = currentCommandTarget('copyResourcePath')
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {
    type: 'command.copyResourcePath',
    payload: {},
  }, target.options)
}

function getCurrentSelectedText() {
  const target = currentCommandTarget('getSelectedText', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {
    type: 'command.getSelectedText',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
}

function deleteSelection(expectedText) {
  if (typeof expectedText !== 'string') return Promise.resolve(null)
  const target = currentCommandTarget('deleteSelection', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {
    type: 'command.deleteSelection',
    payload: {expectedText},
  }, {...target.options, client: target.client, project: target.project})
}

function input(text) {
  if (typeof text !== 'string') return Promise.resolve(null)
  const target = currentCommandTarget('input', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {
    type: 'command.input',
    payload: {text},
  }, {...target.options, client: target.client, project: target.project})
}

function home() {
  const target = currentCommandTarget('home', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {type: 'command.home'}, {...target.options, client: target.client, project: target.project})
}

function end() {
  const target = currentCommandTarget('end', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {type: 'command.end'}, {...target.options, client: target.client, project: target.project})
}

function direction(command, count) {
  const target = currentCommandTarget('direction', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {type: 'command.direction', payload: {command, count}}, {...target.options, client: target.client, project: target.project})
}

function inputTop(code) {
  if (typeof code !== 'string') return Promise.resolve(null)
  const target = currentCommandTarget('inputTop', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {type: 'command.inputTop', payload: {code}}, {...target.options, client: target.client, project: target.project})
}

function shiftDown(count = 1) {
  const target = currentCommandTarget('shiftDown', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {type: 'command.shiftDown', payload: {count}}, {...target.options, client: target.client, project: target.project})
}

function shiftUp(count = 1) {
  const target = currentCommandTarget('shiftUp', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {type: 'command.shiftUp', payload: {count}}, {...target.options, client: target.client, project: target.project})
}

function getCurrentInputable() {
  const target = currentCommandTarget('getInputable', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {
    type: 'command.getInputable',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false}).then(result => result?.success === true ? result.data === true : null)
}

function moveUpIfLastLine() {
  const target = currentCommandTarget('moveUpIfLastLine')
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName,
    {type: 'command.moveUpIfLastLine'}, target.options)
}

function getCurrentEditorFocused() {
  if (!isCodeWindow()) return Promise.resolve(false)
  return f.emit('isVsCodeEditorFocused', {}).then(result => result?.result === true)
}

function getCurrentContext() {
  const target = currentCommandTarget('getContext', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {
    type: 'command.getContext',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
}

function getCurrentObjectInfo() {
  const target = currentCommandTarget('getObjectInfo', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {
    type: 'command.getObjectInfo',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
}

function currentResource() {
  const state = currentState()
  const editor = state?.message?.payload?.activeEditor
  const activeResource = state?.message?.payload?.activeResource
  return {
    path: editor?.file?.path || activeResource?.path || null,
    project: editor?.project || activeResource?.project || null,
  }
}

function getCurrentProjectName() { return currentResource().project?.name || null }
function getCurrentFindTarget() {
  const resource = currentResource()
  if (resource.project?.name) return {projectName: resource.project.name, options: {}}
  if (!resource.path) return null

  const state = currentState()
  const client = (state?.ws && [...clients.values()].find(item => item.ws === state.ws)) || getCurrentVsCodeBridgeClient()
  const source = state?.ws?.__vscodeBridgeSource || client?.source
  const project = client?.identity?.projects?.[0]
  if (!source?.instanceId || !project?.name) return null
  return {
    projectName: project.name,
    options: {
      instanceId: source.instanceId,
      projectId: project.projectId,
      projectBasePath: project.basePath,
    },
  }
}
function getCurrentProjectBasePath() { return currentResource().project?.basePath || null }
function getCurrentFilePath() { return currentResource().path }
function getCurrentLine() { return currentEditor()?.caret?.lineNumber ?? null }

function getCurrentLineContent() {
  const target = currentCommandTarget('getCurrentLineContent', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {
    type: 'command.getCurrentLineContent',
    payload: {},
  }, {...target.options, client: target.client, project: target.project, includeTarget: false}).then(result => result?.success === true ? result.data ?? null : null)
}

/** Executes a VS Code command in the current IDE instance. */
function executeIdeCommand(commandId, ...args) {
  const target = currentCommandTarget('executeIdeCommand', false)
  if (!target) return Promise.resolve(null)
  return sendToProjectAndWait(target.projectName, {
    type: 'command.executeIdeCommand', payload: {commandId, args},
  }, {instanceId: target.options.instanceId, client: target.client, project: null, timeoutMs: 10_000})
}

/**
 * Handle a bridge connection closing
 * @param {Object} ws - WebSocket connection
 */
export function handleClose(ws) {
  vscodeBridgeLive.invalidate(ws)
  const instanceId = ws.__vscodeBridgeSource?.instanceId
  if (instanceId && clients.get(instanceId)?.ws === ws) clients.delete(instanceId)
  if (instanceId && states.get(instanceId)?.ws === ws) states.delete(instanceId)
  const processId = Number(ws.__vscodeBridgeIdentity?.processId)
  if (Number.isSafeInteger(processId) && inputStates.get(processId)?.connectionId === ws.__vscodeBridgeIdentity?.connectionId) {
    inputStates.delete(processId)
    const disconnectedState = {
      processId,
      connected: false,
      connectionId: ws.__vscodeBridgeIdentity?.connectionId,
    }
    Promise.resolve()
      .then(() => f.emit('setVsCodeInputable', disconnectedState))
      .catch(err => f.error(err))
  }
  for (const name of ws.__vscodeBridgeProjectNames || []) if (wsByProjectName.get(name) === ws) wsByProjectName.delete(name)
}

/** Fresh, pinned request for package preselection; never saves the editor. */
async function getCurrentVsCodePackageFile() {
  if (!(String(f.fast?.currentWindow?.process || '').toLowerCase() === 'code')) return null
  const key = packageWindowKey(f.fast?.currentWindow)
  const client = packageClient(clients, states, f.fast?.currentWindow, false)
  if (!client) return null
  const instanceId = client.source.instanceId
  const result = await sendToProjectAndWait(null, {
    type: 'command.getObjectInfo', target: {instanceId}, payload: {},
  }, {client, project: null, instanceId, responseSocket: client.ws, timeoutMs: 1200})
  if (key !== packageWindowKey(f.fast?.currentWindow) ||
      clients.get(instanceId)?.ws !== client.ws ||
      packageClient(clients, states, f.fast?.currentWindow, false)?.ws !== client.ws) return null
  return packageFile(result)
}

f.vscodeBridge = f.vscodeBridge || {}
Object.assign(f.vscodeBridge, {
  getCurrentPackageFile: getCurrentVsCodePackageFile,
  subscribe, unsubscribe, clients, wsByProjectName, getWs, findByProjectName,
  sendToProject, sendToProjectAndWait, copySelectedResourcePath, openFile, find, ctrlW, ctrlShiftW, shiftHome, home, end, direction, inputTop, shiftDown, shiftUp, moveUpIfLastLine, executeIdeCommand, deleteSelection, input,
  isInstalled,
  getInputStates: () => [...inputStates.values()],
  getCurrentProjectName, getCurrentFindTarget, getCurrentProjectBasePath, getCurrentFilePath,
  isLive: isVsCodeBridgeLive,
  getCurrentLine, getCurrentLineContent, getCurrentInputable, getCurrentContext, getCurrentObjectInfo, getCurrentSelectedText,
  isEditorFocused: getCurrentEditorFocused, getCurrentEditor: currentEditor,
})
f.socketBrowser = f.socketBrowser || {}
f.socketBrowser.subscribeVsCodeBridge = subscribe
f.socketBrowser.unsubscribeVsCodeBridge = unsubscribe
f.subscribeVsCodeBridge = subscribe



/**
 * Subscribe to editor bridge events
 * @param {string} type - Event type
 * @param {Function|Object} handler - Event handler
 * @param {Object} [options={}] - Optional settings
 * @returns {Function} An unsubscribe function
 */
export { subscribe as subscribeVsCodeBridge };
/**
 * Unsubscribe from editor bridge events
 * @param {string} type - Event type
 * @param {Object|Function} item - Subscription record or handler
 * @returns {void} No return value
 */
export { unsubscribe as unsubscribeVsCodeBridge };
/**
 * Get the bridge connection for the specified project
 * @param {string} projectName - Project name
 * @param {Object} [options={}] - Optional settings
 * @returns {*} The matching WebSocket connection, or null if no match exists
 */
export { getWs as getVsCodeBridgeWs };
/**
 * Find the bridge client and project matching the specified project name
 * @param {string} projectName - Project name
 * @param {Object} [options={}] - Optional settings
 * @returns {Object|null} The matching bridge client and project, or null if no match exists
 */
export { findByProjectName as findVsCodeBridgeByProjectName };
/**
 * Send a message to a bridge client
 * @param {string} projectName - Project name
 * @param {Object} message - Bridge message
 * @param {Object} [options={}] - Optional settings
 */
export { sendToProject as sendToVsCodeBridgeProject };
/**
 * Send a bridge request and wait for its response
 * @param {string} projectName - Project name
 * @param {Object} message - Bridge message
 * @param {Object} [options={}] - Optional settings
 * @returns {Promise<Object>} The bridge response
 */
export { sendToProjectAndWait as sendToVsCodeBridgeProjectAndWait };
/**
 * Copy the path of the resource selected in the editor
 * @returns {Promise<Object|null>} The bridge response, or null if unavailable
 */
export { copySelectedResourcePath as copySelectedVsCodeResourcePath };
/**
 * Check whether the editor bridge plugin is installed
 * @returns {boolean} Whether the bridge plugin is installed
 */
export { isInstalled as isVsCodeBridgeInstalled };
/**
 * Open a file through the editor bridge
 * @param {string} projectName - Project name
 * @param {string} filePath - File path
 * @param {number} line - Line number
 * @param {number} column - Column number
 * @param {Object} [options={}] - Optional settings
 * @returns {string} The outgoing navigation message ID
 */
export { openFile as openFileInVsCodeBridge };
/**
 * Find text through the editor bridge
 * @param {string} projectName - Project name
 * @param {string} query - Text to find
 * @param {Object} [options={}] - Optional settings
 * @returns {Promise<Object>} The bridge response
 */
export { find as findInVsCodeBridge };
/**
 * Get the current bridge project name
 * @returns {string|null} The current project name, or null if unavailable
 */
export { getCurrentProjectName as getCurrentVsCodeBridgeProjectName };
/**
 * Get the current bridge project root directory
 * @returns {string|null} The project root directory, or null if unavailable
 */
export { getCurrentProjectBasePath as getCurrentVsCodeBridgeProjectBasePath };
/**
 * Get the current bridge file path
 * @returns {string|null} The current file path, or null if unavailable
 */
export { getCurrentFilePath as getCurrentVsCodeBridgeFilePath };

/**
 * Get the current bridge's input availability
 * @returns {Promise<boolean|null>} Whether input is available, or null if unavailable
 */
export { getCurrentInputable as getCurrentVsCodeBridgeInputable };
/**
 * Get the current bridge line text
 * @returns {Promise<string|null>} Resolves to the current line's text, or null if unavailable
 */
export { getCurrentLineContent as getCurrentVsCodeBridgeLineContent };
/**
 * Get the current bridge's editing context
 * @returns {Promise<*>} The current editing context
 */
export { getCurrentContext as getCurrentVsCodeBridgeContext };
/**
 * Get the current bridge's object information
 * @returns {Promise<Object|null>} The current object information, or null if unavailable
 */
export { getCurrentObjectInfo as getCurrentVsCodeBridgeObjectInfo };
/**
 * Get the current bridge line number
 * @returns {number|null} The current line number, or null if unavailable
 */
export { getCurrentLine as getCurrentVsCodeBridgeLine };
/**
 * Get the current bridge's selected text
 * @returns {Promise<string|null>} The selected text, or null if unavailable
 */
export { getCurrentSelectedText as getCurrentVsCodeBridgeSelectedText };
