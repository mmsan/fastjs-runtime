import {withAliases} from './argument-names.js'
import _ from 'lodash'
import * as to from './to.js'
import {_stringify, toYamlSafeValue, yml as __state_yml, pyCallbacks, processShowEvents, phone, reactiveMap, isPlainObject, createReactive, types, createDeepProxy, exe} from './f-state.js'

/**
 * Check whether a string matches the supported UTC date-time syntax
 * @param {string} str - Text to check
 * @returns {boolean} Whether it matches the supported UTC date-time syntax
 */
export const isValidDateString = function(str) {
  if(typeof str !== 'string' || str.trim() === '') {
    return false
  }
  return /^[1-9]\d{3}-(0?[1-9]|1[0-2])-(((1|2)[0-9])|30|31|(0?[1-9]))T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?Z$/g.test(str);
};

/**
 * Convert date strings in an object in place
 * @param {object|Array} obj - Object to traverse
 * @returns {object|Array|undefined} Original object, or undefined for nonobjects, null, or Date instances
 */
export const convertDateStringsToDatesInPlace = function(obj) {
  if(obj === null || typeof obj !== 'object' || obj instanceof Date) {
    return
  }
  
  if(Array.isArray(obj)) {
    for(let i = 0; i < obj.length; i++) {
      const value = obj[i]
      if(f.isValidDateString(value)) {
        obj[i] = new Date(value)
      } else if(typeof value === 'object' && value !== null) {
        f.convertDateStringsToDatesInPlace(value)
      }
    }
  } else {
    for(const key in obj) {
      if(Object.prototype.hasOwnProperty.call(obj, key)) {
        const value = obj[key]
        if(f.isValidDateString(value)) {
          obj[key] = new Date(value)
        } else if(typeof value === 'object' && value !== null) {
          f.convertDateStringsToDatesInPlace(value)
        }
      }
    }
  }
  
  return obj
};

/**
 * Decode escaped code text
 * @param {string} code - Encoded text
 * @returns {string} Decoded text
 */
export const decode = function(code) {
  return f.encoder.decode(code);
};

/**
 * Replace the last match in a string
 * @param {string} str - Original text
 * @param {string|RegExp} pattern - String to match, or a global regular expression
 * @param {string} re - Replacement text
 * @returns {string} Text after replacement
 */
export const replaceLast = function(str, pattern, re) {
  if(!_.isRegExp(pattern)) {
    pattern = new RegExp(_.escapeRegExp(pattern), 'g')
  }
  let regex = pattern
  let ss = _.split(str, regex)
  regex.lastIndex = 0
  let ms = []
  let matchArr
  while ((matchArr = regex.exec(str)) != null) {
    ms.push(matchArr[0])
  }
  let r = str
  if(_.size(ms) > 0) {
    ms[_.size(ms) - 1] = re
    
    r = _.chain(ss).zip(ms).flattenDeep().compact().join('').value()
  }
  return r
};

/**
 * Parse YAML text
 * @param {string} text - YAML text
 * @returns {*} Parsed result
 */
export const parseYml = text => __state_yml.parse(text);

const stringSimilarity = (await import('string-similarity')).default

/**
 * Compute similarity between text and a keyword
 * @param {string} str - Text to compare
 * @param {string} key - Keyword
 * @param {boolean} [isStrict=false] - Whether to compare strictly
 * @returns {number} Similarity
 */
export const similarity = function(str, key, isStrict) {
  let str_ = str
  if(!isStrict && !/[_-]/g.test(key)) {
    str = _.camelCase(str)
  }
  if(!/[A-Z]+/g.test(key)) {
    str = _.toLower(str)
    key = _.toLower(key)
  }
  let r = stringSimilarity.compareTwoStrings(str, key)
  if(str_ === key) {
    r += 0.5
  } else if(str === key) {
    r += 0.4
  } else if(_.startsWith(str, key)) {
    r += 0.31
  } else {
    let n = _.size(key) - _.size(str_)
    if(n > 0) {
      r -= 0.03 * n
    }
  }
  return r
};

/**
 * Check whether a value is null or undefined
 * @param {*} obj - Value to check
 * @returns {boolean} Whether it is null or undefined
 */
export function isNullOrUndefined(obj) {
  return typeof obj === 'undefined' || obj === null
}

