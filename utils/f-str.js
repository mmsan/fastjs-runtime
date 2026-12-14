import _ from 'lodash'

/**
 * Normalize supported Chinese punctuation to English punctuation and adjust spacing
 * @param {string} text - Text to process
 * @returns {string} Simplified text
 */
export function simplifyPunctuation(text) {
  text = _.replace(text, /[“”]/g, '\'')
  text = _.replace(text, /：/g, ':')
  text = _.replace(text, /；\s*/g, '; ')
  text = _.replace(text, /。(\r?\n|$)/g, '')
  text = _.replace(text, /\s*，\s*/g, ', ')
  text = _.replace(text, /（/g, '(')
  text = _.replace(text, /）/g, ')')
  return text
}

let excluse = _.mapKeys('▲♪↑↓■□─│♥♂♀☿▼♫≈←→━┃☼™Σ√●Θ◤┄┆ϟ€∞○┅┇☽☾▄█▌↔↕•▸◂▴▾┈┊①②③④⑤⑥⑦⑧⑨⑩▓┉┋☺☻ϡﭢ℗♠♣♦☟⚘⋆✶†♁∶‘’ˆˇ…—ˉ‖‐―‹›‡◌◘◙⅟⅓⅕⅙⅛⅔⅖⅚⅜⅗⅝⅞⅘≠≡≤≥⊰⊱∫∮℅‰ɑɔɜɪæəɚɾɹːˈɒʊʌðŋʃʒαβγδεζηθικμορτνχωψπλξφυσΑΒΓΔΕΖΗΘΙΚΜΟΡΤΝΧΩΨΠΛΞΦΥΣℓ♯↨↯↰↱↲↳↵┌┍┎┏┐┑┒┓└┕┖┗┘┙┚┛├┝┞┟┠┡┢┣┤┥┦┧┨┩┪┫┬┭┮┯┰┱┲┳┴┵┶┷┸┹┺┻┼┽┾┿╀╁╂╃╄╅╆╇╈╉╊╋╌╍╎╏═║╒╓╔╕╖╗╘╙╚╛╜╝╞╟╠╡╢╣╤╥╦╧╨╩╪╫╬◄►⁰⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿ₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₔāǎōǒēěīǐūǔǖǘǚǜɑńňɡ╳╮╭╯╰', (v, k, o) => {
  return v
})

/**
 * Check whether a character occupies double display width
 * @param {string} c - Character to check
 * @returns {boolean} Whether it is a wide character
 */
export function isWideChar(c) {
  if(_.has(excluse, c)) return false
  
  return /[^\x00-\xff]/g.test(c);
}


export const widthDouble = 1.8
export const widthDoublePrecise = 20 / 11

/**
 * Compute the approximate display width of text
 * @param {string} str - Text whose width is calculated
 * @param {boolean} [isPrecise=false] - Whether to use the precise wide-character ratio
 * @returns {number} Text display width
 */
export function getWidth(str, isPrecise) {
  let countDouble = 0
  str = _.replace(str, /./g, v => {
    if(isWideChar(v)) {
      countDouble++
      return ''
    }
    
    return v
  })
  let w = _.size(str) + (isPrecise ? widthDoublePrecise : widthDouble) * countDouble
  return parseFloat(w.toFixed(2))
}


const hiddenInlineCommandKeyword = /\s+\.[^\s\]]+/g

/**
 * Simplify a display name by removing suffixes and normalizing type markers
 * @param {*} v - Value to generate a name from
 * @param {{hiddenKeywordsOnly?: boolean}} [options] - Apply only the desktop rules for dot-marked search words
 * @returns {string} Short display text
 */
export function simpleName(v, options) {
  if(options?.hiddenKeywordsOnly) {
    if(v.includes(' ')) {
      v = v.replace(/^\.[^\s\]]+\s*/, '').replace(hiddenInlineCommandKeyword, '').replace(/\s+\]/g, ']')
    }
    return v.replace(/\.(?=\s|$)/g, '')
  }
  v = _.replace(v, hiddenInlineCommandKeyword, '') // xx .yy ➞ xx
  v = _.replace(v, f.types, '__f.types__')
  v = _.replace(v, /(?<=[\u4E00-\u9FA5]+|[A-Za-z]{3,})\d+/g, '') // xx2 ➞ xx
  v = _.replace(v, '__f.types__', '<f.types>')
  return v
}


