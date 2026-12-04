import {environmentDefaults} from './environment-defaults.js'
import {resolveApplicationExecutable} from './application-executable.js'
import {spawn as __editSpawn} from 'node:child_process'
import __dep_path from 'node:path'
import __dep_fs from 'fs-extra'
import * as util from './util.js'
import __dep_os from 'node:os'
import axios from 'axios'
import pluralize from 'pluralize'
import mime from 'mime'
import _ from 'lodash'
import {_stringify, toYamlSafeValue, yml, pyCallbacks, processShowEvents, phone, reactiveMap, isPlainObject, createReactive, types, createDeepProxy, exe} from './f-state.js'
import {dataRoot} from './runtime-paths.js'

/**
 * Download a file to the specified path
 * @param {*} url - Download URL
 * @param {string} path - Destination path
 * @returns {Promise<void>} Resolves when the operation finishes
 */
export const download = async function(url, path) {
  let res = await axios({
    method: 'GET',
    url,
    responseType: 'stream'
  })
  const stream = await import('node:stream')
  const finished = f.util.promisify(stream.finished)
  const writer = f.fs.createWriteStream(path)
  
  res.data.pipe(writer)
  await finished(writer)
};

/**
 * Get a file's MIME type
 * @param {string} file - File path
 * @returns {*} MIME type, or null if unknown
 */
export const getType = function(file) {
  return mime.getType(file);
};

/**
 * Convert a file to Base64 data
 * @param {string|Buffer} file - File path or image Buffer
 * @param {*} [type] - MIME type for a Buffer input
 * @returns {*} Base64 data URL
 */
export const fileToBase64 = function(file, type) {
  if(_.isBuffer(file) && type) {
    return 'data:' + type + ';base64,' + Buffer.from(file).toString('base64')
  }
  
  let data = __dep_fs.readFileSync(file)
  data = Buffer.from(data).toString('base64')
  
  return 'data:' + f.getType(file) + ';base64,' + data;
};

/**
 * Write a Base64 image data URL to a file
 * @param {string} str - Base64 image data URL
 * @param {string} path - Destination path
 * @returns {*} No return value
 */
export const base64ToFile = function(str, path) {
  if(!_.startsWith(str, 'data:image/')) return
  let base64Data = str.replace(/^data:image\/\w+;base64,/, '')
  let dataBuffer = Buffer.from(base64Data, 'base64')
  f.fs.writeFileSync(path, dataBuffer)
};

/**
 * Get the file size
 * @param {string} file - File path
 * @returns {*} File size in bytes
 */
export const fileSize = function(file) {
  let fileStat = __dep_fs.fstatSync(__dep_fs.openSync(file, 'r'))
  return fileStat.size
};

/**
 * Convert an English word to its plural form
 * @param {string} word - English word
 */
export const plural = pluralize.plural;

/**
 * Convert an English word to its singular form
 * @param {string} word - English word
 * @returns {*} Singular name, or undefined when invalid or unchanged
 */
export const singular = function(word) {
  word = _.trim(word)
  let w = pluralize.singular(word)
  if(_.includes(w, '.')) {
    w = _.replace(_.last(_.split(w, '.')), /^_+/g, '')
  }
  
  if(!/^[A-Za-z]+$/g.test(w)) {
    return
  }
  
  if(_.includes(f.keywords(), w)) {
    w = word[0]
    if(_.includes(f.keywords(), w)) {
      w = word.substring(0, 2)
    }
    return w
  }
  
  return [word, ''].includes(w) ? undefined : w
};

/**
 * Check whether an English word is plural
 * @param {string} word - English word
 * @returns {boolean} Whether the word is plural
 */
export const isPlural = pluralize.isPlural;

/**
 * Check whether an English word is singular
 * @param {string} word - English word
 * @returns {boolean} Whether the word is singular
 */
export const isSingular = pluralize.isSingular;

/**
 * Get the file suffix
 * @param {string} path - Destination path
 * @returns {*} File suffix without the dot, or undefined if absent
 */
