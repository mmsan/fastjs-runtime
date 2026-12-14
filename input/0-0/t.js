// t true
// @id 5Wg6WA04ZjJrRPZDCFlIR2
import * as vJsModule from "./comma/1/1/v.js";

export async function main({argStr, child}) {
  let argStrTrim = f.trimmedArgText
  let re
  let isSetValue = _.trim(argStr) !== 'return' && /^\s*[a-zA-Z$_][a-zA-Z$\d_\.]*\s*$/g.test(argStr)
  switch(child) {
    case 't':
      // t name ➞ this.name
      if(!_.isEmpty(_.trim(f.searchArgStr))) {
        f.searchArgStr = _.trimEnd(f.searchArgStr)
        let last = _.last(f.searchArgStr)
        f.searchArgStr = f.searchArgStr.substring(0, _.size(f.searchArgStr) - 1)
        // language=HTML
        await f.inputSync(f.beforeLastExpression + `
          ${f.lastExpression}${f.isPy() ? 'self' : 'this'}.${_.trim(f.searchArgStr)}
        `)
        // language=HTML
        await f.scriptSync(`
          ${_.toUpper(last) === last ? 'shift ' : ''}${last}
        `)
        return
      }
      if(_.isEmpty(_.trim(f.argText)) && _.includes(_.trim(f.search), ' ')) {
        f.search = f.search.substring(2)
        let regex = /(?<name>[a-zA-Z$_][a-zA-Z$\d_]*)\s+(?<value>.*)/g
        let matchArr
        while ((matchArr = regex.exec(f.search)) != null) {
          let name = matchArr.groups.name
          let value = matchArr.groups.value
          
          f.lastExpression = 'this.' + name
          if(f.isPy()) {
            f.lastExpression = 'self.' + name
          }
          
          const {main: vmain} = vJsModule
          vmain.call(this, {search: 'v ' + value, argStr: name})
          return
        }
      }
      
      if(isSetValue) {
        // language=HTML
        f.inputCode(argStrTrim + ' ' + `
          = ${f.isPy() ? 'True' : 'true'}${(['java', 'cs', 'c', 'cpp'].includes(f.editCodeType) ? ';' : '')}
        `)
        return
      }
      switch(f.editCodeType) {
        case 'py':
          if(/[\]]$/g.test(argStrTrim)) { // [] ➞ () tuple
            let s = argStrTrim.substring(0, _.size(argStrTrim) - 1)
            s = f.encodeString(s)
            s = _.replace(s, /\[/g, (v, i, all) => all.lastIndexOf(v) == i ? '(' : v)
            s += ')'
            f.input.inputString(f.leadingWhitespace + f.decodeString(s))
            return
          }
          re = `True`
          break
        default:
          re = `true`
          break
      }
      break
    case 'f':
      if(isSetValue) {
        f.inputCode(argStrTrim + ' ' + `
          = ${f.isPy() ? 'False' : 'false'}${(['java', 'cs'].includes(f.editCodeType) ? f.endSemicolon : '')}
        `)
        return
      }
      if(f.isJs()) {
        if(/}\s*$/g.test(argStr)) {
          f.inputCode(f.leadingWhitespace + `
            ${_.trimEnd(argStr)} finally {
              ${f.end}
            }
          `)
          return
        }
        
        if(/}\)\s*$/g.test(argStr)) {
          f.inputCode(argStrTrim + `
            .finally(() => {
              ${f.end}
            })
          `)
          return
        }
        re = `false`
      } else if(f.isPy()) {
        re = `False`
      } else {
        re = 'false'
      }
      break
    default:
      break
  }
  
  let isStartWithSpace = !f.isSetPropPy && (
    _.endsWith(f.trimmedArgText, '=') ||
    _.endsWith(argStr, ' '))
  isStartWithSpace = isStartWithSpace && !_.isEmpty(_.trim(f.argText))
  
  // let a.t ➞ let a = true
  if(!_.includes(f.keywords(), f.lastExpression)) {
    if(/^[a-zA-Z$_][a-zA-Z$0-9_ ]*$/g.test(f.trimmedArgText) ||
      _.endsWith(f.trimmedArgText, ']')) {
      f.endTrimmedArgText += ' = '
    }
  }
  
  let str = f.endTrimmedArgText + (isStartWithSpace ? ' ' : '') + re
  
  
  // return .t ➞ return true
  if(/^\s*return\s*=\s*(true|false)\s*$/g.test(str)) {
    str = _.replace(str, /\s*=\s*/g, ' ')
  }
  
  
  str = _.replace(str, /return(?=(true|false)\s*$)/g, 'return ')
  str = _.replace(str, /(?<!\s)=\s*(?=(true|false)\s*$)/g, ' = ')
  str = _.replace(str, /\s*(!?=?=) =\s*(?=(true|false)\s*$)/g, ' $1= ')
  
  
  if(_.isEmpty(_.trim(f.argStrEnd)) &&
    /(?<!=)=\s*(false|true)\s*$/g.test(str) &&
    (f.isJava() || f.isCs())) {
    str += f.endSemicolon
  }
  
  if(f.isPy()) {
    str = _.replace(str, /(?<=[a-zA-Z$_][a-zA-Z$0-9_]*)(?<value>(False|True))$/g, '=$<value>')
  }
  // xx.t ➞ xx=true
  str = _.replace(str, /(?<=[a-zA-Z$_][a-zA-Z$0-9_]*)(?<value>([tT]rue|[fF]alse))$/g, '=$<value>')
  
  // xx: true;
  if(/:\s*([tT]rue|[fF]alse)(?!,)/g.test(str) && !/^\s*,/g.test(f.argStrEnd)) {
    str += ','
    str = _.replace(str, /:\s*/g, ': ')
  }
  
  
  re && f.input.inputString(str)
}








