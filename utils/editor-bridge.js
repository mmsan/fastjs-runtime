// Generic editor bridge entry point. The three existing plugin bridges are unchanged; this module only dispatches by the current window

import f from './f.js'
import path from 'node:path'
import {packageClient, packageFile} from './editor-package-target.js'

const entries = [
  {
    platform: 'idea',
    bridgeName: 'ideaFocusBridge',
    stateName: '__ideaFocusBridgeStates',
    processNames: new Set(['idea64', 'clion64']),
  },
  {
    platform: 'visualStudio',
    bridgeName: 'visualStudioBridge',
    stateName: '__visualStudioBridgeStates',
    processNames: new Set(['devenv']),
  },
  {
    platform: 'vscode',
    bridgeName: 'vscodeBridge',
    stateName: '__vscodeBridgeStates',
    processNames: new Set(['code']),
  },
]

function currentProcess() {
  return String(f.fast?.currentWindow?.process || '').toLowerCase()
}

function currentEntry(window) {
  const process = window ? String(window.process || '').toLowerCase() : currentProcess()
  return entries.find(entry => entry.processNames.has(process)) || null
}

function getBridge(entry) {
  return entry ? f[entry.bridgeName] : null
}

/**
 * Get the bridge object for the current foreground editor
 * @returns {object|null} The current foreground editor's bridge object, or null if unsupported
 */
export function getCurrentBridge() {
  return getBridge(currentEntry())
}

/**
 * Get the current editor's bridge name
 * @returns {string|null} The bridge name, or null if the current editor is unsupported
 */
export function getCurrentBridgeName() {
  return currentEntry()?.bridgeName || null
}

/**
 * Get the current editor's platform identifier
 * @returns {string|null} The platform identifier, or null if the current editor is unsupported
 */
export function getCurrentPlatform() {
  return currentEntry()?.platform || null
}

/**
 * Check whether the current window is a supported editor
 * @returns {boolean} Whether the current window is a supported editor
 */
export function isCurrentEditor() {
  return !!currentEntry()
}

/**
 * Call a method on the current editor bridge
 * @param {string} method - Bridge method name
 * @param {...*} args - Arguments passed to the bridge method
 * @returns {*} The bridge method's result, or null if the method is unavailable
 */
export function invokeCurrent(method, ...args) {
  const bridge = getCurrentBridge()
  if (!bridge || typeof bridge[method] !== 'function') return null
  return bridge[method](...args)
}

/**
 * Get the current editor's project name
 * @returns {string|null} The current editor's project name, or null if unavailable
 */
export function getCurrentProjectName() {
  return invokeCurrent('getCurrentProjectName')
}

/**
 * Get the current editor's project root directory
 * @returns {string|null} The current editor's project root directory, or null if unavailable
 */
export function getCurrentProjectBasePath() {
  return invokeCurrent('getCurrentProjectBasePath')
}

/**
 * Get the current editor's file path
 * @returns {string|null} The current editor's file path, or null if unavailable
 */
export function getCurrentFilePath() {
  return invokeCurrent('getCurrentFilePath') ||
    invokeCurrent('getCurrentEditor')?.file?.path ||
    f.fast?.currentWindow?.filePath || null
}

/**
 * Query the current editor's file path, falling back to the cache if the query fails
 * @returns {Promise<string|null>} The current editor's file path, or null if unavailable
 */
export async function getCurrentFilePathFresh() {
  try {
    const info = await invokeCurrent('getCurrentObjectInfo')
    return info?.file?.path || getCurrentFilePath()
  } catch {
    return getCurrentFilePath()
  }
}

/** Package hint only: ask the pinned current bridge, without cached-path fallback or saving. */
export async function getCurrentPackageFile() {
  const entry = currentEntry()
  const bridge = getBridge(entry)
  if (!entry || typeof bridge?.getCurrentPackageFile !== 'function') return null
  try {
    const file = await bridge.getCurrentPackageFile()
    return currentEntry() === entry ? file : null
  } catch { return null }
}