export const getSuffix = function(path) {
  return path?.match(/\.([^.\\/:]+)(?=:\d+(?::\d+)?$|$)/)?.[1];
};

/**
 * Get the file extension
 * @param {string} path - Destination path
 * @returns {*} File extension without the dot, or undefined if absent
 */
export const getExtension = function(path) {
  return f.getSuffix(path);
};

/**
 * Join and normalize paths
 * @param {Array<*>} paths - Path
 * @returns {*} Joined and normalized path
 */
export const join = function(...paths) {
  return __dep_path.join(...paths);
};

/**
 * Compute a string hash
 * @param {string} str - Text to process
 * @returns {string} MD5 hash
 */
export const hash = function(str) {
  return util.md5(str);
};

const fPath = {
  /** Get the final path component
   * @param {string} path - Path
   * @returns {string} Final path component
   */
  basename(path) {
  },
  /** Get the parent directory of a path
   * @param {string} path - Path
   * @returns {string} Parent directory path
   */
  dirname(path) {
  },
  sep: __dep_path.sep,
  /** Normalize a path
   * @param {string} path - Path
   * @returns {string} Normalized path
   */
  normalize(path) {
  },
  ...__dep_path,
};

const fFs = {
  /** Read a file asynchronously
   * @param {string} path - File path
   * @param {Function} callback - Callback invoked when reading finishes
   */
  readFile(path, callback) {
  },
  /** Write a file synchronously
   * @param {string} path - File path
   * @param {*} data - Data to write
   */
  writeFileSync(path, data) {
  },
  /** Remove a file
   * @param {string} remove - File path
   */
  unlink(remove) {
  },
  /** Remove a directory
   * @param {string} remove - Directory path
   */
  rmdir(remove) {
  },
  /** Remove a file or directory
   * @param {string} path - Destination path
   * @param {Function} callback - Callback invoked when removal finishes
   */
  remove(path, callback) {
  },
  /** Rename a file or directory
   * @param {string} old - Original path
   * @param {string} path - New path
   */
  rename(old, path) {
  },
  /** Remove a file or directory synchronously
   * @param {string} path - Destination path
   */
  removeSync(path) {
  },
  /** Empty a directory synchronously
   * @param {string} path - Directory path
   */
  emptyDirSync(path) {
  },
  /** Ensure a file exists
   * @param {string} file - File path
   */
  ensureFileSync(file) {
  },
  /** Ensure a directory exists
   * @param {string} dir - Directory path
   */
  ensureDirSync(dir) {
  },
  /** Copy a file or directory
   * @param {string} src - Source path
   * @param {string} dest - Destination path
   * @param {Function} callback - Callback invoked when copying finishes
   */
  copy(src, dest, callback) {
  },
  ...__dep_fs,
  /** Check whether a path exists
   * @param {string} path - Path
   * @returns {boolean} Whether the path exists
   */
  existsSync(path) {
    if (!path) return
    return __dep_fs.existsSync(path);
  },
  /** Read a file synchronously
   * @param {string} path - File path
   * @param {Object|string} [options={encoding: 'utf8'}] - Read options or encoding
   * @returns {string|Buffer} File contents
   */
  readFileSync(path, options = {encoding: 'utf8'}) {
    return __dep_fs.readFileSync(path, options);
  },
  rm,
  mkdirSync,
  isDirectory,
  isFile,
  /** Check whether a file or directory is empty
   * @param {string} dir - File or directory path
   * @returns {boolean} Whether it is empty
   */
  isEmptySync(dir) {
    if(isFile(dir)) return _.size(__dep_fs.readFileSync(dir)) === 0;
    if(isDirectory(dir)) return _.size(__dep_fs.readdirSync(dir)) === 0;
    return true
  }
};

const fOs = {
  /** Get the system temporary directory
   * @returns {string} Temporary directory path
   */
  tmpdir() {
  },
  freemem: __dep_os.freemem,
  totalmem: __dep_os.totalmem,
  
  ...__dep_os,
};