/**
 * Check whether the text is a Fast input position marker
 * @param {string} str - Text to check
 * @returns {boolean} Whether it is a position marker
 */
export function isPosition(str) {
  return /^\[\[.+\]\]$/g.test(str);
}

/**
 * Find an additional wide-character count for whole-number display-width alignment
 * @param {number} d - Current display width
 * @param {boolean} [isPrecise=false] - Whether to use the precise width ratio
 * @returns {number} Additional wide-character count, capped at 12
 */
export function getAddDoubleCount(d, isPrecise) {
  let addDoubleCount = 0
  if(d != _.floor(d)) {
    let decimalPlus = d
    for(let i = 0; i < 12; i++) {
      addDoubleCount++
      decimalPlus += isPrecise ? widthDoublePrecise : widthDouble
      decimalPlus = parseFloat(decimalPlus.toFixed(2))
      if(parseInt(_.round(decimalPlus * 10)) % 10 === 0) {
        break
      }
    }
  }
  return addDoubleCount
}


/**
 * Check whether the text contains punctuation beyond a simple alphanumeric or dotted name
 * @param {string} str - Text to check
 * @returns {boolean} Whether the text matches the multiple-variable heuristic
 */
export function isMultipleVar(str) {
  return /\p{P}/gu.test(str || f.trimmedArgText) && !/^[A-Za-z0-9.]+$/g.test(str || f.trimmedArgText);
}

/**
 * Delete an automatically inserted closing bracket in the current editor
 * @returns {Promise<void>} Promise that resolves when deletion finishes
 */
export async function deleteAutoBack() {
  if(f.isIdea64()) {
    await f.shiftRight()
    let t = await f.ctrlC()
    await f.left()
    if([')', ']', '}'].includes(t)) {
      // language=HTML
      await f.scriptSync(`
        Delete
      `)
    }
  }
}

/**
 * Expand indentation markers into code indentation
 * @param {string} code - Code to format
 * @returns {string} Formatted code
 */
export function formatWithIndent(code) {
  code = _.replace(code, /(^\s*\r?\n(?=.*\S)|(?<=\S)\r?\n\s*$)/g, '')
  let startSpace = _.first(code.match(/(?<=(\r?\n|^)) *(?=\S)/g) || [])
  return _.replace(code, new RegExp(`(?<=(\\r?\\n))${startSpace}`, 'g'), '__indent__')
}

/**
 * Return the matching closing bracket for an opening bracket
 * @param {string} start - Opening bracket
 * @returns {string|undefined} Matching closing bracket
 */
export function getBackBracket(start) {
  switch(start) {
    case '(':
      return ')'
      break
    case '[':
      return ']'
      break
    case '{':
      return '}'
      break
    default:
      break
  }
}

/**
 * Return the string quote suitable for the current editing language
 * @returns {string} Single or double quote
 */
export function getQStr() {
  let qStr = `'`
  if(['java', 'cs', 'c', 'rs', 'cpp'].includes(f.editCodeType)) {
    qStr = `"`
  }
  return qStr
}

/**
 * Expand indentation placeholders in a message into spaces
 * @param {string} msg - Message containing indentation markers
 * @returns {string} Message with indentation expanded
 */
export function handleIndent(msg) {
  if(_.includes(msg, '__indent__')) {
    let indent = _.first(msg.match(/(?<=\r?\n) */) || [])
    let lines = _.split(msg, /\r?\n/g)
    let ls = []
    _.forEach(lines, (line, i) => {
      if(_.includes(line, '__indent__')) {
        line = _.replace(line, /__indent__/g, indent)
        ls.push(line)
      } else {
        ls.push(line)
      }
    })
    msg = _.join(ls, '\n')
  }
  return msg
}

/**
 * Remove common leading indentation from multiline text
 * @param {string} msg - Multiline text
 * @returns {string} Aligned text
 */
export function formatIndent(msg) {
  return trimStartLines(msg)
}