/**
 * Apply editor indentation and input markers to text
 * Number of leading spaces in str:
 *    0: Automatic indentation
 *    1: No indentation
 *    n: Number of indentation spaces
 * @param {string} str - Input text
 * @returns {string} Formatted text
 */
export function formatInputText(str) {
  // Leading spaces (spaces before the content about to be inserted)
  if(!str.match) {
    f.error(`${f.tLong({en: "Automatic input content is not a string", "zh-CN": "自动输入内容不是字符串", "zh-TW": "自動輸入內容不是字串", es: "El contenido de entrada automática no es una cadena", ja: "自動入力の内容が文字列ではありません", de: "Der automatisch eingegebene Inhalt ist keine Zeichenfolge", fr: "Le contenu saisi automatiquement n’est pas une chaîne", ko: "자동 입력 내용이 문자열이 아닙니다"})}: ${str}`, true)
  }
  
  let startSpaces = str.match(/^ */)[0]
  
  if(!startSpaces) { // Automatic indentation
    startSpaces = f.inputBeginSpaces
  } else if(startSpaces === ' ') { // No indentation
    startSpaces = ''
  }
  
  let indent = ''
  
  let indentMatchs = str.match(/(?<=\s*\n)[ 　]*/)
  if(indentMatchs) {
    indent = indentMatchs[0]
  }
  
  // Indentation
  str = f.handleIndent(str)
  
  // _(_a+b_)_. ➞ (a+b).
  str = _.replace(str, /_\(_.*?_\)_(?=(?<dot>\s*\.)?)/g, (v, ...other) => {
    let {dot} = _.last(other) || {}
    v = v.replace('_(_', dot ? '(' : '')
    v = v.replace('_)_', dot ? ')' : '')
    return v
  })
  
  let indentRegex = new RegExp(`(?<=\\n)${indent}`, 'g')
  
  let str3 = str.replace(/\n/g, '\n' + startSpaces) // Add
    // Insert actual indentation
    .replace(indentRegex, '') // Remove source indentation
    .replace(/\n[ 　]*/, '') // First newline ✖
    .trimStart()
    .replace(/\n\s*$/, '') //
  
  // clipboard-cmd automatically preserves the trailing newline
  let isFromClipboard = false
  let _e = new Error()
  isFromClipboard = /[\/\\]clipboard-cmd[\/\\.]/g.test(_e.stack.toString())
  if(isFromClipboard && f.isEndWrap) {
    str3 += '\n'
  }
  
  // Remove f. when editing f.py
  if(f.fDot) {
    if(/.*\bf\.py\b.*/.test(f.fast.currentWindow.title)) {
      str3 = str3.replace(/\bf\./g, '')
    }
  }
  
  return startSpaces + str3
}

/**
 * Deep-copy an object or array
 * @param {*} obj - Value to copy
 * @returns {*} Deep copy
 */
export function clone(obj) {
  var ret, isArr
  if((isArr = (obj instanceof Array)) || obj instanceof Object) {
    ret = isArr ? [] : {}
    for(var key in obj) {
      if(obj[key] instanceof Array || obj[key] instanceof Object) {
        ret[key] = clone(obj[key])
      } else {
        ret[key] = obj[key]
      }
    }
  }
  
  return ret
}

/**
 * Encode a string fragment and wrap it in an encoding placeholder
 * @param {string} e - String fragment to encode
 * @returns {string} Encoded fragment wrapped in zzzStart and zzzEnd
 */
export function replaceEncode(e) {
  return 'zzzStart' + f.encoder.encodeToken(e) + 'zzzEnd';
}

/**
 * Encode quoted text, brackets, and regular expressions as temporary placeholders
 * Quotes, parentheses, square brackets, braces, and regular expressions
 * Quoted text is preserved inside an alphanumeric placeholder
 * @param {string} str - Text to encode
 * @returns {string} Encoded text
 */
export function encoderString(str) {
  if(_.isNil(str)) return
  str = encoderStringQuotation(str)
  while (true) {
    let str_ = str.replace(/(\([^()]*?\)|\[[^\[\]]*?\]|\{[^{}]*?\}|<[^<>]*?>|\bawait\s+)/g, replaceEncode)
    if(str_ !== str) {
      str = str_
      continue
    }
    break
  }
  return str
}

/**
 * Encode quoted content in a string
 * @param {string} str - Text to encode
 * @returns {string} Encoded text
 */