/**
 * Get the source file of the current call
 * @returns {*} Source file path, or undefined if unavailable
 */
export const getFromFile = function(e = new Error()) {
  let fromFile
  let filesFromException = f.getFilesFromException(e)
  filesFromException.shift()
  fromFile = _.find(filesFromException, (file, k) => {
    return f.isValidFileRowCol(file);
  })
  if(!fromFile) {
    let stack = e.stack.toString()
    fromFile = _.find(filesFromException, (file, k) => {
      return !new RegExp(`\\.(info|log|show)\\s.*${_.escapeRegExp(file)}`, 'g').test(stack);
    })
  }
  return fromFile
};

/**
 * Get the temporary directory path
 * @returns {*} Temporary directory path
 */
export const tempDir = function() {
  if(f.fs.existsSync(f.__tempdir)) {
    return f.__tempdir;
  }
  
  const tmpDir = dataRoot || __dep_os.tmpdir()
  let __tempDir = __dep_path.join(tmpDir, dataRoot ? 'Temp' : 'FastGoTo')
  if(!f.fs.existsSync(__tempDir)) {
    f.fs.mkdirsSync(__tempDir)
  }
  return __tempDir
};

/**
 * Get the current working directory
 * @param {{workDirectory?: string}} [options] An explicit existing directory; omitted uses the application adapter or system desktop
 * @returns {*} Working directory path
 */
export const workDir = function({workDirectory} = {}) {
  if(workDirectory === undefined) {
    const resolve = environmentDefaults().resolveWorkDirectory
    return resolve ? resolve() : f.desktop || __dep_path.join(__dep_os.homedir(), 'Desktop')
  }
  if(workDirectory) {
    if(typeof workDirectory !== 'string' ||
      !(__dep_path.isAbsolute(workDirectory) || __dep_path.win32.isAbsolute(workDirectory))) {
      throw new TypeError('workDirectory must be an absolute directory path')
    }
    if(!f.fs.existsSync(workDirectory)) throw new Error('Configured workDirectory does not exist')
    return workDirectory
  }
  return f.desktop || __dep_path.join(__dep_os.homedir(), 'Desktop');
};

/** Returns standard editor locations when no local installation is available. */
function standardCodeExecutables() {
  return [
    process.env.LOCALAPPDATA && __dep_path.join(process.env.LOCALAPPDATA, 'Programs', 'Microsoft VS Code', 'Code.exe'),
    process.env.ProgramFiles && __dep_path.join(process.env.ProgramFiles, 'Microsoft VS Code', 'Code.exe'),
    process.env['ProgramFiles(x86)'] && __dep_path.join(process.env['ProgramFiles(x86)'], 'Microsoft VS Code', 'Code.exe'),
  ].filter(Boolean)
}

/** Environment overrides and standard locations never include a personal fallback. */
export const codeExePath = process.env.FAST_VSCODE_PATH ||
  standardCodeExecutables().find(file => __dep_fs.existsSync(file)) || ''

/** Resolve lazily while preserving the exported synchronous codeExePath compatibility value. */
export function getCodeExecutable(options = {}) {
  const configured = options.executable !== undefined ? options.executable :
    environmentDefaults().editorExecutable || globalThis.f?.codeExePath || codeExePath
  const shellSafe = options.shellSafe !== false
  if (shellSafe && /[%!]/.test(configured || '')) globalThis.f?.log?.('VS Code 路径包含命令展开字符（% 或 !），将尝试自动查找。', true)
  return resolveApplicationExecutable('vscode', configured, [], {shellSafe})
}

/**
 * Opens and focuses VS Code for a file or directory without a shell.
 * @param {string} targetPath File or directory to edit.
 * @param {boolean} [isNew=false] Open a new editor window.
 * @param {{executable?: string}} [options={}] Per-feature configured editor path.
 * @returns {Promise<void>} Resolves when the target editor window is focused.
 */
