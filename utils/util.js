import * as fs from "fs";
import * as path from "path";
import * as util from "util";
import * as crypto from "crypto";
import * as uuid_ from "uuid";




/**
 * Recursively freeze an object
 * @param {Object|Array<*>} obj - Object to freeze
 * @returns {Readonly<Object>|ReadonlyArray<*>} Frozen object
 */
export function toConst(obj) {
  let propNames = Object.getOwnPropertyNames(obj)
  propNames.forEach(function (name) {
    let prop = obj[name]
    if (typeof prop === 'object' && prop !== null) {
      toConst(prop)
    }
  })
  return Object.freeze(obj)
}


// --------------------------------------------------------------
/**
 * Path separators
 */
const sepReg = /[\/\\]/g//eslint-disable-line
/**
 * Traverse a directory synchronously
 * @param {string} dir - Directory to traverse
 * @param {Object} [options={}] - Traversal options
 * @param {number} [options.deepness=0] - Recursion depth
 * @param {Function} [options.fileCallback] - File callback; return true to stop traversal
 * @param {Function} [options.dirCallback] - Directory callback; return true to stop traversal
 * @param {Array<RegExp|string>} [options.ignoreDirectoryRegexps=[]] - Directory exclusion rules
 * @param {Function} [options.isIgnoreDirCallback] - Callback deciding whether to skip a directory
 * @param {Function} [options.finishCallback] - Callback invoked when traversal finishes
 */
export function readDir(dir, options) {
  f.isLiveJs()
  let isDir = false
  try {
    isDir = isDirectory(dir)
  } catch (e) {
    // Directory cannot be accessed
    return
  }
  if (!isDir) {
    // Return if the path is not a directory
    return
  }
  let outermost = options && !options.isInited
  let options_ = options && options.isInited ? options : {
    deepness: 0,
    ignoreDirectoryRegexps: [],
    ...options,
    rootDir: dir,
    isInited: true,
    deepnessInitial: f.path.join(dir, '/').match(sepReg).length,
  }

  // Directory callback
  if (options && options.dirCallback) {

    if (dir !== options_.rootDir) {
      if (options.dirCallback(dir) === true) {
        options.deepness = -1 // Stop traversal
      }
    }
  }


  if (options_.isIgnoreDirCallback && options_.isIgnoreDirCallback({pathname: dir})) {
    return
  }
  let directory
  try {
    directory = fs.opendirSync(dir)
  } catch (e) {
    return
  }
  try {
    out:while (true) {
      let fileEntry = directory.readSync()
      if (!fileEntry) {
        break
      }
      
      f.isLiveJs()
      let file = fileEntry.name
      let pathname = path.join(dir, file)
      let isDir = false
      let canInDir = true
      try {
        isDir = fileEntry.isDirectory()
        // Preserve the existing behavior of following symlinked directories
        if (fileEntry.isSymbolicLink()) {
          isDir = isDirectory(pathname)
        }
      } catch (e) {
        // Directory cannot be accessed
        canInDir = false
        isDir = true
      }
      if (isDir && canInDir) {
        // Skip excluded directories
        if (options_.isIgnoreDirCallback && options_.isIgnoreDirCallback({pathname})) {
          continue
        }
        if (_.size(options_.ignoreDirectoryRegexps) > 0) {
          for (let i = 0; i < options_.ignoreDirectoryRegexps.length; i++) {
            const regexp = options_.ignoreDirectoryRegexps[i]
            if (_.isRegExp(regexp)) {
              if (regexp.test && regexp.test(file)) {
                continue out
              }
            } else if (_.isString(regexp)) {
              if (file === regexp) {
                continue out
              }
            }
          }
        }

        let isOverDeepness = pathname.match(sepReg).length - options_.deepnessInitial >= options_.deepness
        if (!isOverDeepness) {
          readDir(pathname, options_)
          if (options_.deepness === -1) {
            options.deepness = -1
            break
          }
        } else {
          if (pathname !== options_.rootDir) {
            if (_.isFunction(options.dirCallback) && options.dirCallback(pathname) === true) {
              options.deepness = -1 // Stop traversal
              break
            }
          }
        }
      } else {
        // File callback
        if (options && options.fileCallback) {
          if (options.fileCallback({parentPath: dir, filePath: pathname, fileName: file}) === true) {
            options.deepness = -1 // Stop traversal
            break
          }
        }
      }
    }
  } finally {
    directory.closeSync()
  }

  outermost && options_.finishCallback && options_.finishCallback()?.then()
}

