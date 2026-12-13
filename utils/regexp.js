/**
 * Regular expression utilities
 * @type {{getCode: function(*), getUrls: function(*)}}
 */

import * as fs from "fs";


/**
 * Extract ordinary and nested links from text
 * @param {string} text - Text to parse
 * @returns {string[]} Extracted links with HTML entities decoded
 */
export const getUrls = (text) => {
  if (!text) return []
  
  let regExp = /(https?|ftp|file):\/\/[-A-Za-z0-9+&@#/%?=~_|!:,.;]+[-A-Za-z0-9+&@#/%=~_|]/g

  let urls = text.match(regExp) || []

  // Links nested inside other links
  let sonUrls = []
  let sonRegexp = /(((=https?:(?:\/\/)?)(?:[-;:&=\+\$,\w]+@)?[A-Za-z0-9.-]+|(?:=www.|[-;:&=\+\$,\w]+@)[A-Za-z0-9.-]+)((?:\/[\+~%\/.\w-_]*)?\??(?:[-\+=&;%:@.\/\w_]*)#?(?:[\w]*))?)+/g // eslint-disable-line

  urls && urls.forEach((v) => {
    v.includes('=') &&
    v.match(sonRegexp) &&
    v.match(sonRegexp).forEach &&
    v.match(sonRegexp).forEach((v) => {
      sonUrls.push(v.substr(1))// Remove the leading '='
    })
  })

  return [...sonUrls, ...urls].map((e) => {
    return e.replace(/&amp;/g, '&');
  });
}

/**
 * Extract a four-character Baidu Netdisk access code from text
 * @param {string} text - Text to parse
 * @returns {string|null} Access code, or null if none is found
 */
export const getCode = (text) => {
  let codes = text.match(/密码[\W]{1,3}[\w]{4}(?!\w)/g)
  codes = codes || text.match(/[\W]{1,3}[\w]{4}(?![^\)\}\]\s])/g) // eslint-disable-line

  let code = null

  codes &&
  codes.forEach((v) => {
    code = code || v.match(/[\w]{4}/)[0]
  })

  return code
}

/**
 * Extract Windows paths that exist on this computer from text
 * @param {string} text - Text to parse
 * @returns {string[]} Unique valid paths
 */
export function getPaths(text) {
  let linkPaths = []
  for(let match of text.matchAll(/\]\(\/?(?=[a-zA-Z]:[\\/])/g)) {
    let start = match.index + match[0].length
    let depth = 1
    for(let i = start; i < text.length; i++) {
      if(text[i] === '(') depth++
      if(text[i] === ')' && --depth === 0) {
        linkPaths.push(text.slice(start, i))
        break
      }
    }
  }
  let paths1 = text.match(/[a-zA-Z]:[\\/][^<>|:"*?\t\n\v\f\r ]+/g) || []
  let paths2 = text.match(/[a-zA-Z]:[\\/][^<>|:"*?\t\n\v\f\r]+/g) || []
  
  let paths = new Set([...linkPaths, ...paths1, ...paths2])
  
  let r = []
  for(let e of paths) {
    let e_ = e.replace(/['"]/g, '').trim()
    if(f.fs.existsSync(e_)) {
      r.push(e_)
    }
  }
  
  return r
}


/**
 * Check whether the text contains Chinese characters
 * @param {string} text - Text to check
 * @returns {RegExpExecArray|null} First Chinese-character match, or null
 */
export function hasChinese (text) {
  return /[\u4e00-\u9fa5]+/.exec(text);
}

/**
 * Check whether the text contains English letters
 * @param {string} text - Text to check
 * @returns {RegExpExecArray|null} First English-letter match, or null
 */
export function hasEnglish (text) {
  return /[a-zA-Z]+/.exec(text);
}




