export function encoderStringQuotation(str) {
  if(_.isNil(str) || !_.isString(str)) return
  if(f.isCs()) {
    str = str.replace(/[$@]{0,2}".*?(?<![\\"])"(?!")/g, replaceEncode)
    str = str.replace(/(?<r>['`])(?:(?=(?<rr>\\?))\k<rr>.)*?\k<r>/g, replaceEncode)
  } else if(f.isPy()) {
    str = str.replace(/[rf]?(?<r>['"])(?:(?=(?<rr>\\?))\k<rr>.)*?\k<r>/g, replaceEncode)
  } else {
    str = str.replace(/(?<r>['"`])(?:(?=(?<rr>\\?))\k<rr>.)*?\k<r>/g, replaceEncode)
  }
  if(f.isJs()) {
    // str = str.replace(/\/.+?(?<!\\)\/[guim]+/g, replaceEncode)
    str = str.replace(/\/(?:\[(?:\\.|[^\]\\])*\]|\\.|[^/\\[])+\/[gimsuy]*/g, replaceEncode)
    // str = str.replace(/\/.+?(?<!\\)\//g, replaceEncode)
  }
  return str
}

/**
 * Restore temporary placeholders to their original string fragments
 * Nested placeholders are restored recursively
 * @param {string} str - Text containing temporary placeholders
 * @returns {string} Restored text
 */
export function decoderString(str) {
  if(_.isNil(str)) return
  
  return str.replace(/zzzStart.+?zzzEnd/g, (e) => {
    const original = e
    e = _.replace(e, /(zzzStart|zzzEnd)/g, '')
    let re = f.encoder.decodeToken(e)
    if(re === undefined) return original
    
    if(_.includes(re, 'zzzStart')) {
      re = decoderString(re)
    }
    
    return re
  });
}

/**
 * Check whether parentheses or square brackets are balanced
 * @param e
 * @returns {boolean|Promise|*|Promise<Response | undefined>|RegExpMatchArray}
 */
function isFull(e) {
  let count = _.countBy(e)
  return count['('] === count[')'] && count['['] === count[']']
}

function getLastExpression_(e, re) {
  if(isFull(e)) {
    let lastIndex = _.findLastIndex(e, char => ')]'.includes(char))
    if(lastIndex === -1 || e.lastIndexOf(',') <= lastIndex) {
      let e_ = replaceBrackets(e)
      if(e_.includes(',')) {
        let index = e_.lastIndexOf(',')
        re.lastExpression = e.substr(index + 1).trim()
      } else {
        e = e.trim()
        if(['`'].includes(e)) {
          return
        }
        re.lastExpression = e
      }
    }
  } else {
    let index = _.findIndex(e, char => '(['.includes(char))
    if(index !== -1) {
      getLastExpression_(e.substr(index + 1), re)
    }
  }
}

let prefix = '__kwc__'

const keyWords = {
  '?.': _.uniqueId(prefix),
  '->': _.uniqueId(prefix),
  '::': _.uniqueId(prefix),
  'new ': _.uniqueId(prefix),
  // Single-character handling below --------------------------------------------------------
}

const keyWordsC = {
  '->': _.uniqueId(prefix),
  // Single-character handling below --------------------------------------------------------
}

const keyWordsShell = {
  '/': _.uniqueId(prefix),
  // Single-character handling below --------------------------------------------------------
}

const keyWordsComp = {
  '===': _.uniqueId(prefix),
  '!==': _.uniqueId(prefix),
  '==': _.uniqueId(prefix),
  '!=': _.uniqueId(prefix),
  '>=': _.uniqueId(prefix),
  '>': _.uniqueId(prefix),
  '<=': _.uniqueId(prefix),
  '<': _.uniqueId(prefix),
  'await,': _.uniqueId(prefix),
  
  // Single-character handling below --------------------------------------------------------
}

/**
 * Extract the last expression from the argument text
 * @param {string} argStr - Argument text
 * @returns {object} Last expression and the remaining argument text
 */
export function getLastExpression(argStr) {
  let re = withAliases({lastExpression: '', surplusNoLastExpression: argStr}, {beforeLastExpression: 'surplusNoLastExpression'})
  if(!argStr) {
    return re
  }
  let argStrOld = argStr
  if(typeof argStr !== 'string') {
    console.warn('argStr参数不是字符串:')
    console.warn(argStr)
    return re
  }
  
  argStr = encoderString(argStr)
  let surplus = ''
  let ss = _.split(argStr, /\breturn\s+/g)
  if(_.size(ss) > 1) {
    surplus = ss[0] + 'return '
    if(ss.size > 2) {
      surplus = _.chain(ss).take(_.size(ss) - 1).join('return ').value()
    }
    argStr = _.last(ss)
    re.surplusNoLastExpression = ''
  }
  // Two commas or two or more spaces separate the text; the preceding part is excluded from argument extraction
  let arr = _.split(_.trim(argStr), /(,\s*,|\s{2,})/)
  if(_.size(arr) === 3) {
    surplus += _.first(arr) + (_.includes(arr[1], ',') ? ',' : arr[1])
    surplus = _.trimEnd(surplus)
    argStr = _.last(arr)
    re.surplusNoLastExpression = argStr
  }
  
  // python if elif
  if(f.isPy()) {
    let arr = _.split(argStr, /if\s+/)
    if(_.size(arr) === 2) {
      surplus = _.first(arr) + 'if'
      argStr = _.last(arr)
      re.surplusNoLastExpression = ''
    }
  }
  
  
  if(f.isC()) {
    for(let [k, v] of Object.entries(keyWordsC || {})) {
      keyWords[k] = v
    }
  } else {
    for(let [k, v] of Object.entries(keyWordsC || {})) {
      _.unset(keyWords, k)
    }
  }
  
  let keyWords_ = keyWords
  
  
  if(f.isSh()) keyWords_ = keyWordsShell
  for(let [k, v] of Object.entries(keyWords_)) {
    let startB = /^[A-Za-z]+/g.test(k) ? '\\b' : ''
    let endB = /[A-Za-z]$/g.test(k) ? '\\b' : ''
    let reg = new RegExp(`\\s*${startB}${_.escapeRegExp(k)}${endB}\\s*`, 'g')
    argStr = _.replace(argStr, reg, v)
  }
  
  // [a==b.xxx]  ➞ lastExpression=b
  // [a==b. xxx] ➞ lastExpression=a==b
  if(f.startsWithSpace) {
    for(let [k, v] of Object.entries(keyWordsComp)) {
      let reg = new RegExp(`\\s*\\b${_.escapeRegExp(k)}\\b\\s*`, 'g')
      argStr = _.replace(argStr, reg, v)
    }
  }
  
  let regx
  let canRef = f.isC() || f.isRs() // &name
  
  
  // [a+b.xxx]  ➞ lastExpression=b
  // [a+b. xxx] ➞ lastExpression=a+b
  if(!f.startsWithSpace) { // Last variable
    // -1
    if(!re.lastExpression) {
      regx = /(?<=([^$a-zA-Z0-9\u4e00-\u9fa5_~\s\. ]|^))\s*-\d+[$a-zA-Z0-9\u4e00-\u9fa5_~'"`\.]*$/
      let e = _.first(argStrOld.match(regx) || [])
      if(e) {
        getLastExpression_(e, re)
      }
    }
    if(!re.lastExpression) {
      regx = /(?<=[^$a-zA-Z0-9\u4e00-\u9fa5_~\.'"`]?)[$a-zA-Z0-9\u4e00-\u9fa5_~\.'"`]*$/
      if(canRef) {
        regx = /(?<=[^$a-zA-Z0-9\u4e00-\u9fa5_~\.'"`]?)&?[$a-zA-Z0-9\u4e00-\u9fa5_~\.'"`]*$/
      }
      argStr.match(regx).forEach((e) => {
        if(!e) return
        if(f.isJs()) {
          e = _.replace(e, /^\.\.\./g, '')
        }
        getLastExpression_(e, re)
      })
    }
  }
  
  function getLastOperation(str) {
    if(!re.lastExpression) {
      regx = /(?<=[^$a-zA-Z0-9\u4e00-\u9fa5_~'"`\s\.\[\]\(\)+\-*\/]?)[$a-zA-Z0-9\u4e00-\u9fa5_~'"`\s,\.+\-*\/]*$/
      if(canRef) {
        regx = /(?<=[^$a-zA-Z0-9\u4e00-\u9fa5_~'"`\s\.\[\]\(\)+\-*\/|&]?)&?[$a-zA-Z0-9\u4e00-\u9fa5_~'"`\s,\.+\-*\/|&]*$/
      }
      str.match(regx).forEach((e) => {
        if(!e) return
        getLastExpression_(e, re)
      })
    }
  }
  
  // With both logical and arithmetic operations, use a double space to match both
  if(!re.lastExpression && !f.startsWithDoubleSpace) {
    let a = _.last(_.split(argStr, /(&&|\|\||\band |\bor )/g))
    getLastOperation(a)
    if(/^[a-zA-Z$0-9_.]*$/g.test(re.lastExpression)) {
      re.lastExpression = null
    }
  }
  getLastOperation(argStr)
  
  if(!re.lastExpression) {
    regx = /(?<=[^$a-zA-Z0-9\u4e00-\u9fa5_~'"`\s\.]?)[$a-zA-Z0-9\u4e00-\u9fa5_~'"`\s\.]*$/
    if(canRef) {
      regx = /(?<=[^$a-zA-Z0-9\u4e00-\u9fa5_~'"`\s\.]?)&?[$a-zA-Z0-9\u4e00-\u9fa5_~'"`\s\.]*$/
    }
    argStr.match(regx).forEach((e) => {
      if(!e) return
      getLastExpression_(e, re)
    })
  }
  
  if(re.lastExpression) {
    if(re.lastExpression.startsWith('return ')) {
      re.lastExpression = re.lastExpression.replace('return ', '')
    } else if(/\bof\b/g.test(re.lastExpression)) {
      re.lastExpression = _.last(_.split(re.lastExpression, /\bof\b/g))
      re.lastExpression = _.trimStart(re.lastExpression)
    } else if(/\bin\b/g.test(re.lastExpression)) {
      re.lastExpression = _.last(_.split(re.lastExpression, /\bin\b/g))
      re.lastExpression = _.trimStart(re.lastExpression)
    }
    
    
    re.surplusNoLastExpression = argStr.replace(new RegExp(_.escapeRegExp(re.lastExpression) + '\\s*$'), '')
    
    for(let [k, v] of Object.entries(keyWords_)) {
      let reg = new RegExp(_.escapeRegExp(v), 'g')
      re.lastExpression = _.replace(re.lastExpression, reg, k)
      re.surplusNoLastExpression = _.replace(re.surplusNoLastExpression, reg, k)
    }
    
    if(f.startsWithSpace) {
      for(let [k, v] of Object.entries(keyWordsComp)) {
        let reg = new RegExp(_.escapeRegExp(v), 'g')
        re.lastExpression = _.replace(re.lastExpression, reg, ` ${k} `)
        re.surplusNoLastExpression = _.replace(re.surplusNoLastExpression, reg, ` ${k} `)
      }
      
      // a+b ➞ _(_a+b_)_
      f.startsWithSpace = false
      let r = getLastExpression(...arguments)
      if(r.lastExpression !== re.lastExpression) {
        re.lastExpression = `_(_${re.lastExpression}_)_`
      }
      f.startsWithSpace = true
    }
  }
  
  if(surplus) {
    if(!_.endsWith(surplus, ' ')) surplus += ' '
    re.surplusNoLastExpression = surplus + re.surplusNoLastExpression
  }
  
  
  // (-2 ➞ lastExpression=-2
  if(re.lastExpression && /(\r?\n\s*|^\s*|\p{P})-$/gu.test(re.surplusNoLastExpression)) {
    re.lastExpression = '-' + re.lastExpression
    re.surplusNoLastExpression = re.surplusNoLastExpression.substring(0, _.size(re.surplusNoLastExpression) - 1)
  }
  
  // Replace backtick-delimited content
  re.lastExpression = decoderString(re.lastExpression)
  re.surplusNoLastExpression = decoderString(re.surplusNoLastExpression)
  
  if(_.startsWith(re.lastExpression, '"')) {
    let arr = re.lastExpression.split('"')
    if(_.size(arr) === 2) {
      re.lastExpression = re.lastExpression.substr(1)
      re.surplusNoLastExpression += '"'
    }
  } else if(_.startsWith(re.lastExpression, '\'')) {
    let arr = re.lastExpression.split('\'')
    if(_.size(arr) === 2) {
      re.lastExpression = re.lastExpression.substr(1)
      re.surplusNoLastExpression += '\''
    }
  }
  if(_.includes(re.lastExpression, ' ') &&
    /^([a-zA-Z$_][a-zA-Z$\d_]*\s*){2,}$/g.test(re.lastExpression)) {
    let ss = _.split(re.lastExpression, /\s+/g)
    re.lastExpression = ss.pop()
    re.surplusNoLastExpression += _.join(ss, ' ')
  }
  
  
  return re
}

function replaceBrackets(str) {
  let str_ = str.replace(/((\([^(]*?\))|(\[[^\[]*?\]))/g, e => _.chain(e).toArray().fill('x').join('').value())
  if(/((\([^(]*?\))|(\[[^\[]*?\]))/g.test(str_)) {
    return replaceBrackets(str_)
  }
  return str_
}

function getFirstExpression_(e, re) {
  if(isFull(e)) {
    let lastIndex = _.findLastIndex(e, char => ')]'.includes(char))
    if(e.lastIndexOf(',') <= lastIndex) {
      let e_ = replaceBrackets(e)
      if(e_.includes(',')) {
        let index = e_.indexOf(',')
        re.expression = e.substr(0, index).trim()
      } else {
        re.expression = e.trim()
      }
    } else {
      if(lastIndex !== -1) {
        getFirstExpression_(e.substr(0, lastIndex + 1), re)
      }
    }
  }
}

/**
 * Extract the first expression from the argument text
 * @param {string} argStr - Argument text
 * @returns {object} First expression and the remaining argument text
 */
export function getFirstExpression(argStr) {
  argStr = f.encodeString(argStr)
  let re = {expression: '', surplus: argStr}
  if(!argStr) {
    return re
  }
  if(typeof argStr !== 'string') {
    console.warn('argStr参数不是字符串:')
    console.warn(argStr)
    return re
  }
  
  
  for(let [k, v] of Object.entries(keyWords)) {
    argStr = _.replace(argStr, k, v)
  }
  
  
  let regx
  
  regx = /^[$a-zA-Z0-9\u4e00-\u9fa5_'"`\s,\.\[\]\(\)]*(?=[^$a-zA-Z0-9\u4e00-\u9fa5_'"`\s\.\[\]\(\)]?)/
  argStr.match(regx).forEach((e) => {
    if(!e) return
    getFirstExpression_(e, re)
  })
  if(re.expression) {
    re.surplus = argStr.replace(re.expression, '')
  }
  
  if(!re.expression) {
    regx = /^[$a-zA-Z0-9\u4e00-\u9fa5_'"`\s\.]*(?=[^$a-zA-Z0-9\u4e00-\u9fa5_'"`\s\.]?)/
    argStr.match(regx).forEach((e) => {
      if(!e) return
      getFirstExpression_(e, re)
    })
    if(re.expression) {
      re.surplus = argStr.replace(re.expression, '')
    }
    
  }
  
  if(re.expression) {
    for(let [k, v] of Object.entries(keyWords)) {
      re.expression = _.replace(re.expression, v, k)
      re.surplus = _.replace(re.surplus, v, k)
      
      re.expression = f.decodeString(re.expression)
      re.surplus = f.decodeString(re.surplus)
    }
  }
  
  return re
}

const regs = [
  '！', '，', '。', '；',
  '《', '》', '（', '）', '？',
  '”', '｛', '｝', '“', '：',
  '【', '】', '”', '‘', '’',
  
  '!', ',', '.', ';',
  '<', '>', '(', ')', '?',
  '"', '{', '}', '"', ': ',
  '[', ']', '"', '\'', '\'',
]

/**
 * @param {string} str - Text to convert
 * @returns {string} Text using English punctuation
 */
export function toEnPunctuation(str) {
  let r = str
  for(let i = 0; i < regs.length / 2; i++) {
    r = r.replace(new RegExp(regs[i], 'g'), regs[i + regs.length / 2])
  }
  
  return r
}

/**
 * Check whether the text contains Chinese punctuation
 * @param {string} str - Text to check
 * @returns {boolean}
 */
export function hasCnPunctuation(str) {
  for(let i = 0; i < str.length; i++) {
    let index = regs.indexOf(str[i])
    if(index !== -1 && index < regs.length / 2) {
      return true
    }
  }
  
  return false
}

/**
 * @param {string} str - Text to convert
 * @returns {string} Text using Chinese punctuation
 */
export function toCnPunctuation(str) {
  let r = str
  for(let i = 0; i < regs.length / 2; i++) {
    r = r.replace(new RegExp(regs[i + regs.length / 2], 'g'), regs[i])
  }
  
  return r
}

export const yml = __state_yml;

export {to}