/** Reuse the current-window record; verify its live owner/state without querying editor content. */
export function getCurrentConfigurationFile(sourceWindow) {
  if (sourceWindow === null) return null
  const current = f.fast?.currentWindow
  const window = sourceWindow ? String(current?.hwnd) === sourceWindow.hwnd ? current : f.fast?.windows?.[sourceWindow.hwnd] : current
  const entry = currentEntry(window)
  if (!window || !entry || sourceWindow && (String(window.hwnd) !== sourceWindow.hwnd ||
    String(window.process || '').toLowerCase() !== sourceWindow.process)) return null
  const bridge = getBridge(entry), states = f[entry.stateName]
  if (!(bridge?.clients instanceof Map) || !(states instanceof Map)) return null
  const hwnd = String(window.hwnd)
  let client
  if (entry.platform === 'idea') {
    // The editor's window may have opened after the connection's initial window inventory.
    const matches = [...bridge.clients.values()].filter(candidate => {
      const state = states.get(candidate.source?.instanceId)
      return candidate.ws?.readyState === 1 && candidate.identity?.capabilities?.includes('state') &&
        state?.ws === candidate.ws && state.message?.payload?.activeEditor?.windowHandle === hwnd
    })
    if (matches.length > 1) return null
    client = matches[0]
  }
  client ??= packageClient(bridge.clients, states, window, entry.platform !== 'vscode', 'state')
  const state = client && states.get(client.source.instanceId)
  if (!state || state.ws !== client.ws) return null
  const editor = state.message?.payload?.activeEditor
  if (entry.platform === 'idea' && editor?.windowHandle !== undefined && editor.windowHandle !== hwnd) return null
  const file = packageFile({success:true,data:{file:editor?.file}})
  const recorded = window.filePath
  return file && typeof recorded === 'string' && path.win32.normalize(file).toLowerCase() === path.win32.normalize(recorded).toLowerCase() ? recorded : null
}

/**
 * Check whether the current editor is focused
 * @returns {Promise<boolean|null>} Resolves to whether the editor is focused, or null if unavailable
 */
export function isEditorFocused() {
  return Promise.resolve(invokeCurrent('isEditorFocused')).then(value => value === true || value === false ? value : null)
}

/**
 * Check whether the current editor bridge is live
 * @returns {Promise<boolean>} Whether the current editor bridge is live
 */
export function isLive() {
  return Promise.resolve(invokeCurrent('isLive')).then(value => value === true)
}

/**
 * Get the current editor's caret line number
 * @returns {number|null|Promise<number|null>} The caret line number, or null if unavailable
 */
export function getCurrentLine() {
  return invokeCurrent('getCurrentLine')
}

/**
 * Get the text of the current editor line
 * @returns {Promise<string|null>|null} The current line's text, or null if unavailable
 */
export function getCurrentLineContent() {
  return invokeCurrent('getCurrentLineContent')
}

/**
 * Get the current editor's input availability
 * @returns {Promise<boolean|null>|null} The bridge's input-availability result, or null if unavailable
 */
export function getCurrentInputable() {
  return invokeCurrent('getCurrentInputable')
}

/**
 * Get the current editor context
 * @returns {Promise<object|null>|null} The bridge's editing-context result, or null if unavailable
 */
export function getCurrentContext() {
  return invokeCurrent('getCurrentContext')
}

/**
 * Get the current editor's object information
 * @returns {Promise<object|null>|null} The bridge's object-information result, or null if unavailable
 */
export function getCurrentObjectInfo() {
  return invokeCurrent('getCurrentObjectInfo')
}

/**
 * Get the current editor's selected text
 * @returns {Promise<string|null>|null} The bridge's selected-text result, or null if unavailable
 */
export function getCurrentSelectedText() {
  return invokeCurrent('getCurrentSelectedText')
}

/**
 * Delete the current editor selection only if it exactly matches the expected text
 * @param {string} expectedText - Expected text; delete only if the selection matches it exactly
 * @returns {*} The bridge's deletion result
 */
export function deleteSelection(expectedText) {
  return invokeCurrent('deleteSelection', expectedText)
}

/**
 * Insert text at the current editor caret, replacing the selection if one exists
 * @param {string} text - Text to insert
 * @returns {*} The bridge's text-input result
 */
export function input(text) {
  return invokeCurrent('input', text)
}

/** Captures a native Input undo checkpoint when the current plugin supports it. */
export function beginInputUndo() {
  return invokeCurrent('beginInputUndo')
}

/** Restores the original editor state using its opaque, one-use checkpoint token. */
export function undoInput(token) {
  return invokeCurrent('undoInput', token)
}

/**
 * Get the current editor state object
 * @returns {object|null} The current editor state object, or null if unavailable
 */
export function getCurrentEditor() {
  return invokeCurrent('getCurrentEditor')
}

/**
 * Summarize the current editor and project information
 * @returns {object|null} The editor and project summary, or null if the current editor is unsupported
 */
export function getCurrentInfo() {
  const entry = currentEntry()
  if (!entry) return null

  const editor = getCurrentEditor()

  return {
    platform: entry.platform,
    bridgeName: entry.bridgeName,
    process: f.fast?.currentWindow?.process || '',
    projectName: getCurrentProjectName(),
    projectBasePath: getCurrentProjectBasePath(),
    filePath: getCurrentFilePath(),
    line: getCurrentLine(),
    selectedText: editor
      ? (editor.selection?.hasSelection ? editor.selection.text ?? null : '')
      : null,
    editor,
  }
}

/**
 * Copy the path of the resource selected in the current editor
 * @returns {*} The bridge's resource-path copy result
 */
