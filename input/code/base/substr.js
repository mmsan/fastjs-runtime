/// substring 截取 (去除|去)首尾字符 - /d /d2
// @id 0vz3l4RVlkQqUeNd7Dc8Y2
// 空格结尾 最后一个参数为长度
// ['aabbcc'.jq  2 4] ➞ bb
// ['aabbcc'.jq  2 -2] ➞ bb
// ['aabbcc'.jq  2 2 ] ➞ bb
// ['aabbcc'.jq  2] ➞ bbcc
// ['aabbcc'.jq  -2] ➞ cc
// ['aabbcc'.jq  2 ] ➞ aa
// ['aabbcc'.jq  2 end] ➞ end=4 ➞ bb
// ['aabbcc'.jq  2 len ] ➞ end=2 ➞ bb
// ['aabbcc'.jq  startIndex endIndex] ➞ startIndex=2, endIndex=4 ➞ bb
// ['aabbcc'.jq  startIndex len ] ➞ startIndex=2, len=2 ➞ bb
// ['aabbcc'.jq  startIndex] ➞ startIndex=2 ➞ bbcc
// ['aabbcc'.jq  len ] ➞ len=2 ➞ aa




import {fileURLToPath} from 'node:url'
import {matchesCommandOption} from '../../../utils/command-option-i18n.js'

const commandSourceFile = fileURLToPath(import.meta.url)
const hasLocalizedCommandOption = option => matchesCommandOption(commandSourceFile, option, f.search, f.locale)

export async function main({child, argStr}) {
  switch(child) {
    case 'java':
    case 'js':
    case 'cs':
    case 'py':
      this.start = '[[start]'+']'
      this.end = `[[(_.size(${f.lastExpression})-1) end?${f.tLong({"zh-CN": "不含", "en": "exclusive", "zh-TW": "不含", "ja": "含まない", "es": "excluido", "de": "exklusiv", "fr": "exclu", ko: "미포함"})}]`+`]`
      if((await f.matchPinyinInSearch('(去除|去)首尾-字符') || hasLocalizedCommandOption('trimBoundaries'))) {
        this.start = 1
        this.end = `_.size(${f.lastExpression})-1`
      } else {
        let [a1, a2] = f.searchArgs
        let isNumA1 = /^-?\d+$/g.test(a1)
        let isNumA2 = /^-?\d+$/g.test(a2)
        
        if(!_.isNil(f.d)) {
          isNumA1 = true
          a1 = f.d
        }
        if(!_.isNil(f.d2)) {
          isNumA2 = true
          a2 = f.d2
        }
        
        if(isNumA1) {
          this.a1_ = parseInt(a1)
        }
        if(isNumA2) {
          this.a2_ = parseInt(a2)
        }
        
        if(isNumA1 && isNumA2) {
          this.start = a1
          if(f.endsWithSpace && this.a2_ > 0) {
            this.end = this.a1_ + this.a2_
          } else {
            if(this.a2_ > 0) {
              this.end = this.a2_
            } else {
              // this.a2_-=this.a1_
              this.end = `_.size(${f.lastExpression})${this.a2_}`
            }
          }
        } else if(isNumA1) {
          if(this.a1_ < 0) {
            this.start = `_.size(${f.lastExpression})${this.a1_}`
            this.end = ''
          } else if(f.endsWithSpace) {
            this.start = '0'
            this.end = a2 || this.a1_
            if(a2) {
              this.start = a1
              this.end = a2 + `+${a1}`
            }
          } else {
            this.start = this.a1_
            this.end = a2 || ''
          }
        } else {
          if(a2) {
            if(f.endsWithSpace) {
              this.start = a1
              this.end = a1 + `+${a2}`
            } else {
              this.start = a1
              this.end = a2
            }
          } else {
            if(f.endsWithSpace) {
              this.start = '0'
              this.end = a1
            } else {
              this.start = a1
              this.end = ''
            }
          }
        }
      }
      
      this.arr.push(this.start, this.end)
      
      
      // 以 js 为模版  ➞ 其他语音
      this.fun = 'substring'
      
      switch(f.editCodeType) {
        case 'java':
          this.arr = _.map(this.arr, (v, k) => {
            v = replaceSizeFromJs(v)
            return v
          })
          break
        case 'cs':
          this.fun = 'Sub'
          if(_.size(this.arr) === 1) {
            this.fun = 'Substring'
          }
          this.arr = _.map(this.arr, (v, k) => {
            v = replaceSizeFromJs(v)
            return v
          })
          break
        case 'py':
          // language=HTML
          await f.inputSync(f.beforeLastExpression + `
            ${f.lastExpression}[${_.join(this.arr, ':')}]
          `)
          return
        default:
          break
      }
      
      
      // input
      // language=HTML
      f.inputCode(f.argText + `
        .${this.fun}(${_.join(this.arr, ', ')})
      `)
      
      
      // info
      if(f.isCs()) {
        // language=HTML
        f.info(`
          str.Sub(start, ?end ${f.tLong({"zh-CN": "不含", "en": "exclusive", "zh-TW": "不含", "ja": "含まない", "es": "excluido", "de": "exklusiv", "fr": "exclu", ko: "미포함"})})
          str.Sub(1, _.size(str)-1) // ${f.tLong({"zh-CN": "去除首尾字符", "en": "Remove the first and last characters", "zh-TW": "移除首尾字元", "ja": "先頭と末尾の文字を削除", "es": "Eliminar los caracteres inicial y final", "de": "Erstes und letztes Zeichen entfernen", "fr": "Retirer le premier et le dernier caractère", ko: "첫 문자와 마지막 문자 제거"})}
        `)
        return
      }
      
      
      // language=HTML
      f.info(`
        str.substring(start, ?end ${f.tLong({"zh-CN": "不含", "en": "exclusive", "zh-TW": "不含", "ja": "含まない", "es": "excluido", "de": "exklusiv", "fr": "exclu", ko: "미포함"})})
        str.substring(1, _.size(str)-1) // ${f.tLong({"zh-CN": "去除首尾字符", "en": "Remove the first and last characters", "zh-TW": "移除首尾字元", "ja": "先頭と末尾の文字を削除", "es": "Eliminar los caracteres inicial y final", "de": "Erstes und letztes Zeichen entfernen", "fr": "Retirer le premier et le dernier caractère", ko: "첫 문자와 마지막 문자 제거"})}
      `)
      break
    
    default:
      break
  }
}

export function replaceSizeFromJs(str) {
  let propLen = ''
  
  let isChanged
  switch(f.editCodeType) {
    case 'java':
      propLen = propLen || 'length()'
    case 'cs':
      propLen = propLen || 'Length'
      return _.replace(str, /_\.size\((?<varName>.+)\)/g, `$<varName>.${propLen}`);
      return
    case 'py':
      return _.replace(str, /_\.size\((?<varName>.+)\)/g, 'len($<varName>)');
    default:
      break
  }
  
  return str
}











