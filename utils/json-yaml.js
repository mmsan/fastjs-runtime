/**
 * Shared JSON/YAML parsing, formatting and declarative schema helpers.
 * Schema values and application-specific normalization belong to the caller.
 */
import yaml from 'yaml'
import _ from 'lodash'

/** Preserves the clipboard converter's JSON/YAML detection and boolean symbols. */
export function parseClipboardObject(text) {
  if(typeof text !== 'string' || !text.includes(':')) return
  text = text.trim().replace(/\\(['"])/g, '$1')
  let yml = null
  try {
    yml = yaml.parse(text)
    if(!text.includes(': ')) yml = null
    eachTFBack(yml)
  } catch {}
  let json = null
  try {
    json = JSON.parse(text.match(/\[?\{.*\}\]?/g)?.[0])
  } catch {}
  if(json && yml && JSON.stringify(json) === JSON.stringify(yml)) yml = null
  else json = yml || json
  if(json) return {json, yml, text}
}

export function removeStartComment(content) {
  content = String(content)
  if(/^\s*#/g.test(content)) {
    content = _.replace(content, /^(\s*#.*?\r?\n|\s*\r?\n)+/g, '')
  }
  
  return content
}

/**
 * Add missing default properties recursively
 * @param sourceObj Object containing default properties
 * @param targetObj Target object
 */
export function mixin(sourceObj, targetObj) {
  for(let [k, v] of Object.entries(sourceObj)) {
    if(v instanceof Object) {
      if(!targetObj.hasOwnProperty(k)) {
        targetObj[k] = v
      } else {
        mixin(v, targetObj[k])
      }
      
    } else {
      if(!targetObj.hasOwnProperty(k)) {
        targetObj[k] = v
      }
    }
  }
}

/**
 * Fill values while preserving the target's property order
 * @param sourceObj Object containing values to copy
 * @param targetObj Target object whose property order is preserved
 */
export function fillin(sourceObj, targetObj) {
  for(let [k, v] of Object.entries(sourceObj)) {
    if(v instanceof Object) {
      if(!targetObj.hasOwnProperty(k)) {
        targetObj[k] = v
      } else {
        if(!(targetObj[k] instanceof Object)) {
          targetObj[k] = v
        } else {
          fillin(v, targetObj[k])
        }
      }
    } else {
      targetObj[k] = v
    }
  }
}

export function editWithYml(json, fileName = 'my.yml', comment) {
  eachTF(json)
  let tempYml = f.path.join(f.tempDir(), fileName)
  let ymlText = ''
  
  if(comment) {
    ymlText = toYmlWithComment(json, comment)
  } else {
    ymlText = yaml.stringify(json)
  }
  
  
  ymlText = _.replace(ymlText, /(?<=:) "(?<commen> # .+)"(?=(\r?\n|$))/g, '$<commen>')
  ymlText = _.replace(ymlText, /(?<commen> # .+)"(?=(\r?\n|$))/g, '"$<commen>')
  
  f.fs.writeFileSync(tempYml, ymlText)
  f.editWithCode(tempYml)
  // f.cmd(`start ${tempYml}`)
  
  // Fold the content automatically
  // language=HTML
  f.input.script(`
    waitShow(.*\\b${fileName}\\b.*)
    sleep 1250
    ctrl shift up
  `)
}

/**
 * Remove fields whose names end in Enum
 * @param json
 */
export function delEnum(json) {
  for(let key in json) {
    if(key.endsWith('Enum')) {
      delete json[key]
    }
  }
}


/**
 * Find properties absent from the rule object
 * @param json
 * @param rule
 * @param parentKey
 * @returns {Array}
 */
export function getMissKeys(json, rule, parentKey = '') {
  // Inspect at most two property levels
  if(parentKey.includes('.')) {
    return []
  }
  
  let missKeys = []
  for(let key in json) {
    if(key.endsWith('Enum') ||
      (json[key] instanceof Array && rule[key])) {
      continue
    }
    
    if(json[key] instanceof Object) {
      
      if(rule[key]) {
        missKeys.push(...getMissKeys(json[key], rule[key],
          `${parentKey ? parentKey + '.' : ''}${key}`))
      } else {
        missKeys.push(`${parentKey ? parentKey + '.' : ''}${key}`)
      }
    } else {
      if(!rule[key]) {
        missKeys.push(`${parentKey ? parentKey + '.' : ''}${key}`)
      }
    }
    
  }
  
  return missKeys
}

/**
 * Find values that do not match declared enum rules
 * @param json
 * @param rule
 * @param parentKey
 * @returns {Array}
 */
export function getOutEnumKeys(json, rule, parentKey = '') {
  // Inspect at most two property levels
  if(parentKey.includes('.')) {
    return []
  }
  
  let outKeys = []
  for(let key in json) {
    let enumKey = key + 'Enum'
    
    if(!rule[enumKey] || !(rule[enumKey] instanceof Array)) {
      continue
    }
    
    if(json[key] instanceof Array) {
      for(let e of json[key]) {
        if(!rule[enumKey].includes(e)) {
          outKeys.push(`${parentKey ? parentKey + '.' : ''}${key}[${e}]`)
        }
      }
    } else if(json[key] instanceof Object) {
      outKeys.push(...getMissKeys(json[key], rule[key],
        `${parentKey ? parentKey + '.' : ''}${key}`))
      
    } else {
      if(!rule[enumKey].includes(json[key])) {
        outKeys.push(`${parentKey ? parentKey + '.' : ''}${key}[${json[key]}]`)
      }
    }
    
  }
  
  return outKeys
}

/**
 * Find required fields whose values are falsy
 * @param json
 * @param rule
 * @param parentKey
 * @returns {Array}
 */
export function getMustButNoKeys(json, rule, parentKey = '') {
  let mustKeys = []
  for(let key in rule) {
    if(rule[key] instanceof Object) {
      if(rule[key]) {
        mustKeys.push(...getMustButNoKeys(json[key], rule[key],
          `${parentKey ? parentKey + '.' : ''}${key}`))
      }
    } else {
      if(rule[key] && rule[key].endsWith('*') && !json[key]) {
        mustKeys.push(`${parentKey ? parentKey + '.' : ''}${key}`)
      }
    }
  }
  
  return mustKeys
}

/**
 * Remove empty or default-valued fields, preserving non-default false and zero values
 * @param json
 * @param rule
 */
export function delNullOrDefaultKeys(json, rule) {
  for(let key in json) {
    if(json[key] instanceof Object) {
      if(rule[key]) {
        delNullOrDefaultKeys(json[key], rule[key])
      }
    } else {
      let defaultV = getDefaultValue(rule[key])
      
      if((!json[key] && json[key] !== false && json[key] !== 0) ||
        (json[key] === defaultV)) {
        delete json[key]
      }
    }
    
    if(JSON.stringify(json[key]) === '{}') {
      delete json[key]
    }
  }
  
}

/**
 * Add fields declared with a- or __ prefixes
 * @param json
 * @param rule
 */
export function addPrivate(json, rule) {
  for(let key in rule) {
    
    if(key.startsWith('a-') || key.startsWith('__')) {
      json[key] = json[key] || ''
    } else {
      if(json[key] && json[key] instanceof Object) {
        addPrivate(json[key], rule[key])
      }
    }
  }
}

/**
 * Remove fields whose names start with __
 * Nested objects are processed recursively.
 * @param json - Object to update
 */
export function delPrivate(json) {
  for(let key in json) {
    if(key.startsWith('__')) {
      delete json[key]
    } else {
      if(json[key] instanceof Object) {
        delPrivate(json[key])
      }
    }
  }
}

/**
 * Create an object from rule defaults, using empty strings where no default is declared
 * The rule object is cloned before defaults are applied.
 * @param rule - Object containing rule descriptions
 */
export function getNewJson(rule) {
  let result = _.cloneDeep(rule)
  return toDefault(result)
}

/**
 * xxx (false) ➞ false
 * Return an empty string when no default is declared
 * Boolean and numeric defaults are converted to their corresponding values.
 * @param {string} text - Rule description containing an optional parenthesized default
 * @returns {string|number|boolean} Parsed default value or an empty string
 */
export function getDefaultValue(text) {
  let defaultV = ''
  if(text) {
    let lastBrackets = text.match(/\(.*?\)\s*\*?$/)
    if(!lastBrackets) return defaultV
    
    let ms = lastBrackets[0].match(/(?<=\().*(?=\)\s*\*?)/)
    if(ms) {
      let dt = ms[0]
      if(dt === 'false') {
        defaultV = false
      } else if(dt === 'true') {
        defaultV = true
      } else if(dt.match(/(\-)?\d+(\.\d+)?/)) {
        defaultV = parseFloat(dt)
      } else if(dt) {
        defaultV = dt
      }
    }
  }
  
  return defaultV
}

/**
 * Replace rule descriptions with their declared defaults or empty strings
 * Enum declarations remain unchanged.
 * @param obj - Rule object to update
 */
export function toDefault(obj) {
  for(let key in obj) {
    if(obj[key] instanceof Object) {
      toDefault(obj[key])
    } else {
      if(!key.endsWith('Enum')) {
        obj[key] = getDefaultValue(obj[key])
      }
    }
    
  }
  return obj
}

/**
 * Add comments to properties
 * @param json
 * @param rule
 */
export function addComment(json, rule, isRoot = true) {
  let replaceKey = {} // Mapping of replacement property names
  for(let key in json) {
    if(json[key] instanceof Array) {
      if(key.endsWith('Enum')) {
        let k = key
        if(_.startsWith(key, ':')) {
          k = key.substr(1)
        }
        json[key].forEach((e, i) => {
          json[key][i] = mEncodeURIComponent(rule[k][i])
        })
      } else if(rule[key] && (typeof rule[key] === 'string')) {
        replaceKey[key] = `${key}${mEncodeURIComponent('(fcommentf) ' + rule[key])}`
      }
    } else if(json[key] instanceof Object) {
      if(rule[key] && rule[key] instanceof Object) {
        addComment(json[key], rule[key], false)
      } else if(rule[key] && !(rule[key] instanceof Object)) {
        replaceKey[key] = `${key}${mEncodeURIComponent('(fcommentf) ' + rule[key])}`
      }
    } else {
      let key_ = key
      if(_.startsWith(key, ':')) {
        key_ = _.replace(key, /^:/g, '')
      }
      if(rule[key_] && !key.endsWith('Enum')) {
        json[key] += `${mEncodeURIComponent(' (fcommentf) ' + rule[key_])}`
      }
    }
  }
  
  // Replace property names
  let jsonStr = JSON.stringify(json)
  for(let [k, v] of Object.entries(replaceKey)) {
    jsonStr = jsonStr.replace(`"${k}":`, `"${v}":`)
  }
  for(let [k, v] of Object.entries(json)) {
    delete json[k]
  }
  for(let [k, v] of Object.entries(JSON.parse(jsonStr))) {
    json[k] = v
  }
  
}

/**
 * Add folding markers around arrays longer than four items
 * Nested objects are processed recursively.
 * @param json - Object to update
 */
export function addFoldComment(json) {
  for(let key in json) {
    if(json[key] instanceof Array) {
      if(json[key].length > 4) {
        json[key].unshift('__region')
        json[key].push('__endregion')
      }
      
    } else if(json[key] instanceof Object) {
      addFoldComment(json[key])
    }
  }
}

/**
 * Convert folding markers in YAML text into region comments
 * @returns {string} Text with region and endregion comments
 * @param {string} str - YAML text containing folding markers
 */
export function handleFoldComment(str) {
  let r = str.replace(/- __region/g, '# region')
  r = r.replace(/- __endregion/g, '# endregion')
  return r
}

/**
 * URI-encode non-Chinese characters while preserving Chinese characters
 * @param str
 * @returns {*}
 */
export function mEncodeURIComponent(str) {
  return str.replace(/[^\u4e00-\u9fa5]/g, encodeURIComponent);
}

/**
 * Add comments to properties
 * @param json
 * @param rule
 */
export function toYmlWithComment(json, rule) {
  addComment(json, rule)
  addFoldComment(json)
  
  let yml = yaml.stringify(json)
    // Objects and arrays ('xxx': []|{})
    .replace(/(?<=\n?\s*)'.+?\(fcommentf\).+?':.*/g, (s) =>
      s.substr(1, s.lastIndexOf(':') - 2).replace('(fcommentf)', `: #`))
    // Objects and arrays (xxx: []|{}): unquoted keys
    .replace(/(?<=\n?\s*).+?\(fcommentf\).+?:.*/g, (s) =>
      s.substr(0, s.lastIndexOf(':')).replace('(fcommentf)', `: #`))
    // Empty value (key: ' # comment')
    .replace(/(?<=\n?(':)?[^:]+: )'%20\(fcommentf\).*'/g, (s) => {
      return s.substr(1, s.length - 2) // Remove a quote
        .replace('(fcommentf)', '#')
    })
    // Values containing special characters (key: '@/common # comment')
    .replace(/(?<=\n?(':)?[^:]+: )'.*%20\(fcommentf\).*'/g, (s) => {
      return s.substr(0, s.length - 1) // Remove a quote
        .replace('%20(fcommentf)', '\' #')
    })
    // Multiline value (key: >-)
    .replace(/(?<=\n?(':)?[^:]+: >-)(\s|.)+?\(fcommentf\).*/g,
      (s) => s.substr(s.indexOf('(fcommentf)')) +
        s.substr(0, s.indexOf('(fcommentf)')))
    // Unquoted value (key: value)
    .replace(/\(fcommentf\)/g, '#').replace(/>-#/g, '>- #')
    .replace(/\(fcolonf\)/g, ': ')
  
  let r = decodeURIComponent(yml)
    // Defaults in comments: false ➞ ✖  true ➞ ✔
    .replace(/(?<=: .*#.+\()false(?=\)\s*\*?)/g, '✖').replace(/(?<=: .*#.+\()true(?=\)\s*\*?)/g, '✔')
  
  r = handleFoldComment(r)
  
  return r
}

/**
 * true ➞ ✔
 * false ➞ ✖
 * @param o
 */
export function eachTF(o) {
  for(let key in o) {
    if(o[key] === true) {
      o[key] = '✔'
    } else if(o[key] === false) {
      o[key] = '✖'
    }
    if(o[key] instanceof Object) {
      eachTF(o[key])
    }
  }
}

/**
 * true ➞ ✔
 * false ➞ ✖
 * @param o
 */
export function eachTFBack(o) {
  for(let key in o) {
    if(o[key] === '✔') {
      o[key] = true
    } else if(o[key] === '✖') {
      o[key] = false
    }
    if(o[key] instanceof Object) {
      eachTFBack(o[key])
    }
  }
}