export function copySelectedResourcePath() {
  return invokeCurrent('copySelectedResourcePath')
}

/**
 * Expand the selection to the syntax scope containing the current caret
 * @returns {*} The expand-selection command's result
 */
export function ctrlW() {
  return invokeCurrent('ctrlW')
}

export function ctrlShiftW() {
  return invokeCurrent('ctrlShiftW')
}

export function shiftHome() {
  return invokeCurrent('shiftHome')
}

export function home() {
  return invokeCurrent('home')
}

export function end() {
  return invokeCurrent('end')
}

export function direction(command, count) {
  return invokeCurrent('direction', command, count)
}

export function inputTop(code) {
  return invokeCurrent('inputTop', code)
}

export function shiftDown(count = 1) {
  return invokeCurrent('shiftDown', count)
}

export function shiftUp(count = 1) {
  return invokeCurrent('shiftUp', count)
}

export function moveUpIfLastLine() {
  return invokeCurrent('moveUpIfLastLine')
}

/**
 * Execute a built-in command registered in the current IDE.
 * @param {string} commandId - Command or Action ID
 * @param {...*} args - Optional platform-native arguments
 * @returns {*} The command's execution result
 */
export function executeIdeCommand(commandId, ...args) {
  return invokeCurrent('executeIdeCommand', commandId, ...args)
}

function currentProjectName(options = {}) {
  return options.projectName || getCurrentProjectName()
}

/**
 * Open a file in the current editor project
 * @param {string} [filePath] - Target file path
 * @param {number|object} [line] - Target line number, or an options object containing line and column numbers
 * @param {number} [column] - Target column number
 * @param {object} [options] - Project name and bridge-call options
 * @returns {*} The bridge's file-opening result, or null if the bridge or project is unavailable
 */
export function openFile(filePath, line, column, options = {}) {
  if (line && typeof line === 'object') {
    options = line
    line = options.line
    column = options.column
  }
  const bridge = getCurrentBridge()
  if (!bridge?.openFile) return null

  const projectName = currentProjectName(options)
  if (!projectName) return null
  const bridgeOptions = {...options}
  delete bridgeOptions.projectName
  return bridge.openFile(projectName, filePath, line, column, bridgeOptions)
}

/**
 * Find text in the current editor document
 * @param {string} query - Text to find
 * @param {object} [options] - Search and bridge-call options
 * @returns {*} The search result, or null if the bridge or project is unavailable
 */
export function find(query, options = {}) {
  const bridge = getCurrentBridge()
  if (!bridge?.find) return null

  if (getCurrentPlatform() === 'visualStudio' && !options.path && bridge.findCurrentDocument) {
    return Promise.resolve(bridge.findCurrentDocument(query, options)).then(result => {
      if (options.handledNotFound && result?.error?.code === 'NOT_FOUND') return {handled: true}
      return result?.success === false ? false : result
    })
  }

  const findTarget = bridge.getCurrentFindTarget?.()
  const projectName = currentProjectName(options) || findTarget?.projectName
  if (!projectName) return null
  const bridgeOptions = {...findTarget?.options, ...options}
  delete bridgeOptions.projectName
  return Promise.resolve(bridge.find(projectName, query, bridgeOptions)).then(result => {
    if (options.handledNotFound && result?.error?.code === 'NOT_FOUND') return {handled: true}
    return result?.success === false ? false : result
  })
}

/**
 * Send a message to the current editor project
 * @param {*} message - Project message
 * @param {object} [options] - Project name and bridge-call options
 * @returns {*} The bridge's send result, or null if the bridge or project is unavailable
 */
export function sendToCurrentProject(message, options = {}) {
  const bridge = getCurrentBridge()
  if (!bridge?.sendToProject) return null

  const projectName = currentProjectName(options)
  if (!projectName) return null
  const bridgeOptions = {...options}
  delete bridgeOptions.projectName
  return bridge.sendToProject(projectName, message, bridgeOptions)
}

/**
 * Subscribe to events across all editor bridges
 * @param {string|Function} [type] - Event type, or a function to use as the handler
 * @param {Function|object} [handler] - Event handler, or subscription options when the first argument is the handler
 * @param {object} [options] - Project name and bridge-call options
 * @returns {Function} A function that unsubscribes from all created subscriptions
 */
export function subscribe(type, handler, options = {}) {
  if (typeof type === 'function') {
    options = handler || {}
    handler = type
    type = '*'
  }

  const unsubscribers = []
  try {
    for (const entry of entries) {
      const bridge = getBridge(entry)
      if (typeof bridge?.subscribe !== 'function') continue
      unsubscribers.push(bridge.subscribe(type, handler, options))
    }
  } catch (error) {
    for (const unsubscribe of unsubscribers) unsubscribe?.()
    throw error
  }

  return () => {
    for (const unsubscribe of unsubscribers) unsubscribe?.()
  }
}