/**
 * Remove common leading indentation based on the smallest indent among all nonempty lines.
 *
 * For example:
 *     hello
 *     world
 *
 * Becomes:
 * hello
 * world
 *
 * @param {string} msg - Text to clean up
 * @returns {string} Text with common indentation removed
 */
export function trimStartLines(msg) {
  msg = f.handleIndent(msg)
  
  let lines = _.split(msg, /\r?\n/g)
  
  let startSpaceCount = 200
  _.forEach(lines, (line, i) => {
    if(!_.trim(line)) return
    
    let n = 0
    _.forEach(line, (v, i) => {
      if(v === ' ') {
        n++
      } else {
        return false
      }
    })
    
    if(n < startSpaceCount) {
      startSpaceCount = n
    }
  })
  let indent = _.repeat(' ', startSpaceCount)
  if(startSpaceCount > 0) {
    let isStartSpace = _.startsWith(msg, ' ')
    let reg = new RegExp(`(^|\r?\n)${indent}`, 'g')
    msg = _.replace(msg, reg, '\n')
    if(isStartSpace) {
      msg = _.replace(msg, /^\r?\n/g, '')
    }
  }
  return msg
}

/**
 * Add .0 to integer literals when editing Java
 * @param {string} str - Integer string
 * @returns {string} String with a fractional part
 */
export function intStr2FloatStr(str) {
  if(['java'].includes(f.editCodeType)) {
    str = _.replace(str, /(\-)?\d+(\.\d+)?/g, v => {
      if(!_.includes(v, '.')) {
        v += '.0'
      }
      return v
    })
  }
  return str
}

/**
 * Get the current local date
 * @returns {string} Date in YYYY-MM-DD format
 */
export function getDateStr() {
  return f.moment().format('YYYY-MM-DD')
}

/**
 * Normalize line indentation in array text
 * @param {string} text - Array text
 * @returns {{text: string, has: boolean}|undefined} Formatted text and change flag, or undefined if no array marker is found
 */