/**
 * Traverse a directory asynchronously
 * @param {string} dir - Directory to traverse
 * @param {Object} [options={}] - Traversal options
 * @param {number} [options.deepness=0] - Recursion depth
 * @param {Function} [options.fileCallback] - Async file callback; return true to stop traversal
 * @param {Function} [options.dirCallback] - Async directory callback; return true to stop traversal
 * @param {Array<RegExp|string>} [options.ignoreDirectoryRegexps=[]] - Directory exclusion rules
 * @param {Function} [options.isIgnoreDirCallback] - Async callback deciding whether to skip a directory
 * @param {Function} [options.finishCallback] - Callback invoked when traversal finishes
 * @returns {Promise<void>} Resolves when traversal finishes
 */
export async function readDirAsync(dir, options) {
  f.isLiveJs()
  let isDir = false
  try {
    isDir = (await fs.promises.stat(dir)).isDirectory()
  } catch (e) {
    // Directory cannot be accessed
    return
  }
  if (!isDir) {
    // Return if the path is not a directory
    return
  }
  let outermost = options && !options.isInited
  let options_ = options && options.isInited ? options : {
    deepness: 0,
    ignoreDirectoryRegexps: [],
    ...options,
    rootDir: dir,
    isInited: true,
    deepnessInitial: f.path.join(dir, '/').match(sepReg).length,
  }

  // Directory callback
  if (options && options.dirCallback) {

    if (dir !== options_.rootDir) {
      if ((await options.dirCallback(dir)) === true) {
        options.deepness = -1 // Stop traversal
      }
      
    }
  }
  
  if (options_.isIgnoreDirCallback && (await options_.isIgnoreDirCallback({pathname: dir}))) {
    return
  }
  let directory
  try {
    directory = await fs.promises.opendir(dir)
  } catch (e) {
    return
  }
  try {
    out:for await (let fileEntry of directory) {
      f.isLiveJs()
      let file = fileEntry.name
      let pathname = path.join(dir, file)
      let isDir = false
      let canInDir = true
      try {
        isDir = fileEntry.isDirectory()
        // Preserve the existing behavior of following symlinked directories
        if (fileEntry.isSymbolicLink()) {
          isDir = (await fs.promises.stat(pathname)).isDirectory()
        }
      } catch (e) {
        // Directory cannot be accessed
        canInDir = false
        isDir = true
      }
      if (isDir && canInDir) {
        // Skip excluded directories
        if (options_.isIgnoreDirCallback && (await options_.isIgnoreDirCallback({pathname}))) {
          continue
        }
        if (_.size(options_.ignoreDirectoryRegexps) > 0) {
          for (let i = 0; i < options_.ignoreDirectoryRegexps.length; i++) {
            const regexp = options_.ignoreDirectoryRegexps[i]
            if (_.isRegExp(regexp)) {
              if (regexp.test && regexp.test(file)) {
                continue out
              }
            } else if (_.isString(regexp)) {
              if (file === regexp) {
                continue out
              }
            }
          }
        }
        
        let isOverDeepness = pathname.match(sepReg).length - options_.deepnessInitial >= options_.deepness
        if (!isOverDeepness) {
          await readDirAsync(pathname, options_) // --------------------------
          if (options_.deepness === -1) {
            options.deepness = -1
            break
          }
        } else {
          if (pathname !== options_.rootDir) {
            if (_.isFunction(options.dirCallback) && (await options.dirCallback(pathname)) === true) {
              options.deepness = -1 // Stop traversal
              break
            }


          }
        }
      } else {
        // File callback
        if (options && options.fileCallback) {
          if ((await options.fileCallback({parentPath: dir, filePath: pathname, fileName: file})) === true) {// ------------------
            options.deepness = -1 // Stop traversal
            break
          }
        }
      }
    }
  } finally {
    await directory.close().catch(() => {})
  }
  if (outermost && options_.finishCallback) await options_.finishCallback()
}

/**
 * Merge directory entries by case-insensitive relative path, retaining root order for ties.
 * @param {string[]} directories - Ordered library directories
 * @param {Object} options - Traversal depth and asynchronous file callback
 * @returns {Promise<void>} Resolves after the ordered callbacks finish
 */
export async function readOrderedDirsAsync(directories, options) {
  const files = []
  for (const directory of directories) {
    await readDirAsync(directory, {
      deepness: options.deepness ?? 0,
      fileCallback: entry => {
        files.push({...entry, relativePath: path.relative(directory, entry.filePath).toUpperCase()})
      },
    })
  }
  files.sort((left, right) => left.relativePath < right.relativePath ? -1 : left.relativePath > right.relativePath ? 1 : 0)
  for (const entry of files) {
    f.isLiveJs()
    if (await options.fileCallback(entry) === true) break
  }
}

/**
 * Check whether a path is a directory
 * @param {string} dirname - Path
 * @returns {boolean} Whether the path is a directory
 */
export function isDirectory(dirname) {
  return fs.existsSync(dirname) && fs.statSync(dirname).isDirectory()
}

