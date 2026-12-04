import {environmentDefaults} from './environment-defaults.js'
import runtimeDb from './db.js'
import _ from 'lodash'
import path from 'node:path'

/**
 * Restart the Fast main application
 * @param {{restartScript?: string}} [options] Existing feature-configured restart script
 * @returns {void}
 */
export function restart({restartScript = environmentDefaults().restartScript || ''} = {}) {
  if(!restartScript) throw new Error('Configure this feature restartScript setting before restarting Fast')
  if(typeof restartScript !== 'string' || !(path.isAbsolute(restartScript) || path.win32.isAbsolute(restartScript)) ||
    /["%!?\r\n<>|&^]/.test(restartScript) || !/\.(?:bat|cmd)$/i.test(restartScript)) {
    throw new TypeError('restartScript must be an absolute .bat or .cmd path without shell metacharacters')
  }
  if(!f.fs.existsSync(restartScript)) throw new Error('Configured restartScript does not exist')
  f.debounce('_a9etd', () => {
    f.cmd(`start "[autoClose]" "${restartScript}" --wait-for-exit`, async (err, outBuf) => {
      if (err) {
        f.error(err)
        return
      }
      try {
        await f.emit('exitForPublish', {})
      } catch (err) {
        f.error(err)
      }
    })
  }, {delay: 8000, leading: true})
}



/**
 * Send a message to the Fast UI
 * @param {*} msg - Message content
 * @param {boolean} [isError=true] - Whether to display as an error
 * @returns {void}
 */
export function showToast(msg, isError = true) {
    let fromFile = _.find(f.getFilesFromException(new Error()), (file, k) => {
      return f.isValidFileRowCol(file)
    })
    
    if(fromFile) {
      msg += `\n__from__${fromFile}__`
    }
  f.emit('showToast', {msg, isError, tid: _.now()}).then()
}



/**
 * Notify Fast that the JavaScript service is alive
 * @returns {void}
 */
export function isLiveJs() {
  f.throttle('_jlbb7', () => {
    f.emit?.('isLiveJs', {}).then()
  }, {delay: 3150})
}


/**
 * Display completion text or a hint
 * Words are used for completion; other text is displayed as a regular hint
 * @param {string} text - Text to process
 * @param {boolean} isError - Whether to display as an error
 */
export function tip(text, isError) {
  if(!/^[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(text) && !_.startsWith(text, ' ')) {
    text = ' ' + text
  }

  f.emit('tip', {text, isError, tid: _.now()}).then()
}

/**
 * Record the most recent run status
 * @param {string} text - Text to process
 * @returns {Promise<void>} Resolves when the operation completes
 */
export async function markLastRun(text) {
  await runtimeDb.hset('temp', 'lastRunJs', text)
}

/**
 * Get the screen color at the specified coordinates
 * @param {number} x - X coordinate
 * @param {number} y - Y coordinate
 * @returns {Promise<*>} Screen color returned by Fast
 */
export async function getColor(x, y) {
  // return {r, g, b}
  return await f.emit('getColor', {x, y})
}

/**
 * Save note content
 * @param {string} title - Title
 * @param {string} content - Content
 * @returns {Promise<void>} Resolves when the operation completes
 */
export async function saveNote(title, content) {
  await f.db.hset('●keyFastNote', title, content)
  await onChangedNote(title)
}


/**
 * Record that note content has changed
 * @param {string} key - Key name
 * @returns {Promise<void>} Resolves when the operation completes
 */
export async function onChangedNote(key) {
  let now = _.now()
  await f.db.set('updateTimeNote', now)
  await f.db.zadd('updateNoteTask', now, key)
}

/**
 * Generate a random string of hyphens to vary text
 * @returns {string} A string containing zero to nine hyphens
 */
export function getDiffStr() {
  return _.repeat('-', _.random(0, 9))
}

/**
 * Open a path in File Explorer
 * @param {string} path - Target path
 * @returns {Promise<*>} File Explorer activation result
 */
export async function openExplorer(path) {
  const result = await f.emit('bringExplorerToFront', {
    path,
    timeout: 3000,
  })
  
  return result
}
