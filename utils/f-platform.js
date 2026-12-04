import {environmentDefaults} from './environment-defaults.js'
import os from 'node:os'
import path from 'node:path'
import _ from 'lodash'

/**
 * Check whether a process is a supported browser
 * @param {string} [process] - Process name; defaults to the current window's process
 * @returns {boolean} Whether it is a supported browser
 */
export const isBrowser = function(process) {
  return ['chrome', 'msedge'].includes(process || f.fast.currentWindow.process)
}

/**
 * Check whether a process is Windows File Explorer
 * @param {string} [process] - Process name; defaults to the current window's process
 * @returns {boolean} Whether it is Windows File Explorer
 */
export function isExplorer(process) {
  return (process || f.fast.currentWindow.process) === 'explorer'
}

/**
 * Get the activation script for the current Conda environment
 * @param {{activationScript?: string}} [options] Optional feature-configured script path
 * @returns {string|undefined} Activation script path
 */
export const condaActivate = function({activationScript = environmentDefaults().activationScript || ''} = {}) {
  if(activationScript) {
    if(typeof activationScript !== 'string' || !(path.isAbsolute(activationScript) || path.win32.isAbsolute(activationScript))) {
      throw new TypeError('activationScript must be an absolute file path')
    }
    if(!f.fs.existsSync(activationScript)) throw new Error('Configured Conda activation script does not exist')
    return activationScript
  }
  const candidates = [
    process.env.CONDA_PREFIX && path.join(process.env.CONDA_PREFIX, 'Scripts', 'activate.bat'),
    'C:\\ProgramData\\Miniconda3\\Scripts\\activate.bat',
    path.join(process.env.ProgramData || 'C:\\ProgramData', 'Miniconda3', 'Scripts', 'activate.bat'),
    path.join(os.homedir(), 'miniconda3', 'Scripts', 'activate.bat'),
  ].filter(Boolean)
  const discovered = candidates.find(file => f.fs.existsSync(file))
  if(!discovered) return undefined
  return discovered
}

/**
 * Check whether the current window is an IntelliJ-family IDE
 * @returns {boolean} Whether it is an IntelliJ-family IDE
 */
export const isIdea64 = () => f.fast.currentWindow.process === 'idea64' || f.fast.currentWindow.process === 'clion64'

/**
 * Check whether the current window is VS Code
 * @returns {boolean} Whether it is VS Code
 */
export const isCode = () => f.fast.currentWindow.process === 'Code'

/**
 * Check whether the current window is Visual Studio
 * @returns {boolean} Whether it is Visual Studio
 */
export const isVisualStudio = () => f.fast.currentWindow.process === 'devenv'





/**
 * Check whether a path matches an entry in the given list, ignoring slash direction and case
 * @param {string} path Path to check
 * @param {string[]} paths Path list
 * @returns {boolean} Whether it matches
 */
export function pathIn(path, paths) {
  if (!path) return
  const normalize = path => path.replaceAll('\\', '/').toLowerCase()
  return paths.some(p => normalize(p) === normalize(path))
}
/**
 * Check whether the current window is a Fast development tool
 * @param {{additionalProjectRoots?: string[]}} [options] Extra feature-configured source roots
 * + vs
 * + idea
 * @returns {boolean}
 */
export function isEditFast({additionalProjectRoots = environmentDefaults().additionalProjectRoots || []} = {}) {
  if(!f.isEditCode()) return
  const roots = [...f.jsPaths, ...additionalProjectRoots].filter(root =>
    typeof root === 'string' && (path.isAbsolute(root) || path.win32.isAbsolute(root)))
  if (f.pathIn(f.fast.currentWindow.dir, roots)) return true
  const matcher = environmentDefaults().developmentWindowMatcher
  if (matcher) return matcher(f.fast.currentWindow, f.jsPaths)
  return f.jsPaths.some(v => f.fast.currentWindow.title.includes(f.path.basename(v) + ' '))
}

/**
 * Check whether the current editing context is JavaScript
 * @returns {boolean|string} True on a match; otherwise an empty string
 */
export function isJs() {
  return /\.(js|mjs|cjs|vue|html|wpy|ts)\b/g.test(f.fast.currentWindow.filePath || f.fast.currentWindow.title) || ''
}

/**
 * Check whether the current editing context is Java
 * @returns {boolean|string} True on a match; otherwise an empty string
 */
export function isJava() {
  return /\.java\b/g.test(f.fast.currentWindow.filePath || f.fast.currentWindow.title) || ''
}

/**
 * Check whether the current editing context is Go
 * @returns {boolean|string} True on a match; otherwise an empty string
 */
export function isGo() {
  return /\.go\b/g.test(f.fast.currentWindow.filePath || f.fast.currentWindow.title) || ''
}

/**
 * Check whether the current editing context is Rust
 * @returns {boolean|string} True on a match; otherwise an empty string
 */
export function isRs() {
  return /\.rs\b/g.test(f.fast.currentWindow.filePath || f.fast.currentWindow.title) || ''
}

/**
 * Check whether the current editing context is Shell
 * @returns {boolean|string} True on a match; otherwise an empty string
 */
export function isSh() {
  return /\.sh\b/g.test(f.fast.currentWindow.filePath || f.fast.currentWindow.title) || ''
}

/**
 * Check whether the current editing context is C#
 * @returns {boolean|string} True on a match; otherwise an empty string
 */
export function isCs() {
  return /\.cs\b/g.test(f.fast.currentWindow.filePath || f.fast.currentWindow.title) || f.fast.currentWindow.process == 'devenv' || ''
}

/**
 * Check whether the current editing context is C
 * @returns {boolean} Whether it is a C file
 */
export function isC() {
  return /\.[ch]\b/g.test(f.fast.currentWindow.filePath || f.fast.currentWindow.title)
}

/**
 * Check whether the current editing context is C++
 * @returns {boolean} Whether it is a C++ file
 */
export function isCpp() {
  return /\.cpp\b/g.test(f.fast.currentWindow.filePath || f.fast.currentWindow.title)
}

/**
 * Check whether the current editing context is Python
 * @returns {boolean|string} True on a match; otherwise an empty string
 */
export function isPy() {
  return /\.(py|ipynb)\b/g.test(f.fast.currentWindow.filePath || f.fast.currentWindow.title) || ''
}

/**
 * Check whether a Jupyter file is currently being edited
 * @returns {boolean|string} True on a match; otherwise an empty string
 */
export function isEditJupyter() {
  return /\.(ipynb)\b/g.test(f.fast.currentWindow.filePath || f.fast.currentWindow.title) || ''
}