/**
 * Remove matching quotes from both ends of a string
 * @param {*} str - Value to process
 * @returns {*} Value with matching quotes removed
 */
export function unQuotes(str) {
  var result = str
  if ((typeof str) === 'string' &&
    str.length > 1 &&
    ((str[0] === '\'' && str[str.length - 1] === '\'') ||
      (str[0] === '"' && str[str.length - 1] === '"') ||
      (str[0] === '`' && str[str.length - 1] === '`'))
  ) {
    result = str.substr(1, str.length - 2)
  }
  return result
}



/**
 * Compute the MD5 digest of a string
 * @param {string} str - Input text
 * @returns {string} Hexadecimal MD5 digest
 */
export function md5(str) {
  const md5 = crypto.createHash('md5')
  md5.update(str)
  return md5.digest('hex')
}



/**
 * Generate a UUID without hyphens
 * @returns {string} UUID
 */
export function uuid() {
  return `${uuid_.v1().replace(/-/g, '')}`;
}

const hash64 = Array.from('0123456789-abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJKLMNOPQRSTUVWXYZ')

/**
 * Generate a compact UUID
 * @returns {string} Compact UUID
 */
export function uuid64() {
  let uid = uuid_.v1().replace(/-/g, '') + '0'
  let uids = Array.from(uid)

  let bytes = []
  for (let i = 0; i < uids.length; i++) {
    bytes[i * 2] = parseInt(parseInt(uids[i], 16) / 4)
    bytes[i * 2 + 1] = parseInt(uids[i], 16) % 4
  }

  let uid64 = ''
  for (let i = 0; i < bytes.length / 3; i++) {
    uid64 += hash64[bytes[i * 3] * 16 + bytes[i * 3 + 1] * 4 + bytes[i * 3 + 2]]
  }

  return uid64
}

var hashChars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz~!@#$%^&*()<>{}[]?/\\|\'"`,.:;-_+='.split('')

/**
 * Generate a random identifier containing time information
 * @param {number} [len=10] - Minimum length
 * @returns {string} Random identifier
 */
export function uuidTimeRandom(len = 10) {
  let uuid = []

  let t = Date.now()
  while (t > 0) {
    uuid.push(hashChars[t % hashChars.length])
    t = parseInt(t / hashChars.length)
  }

  while (len > uuid.length) {
    uuid.push(hashChars[parseInt(Math.random() * hashChars.length)])
  }

  return uuid.join('')
}


const hashChars_ = '0123456789abcdefghijklmnopqrstuvwxyz'.split('')

/**
 * Generate a timestamp identifier with one-second resolution
 * @returns {string} Timestamp identifier
 */
export function getTimeId() {
  let uuid = []

  let t = parseInt(Date.now() / 1000)
  while (t > 0 && uuid.length < 5) {
    uuid.push(hashChars_[t % hashChars_.length])
    t = parseInt(t / hashChars_.length)
  }
  _.reverse(uuid)
  return '_' + uuid.join('')
}


/**
 * Retain the callbackify function interface
 * @param {Function} fn - Async function
 */
export function callbackify(fn) {
  }
/**
 * Retain the promisify function interface
 * @param {Function} fn - Callback-based function
 */
export function promisify(fn) {
  }
export * from "util";

/**
 * Check whether a value is an async function
 * @param {*} v - Value to check
 * @returns {boolean} Whether the value is an async function
 */
export function isAsyncFunction(v) {
    return util.types.isAsyncFunction(v)
  }
/**
 * Check whether a value is a Promise
 * @param {*} v - Value to check
 * @returns {boolean} Whether the value is a Promise
 */
export function isPromise(v) {
    return util.types.isPromise(v)
  }
/**
 * Check whether a value is a Date
 * @param {*} v - Value to check
 * @returns {boolean} Whether the value is a Date
 */
export function isDate(v) {
    return util.types.isDate(v)
  }
/**
 * Check whether a value is a Map
 * @param {*} v - Value to check
 * @returns {boolean} Whether the value is a Map
 */
export function isMap(v) {
    return util.types.isMap(v)
  }
/**
 * Check whether a value is a Set
 * @param {*} v - Value to check
 * @returns {boolean} Whether the value is a Set
 */
export function isSet(v) {
    return util.types.isSet(v)
  }
/**
 * Check whether a value is a regular expression
 * @param {*} v - Value to check
 * @returns {boolean} Whether the value is a regular expression
 */
export function isRegExp(v) {
    return util.types.isRegExp(v)
  }
/**
 * Check whether a value is a boxed Symbol object
 * @param {*} v - Value to check
 * @returns {boolean} Whether the value is a boxed Symbol object
 */
export function isSymbolObject(v) {
    return util.types.isSymbolObject(v)
  }













