import {fileURLToPath} from 'node:url'

/**
 * Normalize an editor file path or file URL and reject empty paths
 * @param {string} filePath - File path to normalize
 * @param {string} [callerName='editorBridge'] - Caller name used in error messages
 * @returns {string} The normalized file path
 */
export function normalizeEditorBridgePath(filePath, callerName = 'editorBridge') {
  if (filePath instanceof URL) return fileURLToPath(filePath)
  if (typeof filePath !== 'string' || !filePath.trim()) {
    throw new TypeError(`${callerName}: filePath must be a non-empty path`)
  }

  const value = filePath.trim()
  if (/^file:/i.test(value)) {
    try {
      return fileURLToPath(value)
    } catch (e) {
      throw new TypeError(`${callerName}: invalid file URL: ${value}`)
    }
  }
  return value
}

/**
 * Create editor navigation parameters containing a file path and optional line and column
 * @param {string} filePath - Target file path
 * @param {number} [line] - Target line number
 * @param {number} [column] - Target column number
 * @param {object} [options] - Navigation options
 * @returns {object} Editor bridge navigation parameters
 */
export function createNavigatePayload(filePath, line, column, options = {}) {
  const callerName = options.callerName || 'editorBridge.openFile'
  let normalizedPath = normalizeEditorBridgePath(filePath, callerName)
  const lineAndColumn = normalizedPath.match(/^(.*\S):(\d+):(\d+)$/)
  const lineOnly = lineAndColumn ? null : normalizedPath.match(/^(.*\S):(\d+)$/)

  if (lineAndColumn) {
    normalizedPath = lineAndColumn[1]
    if (line === undefined || line === null) line = Number(lineAndColumn[2])
    if (column === undefined || column === null) {
      column = Number(lineAndColumn[3])
    }
  } else if (lineOnly) {
    normalizedPath = lineOnly[1]
    if (line === undefined || line === null) line = Number(lineOnly[2])
  }

  const payload = {path: normalizedPath}
  if (line !== undefined && line !== null) payload.line = line
  if (column !== undefined && column !== null) payload.column = column
  if (line !== undefined && line !== null || column !== undefined && column !== null) {
    payload.coordinateBase = options.coordinateBase ?? 1
  }
  return payload
}