export function editWithCode(targetPath, isNew = false, options = {}) {
  if(typeof targetPath !== 'string' || !targetPath || targetPath.includes('\0')) throw new TypeError('A file or directory path is required')
  return getCodeExecutable({...options, shellSafe: false}).then(executable => {
    if(!executable) throw new Error('VS Code executable was not found. Set this feature editorExecutable setting or FAST_VSCODE_PATH.')
    const args = [...(isNew ? ['--new-window'] : []), '--', targetPath]
    const processName = __dep_path.basename(executable, __dep_path.extname(executable))
    const title = `^.*${_.escapeRegExp(__dep_path.basename(__dep_path.resolve(targetPath)))}.*$`
    return new Promise((resolve, reject) => {
      // A long-lived GUI must not be killed by execFile's output buffer limit.
      // windowsHide also hides the GUI window on Windows.
      const child = __editSpawn(executable, args, {detached: true, stdio: 'ignore'})
      child.once('error', reject)
      child.unref()
      child.once('spawn', () => {
        f.gotoProcess(processName, title, {sure: true, timeout: 5000}).then(focused => {
          if(focused) resolve()
          else reject(new Error('VS Code target window did not appear or could not be focused.'))
        }, reject)
      })
    })
  })
}

/**
 * Get the entry with the latest version under a path
 * @param {string} parentPath - Path
 * @param {string} [start] - Optional entry-name prefix
 * @returns {*} Latest-version entry path, or undefined if none is found
 */
export const getPathLastVersion = function(parentPath, start) {
  let path
  let ideaVersionNum = 0
  f.util.readDir(parentPath, {
    deepness: 0,
    dirCallback: (dirPath) => {
      let basename = f.path.basename(dirPath)
      if(start && !_.startsWith(basename, start)) return
      
      let name = _.last(_.split(dirPath, /[\\\/]/g))
      let regex = /(?<version>\d+(\.\d)*)/g
      let matchArr
      if(!path) {
        path = dirPath
      }
      while ((matchArr = regex.exec(name)) != null) {
        var version = matchArr.groups.version
        let arr = _.split(version, '.')
        _.reverse(arr)
        let num = 0
        for(let i = 0; i < arr.length; i++) {
          num += parseInt(arr[i]) * (1000 ** i)
        }
        
        if(num > ideaVersionNum) {
          ideaVersionNum = num
          path = dirPath
          break
        }
      }
    },
  })
  return path
};

/**
 * Create a directory, including missing parent directories
 * @param {string} path - Directory path to create
 * @returns {void}
 */
function mkdirSync(path) {
  if(!__dep_fs.existsSync(path)) {
    __dep_fs.mkdirsSync(f.path.join(path))
  }
}

/**
 * Empty a directory
 * @param {string} path - Directory path to empty
 * @param {boolean} [isIncludeRoot=true] - Whether to remove the root directory
 * @returns {void}
 */
function rm(path, isIncludeRoot = true) {
  if(__dep_fs.existsSync(path)) {
    __dep_fs.readdirSync(path).forEach(function(file) {
      var curPath = path + '/' + file
      if(__dep_fs.statSync(curPath).isDirectory()) { // recurse
        rm(curPath, true)
      } else { // delete file
        __dep_fs.unlinkSync(curPath)
      }
    })
    if(isIncludeRoot) {
      __dep_fs.rmdirSync(path)
    }
  }
}

/**
 * Check whether a path is a directory
 * @param {string} dirname - Path
 * @returns {boolean} Whether it is a directory
 */
function isDirectory(dirname) {
  return __dep_fs.existsSync(dirname) && __dep_fs.statSync(dirname).isDirectory();
}

/**
 * Check whether a path is a file
 * @param {string} filename - Path
 * @returns {boolean} Whether it is a file
 */
function isFile(filename) {
  return __dep_fs.existsSync(filename) && __dep_fs.statSync(filename).isFile();
}

export const path = fPath;

export const fs = fFs;

export const os = fOs;