export function indentArr(text) {
  let lines = _.split(text, /\r?\n/g)
  let startL = _.find(lines, (line, k) => _.includes(line, '[['))
  if(!startL) return
  let index = startL.lastIndexOf('[[') + 2
  index += _.size(startL.match(/[^A-Za-z0-9 \.?!,:;\-_–—()\[\]{}<>"'\`+\*=@#$%^&\\|\/~]/g))
  let hasStart = false
  let hasEnd = false
  
  let has = false
  lines = _.map(lines, (line, k) => {
    if(_.isEmpty(_.trim(line))) return line
    
    if(line === startL) {
      hasStart = true
      return line
    }
    if(hasEnd) return line
    
    if(hasStart && /\s*\[/g.test(line)) {
      let i = line.indexOf('[')
      let i3 = line.indexOf('[[[')
      if(i === i3) {
        i += 2
      } else {
        let i2 = line.indexOf('[[')
        if(i === i2) {
          i++
        }
      }
      
      let start = line.substring(0, i + 1)
      let end = line = _.replace(line, start, '')
      if(_.size(start) !== index) {
        has = true
      }
      start = _.trimStart(start)
      line = _.padStart(start, index) + end
      return line
    } else {
      hasEnd = true
      return line
    }
    
    return line
  })
  
  
  return {text: _.join(lines, '\n'), has}
}


/**
 * Convert boolean literals for the current language
 * @param {string} str - Text to convert
 * @returns {string} Boolean literal text
 */
export function boolStr2FBool(str) {
  switch(f.editCodeType) {
    case 'py':
      str = _.replace(str, /(t|f)/g, v => {
        if(v === 't') {
          return 'True '
        }
        return 'False '
      })
      break
    default:
      str = _.replace(str, /(t|f)/g, v => {
        if(v === 't') {
          return 'true '
        }
        return 'false '
      })
      break
  }
  
  return _.trim(str)
}

/**
 * Convert null literals for the current language
 * @param {string} str - Text to convert
 * @returns {string} Null literal text
 */
export function nullStr2Null(str) {
  switch(f.editCodeType) {
    case 'c':
      str = _.replace(str, /(null|n)/g, v => {
        return 'NULL'
      })
      break
    case 'py':
    case 'rs':
      str = _.replace(str, /(null|n)/g, v => {
        return 'None'
      })
      break
    case 'go':
      str = _.replace(str, /(null|n)/g, v => {
        return 'nil'
      })
      break
    default:
      str = _.replace(str, /(null|n)/g, v => {
        return 'null'
      })
      break
  }
  
  return str
}

/**
 * str="abc 很棒" ➞ str=
 * @param {string} str - Expression to clean up
 * @returns {string} Expression with literals removed
 */
export function clearString(str) {
  str = str.replace(/[rf]*(?<a>["'`/]).+?\k<a>/g, '')
  return str
}


/** Normalizes date input using the original synchronous argument and current-date rules. */
export function inputDate(argStr) {
  argStr = _.replace(argStr, /\//g, ' ')
  let {args, surplusNoArgs, lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)
  let arr
  let isMultable = false
  if (_.includes(lastExpression, '-') || _.includes(lastExpression, '/')) {
    arr = _.split(lastExpression, /[-/]/g)
  } else {
    isMultable = true
    arr = args
  }

  if (_.size(arr) === 0) {
    return f.moment().format('YYYY-MM-DD')
  }

  _.reverse(arr)
  let arr_ = _.split(f.moment().format('YYYY-MM-DD'), '-')
  _.reverse(arr_)

  let arr1 = _.get(arr, `[0]`)
  if (arr1) {
    if (_.size(arr1) === 1) {
      arr1 = '0' + arr1
    }
    arr_[0] = arr1
  }

  let arr2 = _.get(arr, `[1]`)
  if (arr2) {
    if (_.size(arr2) === 1) {
      arr2 = '0' + arr2
    }
    arr_[1] = arr2
  }

  let arr3 = _.get(arr, `[2]`)
  if (arr3) {
    arr_[2] = _.padStart(arr3, 4, arr_[2])
  }


  _.reverse(arr_)

  let r = f.moment(_.join(arr_, '-')).format('YYYY-MM-DD')

  if (!r) return
  if (r === 'Invalid date') {
    return
  }

  return [r, isMultable]
}

export function inputMonth(argStr) {
  argStr = _.replace(argStr, /\//g, ' ')
  let {args, surplusNoArgs, lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)
  let arr
  let isMultable = false
  if (_.includes(lastExpression, '-') || _.includes(lastExpression, '/')) {
    arr = _.split(lastExpression, /[-/]/g)
  } else {
    isMultable = true
    arr = args
  }

  if (_.size(arr) === 0) {
    return f.moment().format('YYYY-MM')
  }

  _.reverse(arr)
  let arr_ = _.split(f.moment().format('YYYY-MM'), '-')
  _.reverse(arr_)

  let arr1 = _.get(arr, `[0]`)
  if (arr1) {
    if (_.size(arr1) === 1) {
      arr1 = '0' + arr1
    }
    arr_[0] = arr1
  }


  let arr2 = _.get(arr, `[1]`)
  if (arr2) {
    arr_[1] = _.padStart(arr2, 4, arr_[1])
  }

  _.reverse(arr_)

  let r = f.moment(_.join(arr_, '-')).format('YYYY-MM')

  if (!r) return

  if (r === 'Invalid date') {
    return
  }

  return [r, isMultable]

}

export function inputYear(argStr) {
  let {args, surplusNoArgs, lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let arr
  let isMultable = false
  if (_.includes(lastExpression, '-') || _.includes(lastExpression, '/')) {
    arr = _.split(lastExpression, /[-/]/g)
  } else {
    isMultable = true
    arr = args
  }

  if (_.size(arr) === 0) {
    return f.moment().format('YYYY')
  }

  let arr_ = _.split(f.moment().format('YYYY'), '-')
  _.reverse(arr_)

  let arr1 = _.get(arr, `[0]`)
  if (arr1) {
    arr_[0] = _.padStart(arr1, 4, arr_[0])
  }


  let r = f.moment(_.join(arr_, '-')).format('YYYY')

  if (!r) return

  if (r === 'Invalid date') {
    return
  }
  return [r, isMultable]
}
