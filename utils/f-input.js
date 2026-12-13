import * as fastMessage from './f-message.js'
import {To} from './channel.js'
import _ from 'lodash'
import {_stringify, toYamlSafeValue, yml, pyCallbacks as __state_pyCallbacks, processShowEvents, phone, reactiveMap, isPlainObject, createReactive, types, createDeepProxy, exe} from './f-state.js'

/**
 * Check whether the current foreground focus accepts text input.
 * @returns {Promise<boolean|undefined>} The Host result, if present.
 */
export async function isInputable() {
  return (await f.emit('isInputable', {}))?.result
}

/**
 * Enter a postfix and trigger IDE postfix completion
 * @param {string} argStr - Argument text already entered
 * @param {string} postfix - Postfix text to trigger
 * @returns {Promise<void>}
 */
export const inputPostfix = async function(argStr, postfix) {
  if(f.isFromFindChildName()) return
  
  let selectKey = 'PageUp'
  if(f.isVisualStudio()) {
    selectKey = 'down'
  } else if(postfix === 'let') {
    selectKey = ''
  }
  
  await f.ctrlV(argStr.trimEnd() + postfix.substr(0, postfix.length - 1))
  await f.scriptSync(`
    sleep 100
    ${postfix.substr(postfix.length - 1)}
    sleep ${/\.js\b/g.test(f.fast.currentWindow.title) ? 800 : 700}
    ${selectKey}
    sleep 100
    return
  `)
};

/**
 * Retain the candidate command registration interface
 * @param {object} options - Command configuration
 * @param {Function} options.run - Command execution function
 * @param {object} options.cmd - Command metadata
 */
export const addRun = ({run, cmd}) => {
};

/**
 * Retain the focus command registration interface
 * @param {Array<{name: string, run: Function}>} cmds - Focus command list
 * @returns {void}
 */
export const addFocusRuns = (cmds) => {
};

/**
 * Send text to the Fast clipboard channel
 * @param {string} text - Text to copy
 * @param {boolean} [isTrimEmptiyLine=false] - Whether to remove leading and trailing blank lines
 * @returns {void}
 */
export const copyText = function(text, isTrimEmptiyLine) {
  if(isTrimEmptiyLine) {
    text = _.replace(text, /^\s*\n/g, '')
    text = _.replace(text, /\n(\s|\n)*$/g, '')
    text = _.replace(text, /\r*$/g, '')
  }
  
  fastMessage.publishToFast(To.ListenCopyText, text)
};

/**
 * Copy files to the clipboard
 * @param {string[]} files File paths to copy
 * @returns {Promise<void>}
 */
export async function copyFiles(files) {
  await f.emit('copyFiles', {files})
};
/**
 * Convert a hexadecimal color to an RGB string
 * For example, colorRgb('#fff') returns RGB(255,255,255)
 * @param {string} sColor - Hexadecimal color
 * @returns {string} RGB string; returns the input with normalized case if its format is invalid
 */
export function colorRgb(sColor) {
  sColor = sColor.toLowerCase()
  // Regular expression for hexadecimal color values
  var reg = /^#([0-9a-fA-f]{3}|[0-9a-fA-f]{6})$/
  // If the color is hexadecimal
  if(sColor && reg.test(sColor)) {
    if(sColor.length === 4) {
      var sColorNew = '#'
      for(var i = 1; i < 4; i += 1) {
        sColorNew += sColor.slice(i, i + 1).concat(sColor.slice(i, i + 1))
      }
      sColor = sColorNew
    }
    // Process the six-digit color value
    var sColorChange = []
    for(let i = 1; i < 7; i += 2) {
      sColorChange.push(parseInt('0x' + sColor.slice(i, i + 2)))
    }
    return 'RGB(' + sColorChange.join(',') + ')'
  }
  return sColor
}

/**
 * Convert a hexadecimal color to a BGR tuple string
 * @param {string} hexColor - Hexadecimal color
 * @returns {string} BGR tuple string
 */
export function colorBgr(hexColor) {
  let hex = hexColor.replace('#', '')
  let rgb = f.colorRgb('#' + hex)
  let rgbs = _.split(_.replace(rgb, /(rgb|\(|\))/gi, ''), /\s*,\s*/g)
  let [r, g, b] = rgbs
  let bgrs = [b, g, r]
  
  return `(${_.join(bgrs, ', ')})`;
}

/**
 * Convert an RGB string to a hexadecimal color
 * For example, colorHex('rgb(255,255,255)') returns #ffffff
 * @param {string} color - RGB or hexadecimal color
 * @returns {string} Hexadecimal color; returns the original value if its format is invalid
 */
export function colorHex(color) {
  var that = color
  // Regular expression for hexadecimal color values
  var reg = /^#([0-9a-fA-f]{3}|[0-9a-fA-f]{6})$/
  // If the color is in RGB notation
  if(/^(rgb|RGB)/.test(that)) {
    var aColor = that.replace(/(?:\(|\)|rgb|RGB)*/g, '').split(',')
    var strHex = '#'
    for(let i = 0; i < aColor.length; i++) {
      var hex = Number(aColor[i]).toString(16)
      if(hex.length < 2) {
        hex = '0' + hex
      }
      strHex += hex
    }
    if(strHex.length !== 7) {
      strHex = that
    }
    return strHex
  } else if(reg.test(that)) {
    var aNum = that.replace(/#/, '').split('')
    if(aNum.length === 6) {
      return that
    } else if(aNum.length === 3) {
      var numHex = '#'
      for(let i = 0; i < aNum.length; i += 1) {
        numHex += (aNum[i] + aNum[i])
      }
      return numHex
    }
  }
  return that
}

const cbSymbol = Symbol()

export const pyCallbacks = __state_pyCallbacks;
