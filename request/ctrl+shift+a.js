// 成块选择
// @id 35vx9CzsnTy64eJo1Ozh7f

import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __pathDirname } from 'node:path';
import compressingModule from "compressing";
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __pathDirname(__filename);

const {tar} = compressingModule

async function copy() {
 
  await f.ctrlW()
  
  return await f.ctrlC()
}


async function back() {
  await f.ctrlShiftW()
}


let lastSelection = null
let lastSelectionTime = new Date(0)

let isRunning = false

export async function main({id, context}) {
  if(isRunning) return
  isRunning = true
  f.lastRunnedJs = __filename
  try {
    await main_(...arguments)
    await f.responseCommon({id})
  } finally {
    isRunning = false
  }
}


let startLine

async function main_({context}) {
  
  let {process} = context
  
  let selection
  
  startLine = ''
  
  let t = await f.ctrlC()
  let isNoSelection = _.includes(t, `\n`) && !/\r?\n.*\r?\n/g.test(t)
  if(isNoSelection) {
    selection = ''
  } else {
    selection = _.replace(t, /\r?\n/g, '\n')
  }
  
  
  let last = selection
  last = _.replace(last, /\r?\n$/g, '')
  let isCode = false
  
  function isNotSame(dest) {
    if(/^[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(_.trim(dest))) return
    if(!/[\u4E00-\u9FA5A-Za-z0-9_'"`]+/g.test(dest)) return
    
    let dest_ = _.replace(_.trim(dest), /\r?\n/g, '\n')
    if(dest_ === _.trim(selection)) {
      return false
    }
    
    if(dest_ === _.trim(lastSelection) && new Date() - lastSelectionTime < 5000) {
      return false
    }
    
    return _.replace(_.trim(selection), /\r/g, '') !== dest_;
  }
  
  let isFirst = true
  switch(process) {
    case 'idea64':
    case 'clion64':
    case 'Code':
    case 'devenv':
      isCode = true
      let time = new Date()
      let firstWord
      while (true) {
        if(new Date() - time > 20_000) break
        let t = await copy()
        if(!/[a-zA-Z$0-9_\u4e00-\u9fa5"'`]/g.test(t)) {
          last = t
          continue
        }
        
        let tEncode = f.encoderString(t)
        let lastEncode = f.encoderString(last)
        let hasCharLast = /[\p{L}\d]+/gu.test(last)
        if(/[a-zA-Z$_\u4e00-\u9fa5][a-zA-Z$0-9_\u4e00-\u9fa5]*/gu.test(t) && !firstWord) {
          firstWord = t
        }
        let isEntireLast = /^[a-zA-Z$_][a-zA-Z$0-9_()\[\].]*$/g.test(lastEncode)
        
        if(!isFirst && t === last) break
        isFirst = false
        
        async function isBreak() {
          async function r(symbo) {
            let _e = new Error()
              let file, row, col
              let regex = /(?<=\()(?<file>.+?):(?<row>\d+):(?<col>\d+)/g
              let matchArr
              let isFirst = true
              let stack = _e.stack.toString()
              while ((matchArr = regex.exec(stack)) != null) {
                if(isFirst) {
                  isFirst = false
                  continue
                }
                file = matchArr.groups.file
                row = matchArr.groups.row
                col = matchArr.groups.col
                break
              }
              f.lastRunnedJs = `${file}:${row}:${col}`
            return symbo
          }
          
          let lastTrim = _.trim(last)
          
          let canSelectLastByDouble = /^([a-zA-Z$_][a-zA-Z$0-9_]*|[\u4e00-\u9fa5]+|\d+)$/g.test(last)
          
          let isMutipleLines = _.includes(t, `\n`)
          let isMutipleLinesLast = _.includes(last, `\n`)
          
          if(!isMutipleLines) {
            // ${...}
            if(new RegExp(`^\\$\\{${_.escapeRegExp(last)}\\}$`, 'g').test(t)) {
              if(isNotSame(last)) {
                await f.ctrlShiftW()
                return r('${...}')
              }
            } else if(_.includes(t, `\${${last}}`)) {
              if(isNotSame(last)) {
                await f.selectTextInSelection(last, t, true)
                return r('${...}')
              }
            }
            
            
            // case xxx
            if(/^\s*case\s+['"`]/g.test(t)) {
              let dest = _.first(t.match(/(?<=case\s+(?<ref>['"`])).*?(?=\k<ref>)/g))
              if(isNotSame(dest) && !_.isEmpty(_.trim(dest))) {
                await f.selectTextInSelection(dest, t)
                return r(`case '...'`)
              }
            }
            
            // md $...$
            if(f.isEditMd()) {
              let re = new RegExp(`\\$.*${_.escapeRegExp(last)}.*\\$`, 'g')
              if(re.test(t)) {
                re.lastIndex = 0
                let dest = _.first(t.match(re))
                if(isNotSame(dest)) {
                  await f.selectTextInSelection(dest, t)
                  return r('$...$')
                }
              }
            }
            
            
            // : value
            if(_.includes(t, ':')) {
              let re = new RegExp(`:\\s*${_.escapeRegExp(last)}`, 'g')
              if(re.test(t) && isNotSame(last)) {
                await back()
                return r(': value')
              }
            }
            
            
            // fast: _1739073597462_15_
            if(f.isJs() && f.isEditFast()) {
              let p = selection || ''
              if(!p) {
                let last_ = _.replace(last, /\[\[.*]]/g, '')
                if(_.includes(last_, `[[`)) {
                  p = _.last(_.split(last_, /\[\[/g))
                } else if(_.includes(last_, `]]`)) {
                  p = _.first(_.split(last_, /]]/g))
                }
              }
              
              if(p) {
                let regex = new RegExp(`(?<=\\[\\[)(.(?!]]))*${_.escapeRegExp(p)}((?<!\\[\\[).)*(?=]])`, 'g')
                if(regex.test(t)) {
                  let dest = _.first(t.match(regex))
                  if(dest !== selection) {
                    await f.selectTextInSelection(dest, t)
                    return r('fast: [[xxx]]')
                  }
                }
              }
              
              
              let target = `[[${selection}]]`
              if(_.includes(t, target)) {
                await f.selectTextInSelection(target, t)
                return r('fast: "[[xxx]]"')
              }
            }
            
            
            // (xxx==1 && yyy)
            //   └─── 部分条件 xxx==1
            if(/(&&|\|\|)/g.test(tEncode)) {
              let partRegexp = new RegExp(`(?<=(^|\\(|&&|\\|\\|)\\s*)${_.escapeRegExp(lastTrim)}(?=\\s*(\\)|&&|\\|\\||$))`, 'g')
              if(partRegexp.test(t)) {
                if(isNotSame(lastTrim)) {
                  await f.selectTextInSelection(lastTrim, t, true)
                  return r(f.t('Partial condition'))
                }
              }
            }
            
            // 正则
            if(f.isJs() && /^\/.*\//g.test(t)) {
              if(!/^\/.*\/[guim]*$/g.test(t)) { // '//g, xxxx'
                let dest = _.first(t.match(/^\/.*\/[guim]*/g))
                if(_.includes(dest, lastTrim) && isNotSame(dest)) {
                  await f.selectTextInSelection(dest, t)
                  return r(f.t('Empty regex'))
                }
              } else {
                let dest = _.first(t.match(/(?<=^\/).*(?=\/[guim]*$)/g))
                if(_.includes(dest, lastTrim)) {
                  if(isNotSame(dest)) {
                    await f.selectTextInSelection(dest, t)
                    return r(f.t('Regex body'))
                  } else {
                    return r(f.t('Regex'))
                  }
                  return r(f.t('Regex'))
                }
              }
            }
          }
          
          
          // 3.14
          if(/^-?(0|[1-9]\d*)(\.\d+)$/g.test(last) && !/^-?(0|[1-9]\d*)(\.\d+)$/g.test(t)) {
            if(isNotSame(last)) {
              await f.selectTextInSelection(last, t, true)
              return r(f.t('Decimal'))
            }
          }
          
          // (... , xxxx , ...)
          if(_.includes(tEncode, ',') && !_.includes(lastEncode, ',')) {
            // 方法 属性
            if(/.*\{\s*\r?\n/g.test(t) && /,\s*$/g.test(t)) {
              return r(f.t('Method or property'))
            }
            if(isNotSame(last)) {
              await f.selectTextInSelection(last, t, true)
              return r(f.t('Argument'))
            }
          }
          
          
          // ${...}
          if(/^\$\{.*\}$/g.test(t)) {
            return r('${...}')
          }
          
          // 引号
          if(/^(['"`])[\s\S]+\1$/g.test(t) &&
            !/^['"`]$/g.test(last) &&
            (last && !/^(['"`])[\s\S]+\1$/g.test(last))) {
            let dest = t.substring(1, _.size(t) - 1)
            if(isNotSame(dest) && !canSelectLastByDouble) {
              await f.selectTextInSelection(dest, t, true)
              return r(f.t('Inside quotes'))
            }
          }
          if(f.isCs() && /^[@$]+(['"`])[\s\S]+\1$/g.test(t) &&
            (last && !/^[@$]+(['"`])[\s\S]+\1$/g.test(last))) {
            let dest = _.first(t.match(/(?<=[@$]+)(?<r>['"`])(?:(?=(?<rr>\\?))\k<rr>.)*?\k<r>/)||[''])
            dest = dest.substring(1, _.size(dest)-1)
            if(isNotSame(dest)) {
              await f.selectTextInSelection(dest, t, true)
              return r(f.t('Inside quotes'))
            }
          }
          if(/^(?<r>['"`])[\s\S]+?\k<r>$/g.test(t) && last) {
            return r(f.t('Quote'))
          }
          
          // a + b > 1
          //   └──── a + b
          if(!last.includes('\n') && /[+\-*/]/g.test(last) && /(===?|>=?|<=?)/g.test(t) && !/(===?|>=?|<=?)/g.test(last)) {
            if(isNotSame(last)) {
              await f.selectTextInSelection(last, t, true)
              return r(f.t('Calculation'))
            }
          }
          let tTrim = _.trim(t)
          // await
          if(/^(await|new)\s+/g.test(t)) {
            return r(_.first(t.match(/^\S+/)||['']));
          }
          
          let isNotes = /(\r?\n|^)\s*(\/\/|(\/\*)?\*|#)\s*/g.test(t)
          let isJoinDot = _.endsWith(tTrim, '.' + lastTrim) ||
            _.startsWith(tTrim, lastTrim + '.')
          if(!isJoinDot && last) {
            // ...]
            // if(!isMutipleLines && _.endsWith(t, ']') && _.size(tTrim) > 1) {
            //   return r('...]')
            // }
            
            // xx(...)
            if(!isMutipleLinesLast &&
              !isNotes &&
              _.endsWith(lastTrim, ')') &&
              lastEncode.includes(firstWord)
            ) {
              if(isNotSame(last)) {
                await f.selectTextInSelection(last, t, true)
                return r('xx(...)')
              }
            }
            // xx.xx
            if(_.includes(lastTrim, '.') && !_.startsWith(t, last + '(')) {
              if(isNotSame(last)) {
                if(/.\..$/g.test(lastEncode)) {
                  await f.selectTextInSelection(last, t, true)
                  return r('xx.xx')
                }
              }
            }
          }
          // (...)
          if(hasCharLast &&
            lastTrim !== tTrim &&
            _.includes(tTrim, '(') &&
            new RegExp(`\\(.*${_.escapeRegExp(last)}.*\\)`, 'g').test(t)) {
            let dest = _.first(t.match(new RegExp(`(?<=\\().*?${_.escapeRegExp(last)}.*?(?=\\))`, '')) || [])
            if(isNotSame(dest)) {
              await f.selectTextInSelection(dest, t, true)
              return r('(...)')
            }
          }
          
          // [...]
          if(!_.isEmpty(lastTrim) &&
            lastTrim !== tTrim &&
            _.includes(t, `[${last}]`)) {
            if(isNotSame(last)) {
              await f.selectTextInSelection(last, t, true)
              return r('[...]')
            }
          }
          
          // = value
          if(last && new RegExp(`(?<![!=><])=(?![=>])\\s*${_.escapeRegExp(last)}`, 'g').test(t)) {
            if(isNotSame(last)) {
              await f.selectTextInSelection(last, t, true)
              return r('= value')
            }
          }
          
          // 上面单行以内 ----------------------------------------------------
          // 单行
          if(last) {
            if(!_.includes(last, `\n`) &&
              tTrim === last &&
              isMutipleLines &&
              !/,\s*$/g.test(t) &&
              !/^[\u4E00-\u9FA5A-Za-z0-9_.]+$/g.test(lastTrim)) {
              if(f.isCs() && lastTrim === ';') {
                await f.selectTextInSelection(tTrim, t)
                return r(f.t('Single line'))
              }
              if(isNotSame(last) && /[^\p{P}]/gu.test(last)) {
                await f.selectTextInSelection(last, t)
                return r(f.t('Single line'))
              }
            }
          }
          
          
          // foreach (var e in Regex.xx(head)) {
          //                   └──── Regex.xx(head)
          if(!isJoinDot &&
            !_.endsWith(lastTrim, '}') &&
            _.includes(t, '\n') &&
            isEntireLast &&
            !_.includes(lastEncode, '\n')) {
            if(isNotSame(last)) {
              await f.selectTextInSelection(last, t, true)
              return r(f.t('Expression'))
            }
          }
          
          // py: def
          if(/^\s*def /g.test(t)) {
            return r('def xxx')
          }
          
          
          // 多行注释
          if(!/^(\s*\/\/.*\r?\n){2,}$/g.test(t) && /^(\s*\/\/.*\r?\n){2,}$/g.test(last)) {
            await f.selectTextInSelection(last, t, true)
            return r(f.t('Multiline comment'))
          }
          
          // \n{...}
          if(/^\s*\{[\s\S]+\}\s*$/g.test(last) && new RegExp(`\\r?\\n\\s*${_.escapeRegExp(last)}`, 'g').test(t)) {
            await f.selectTextInSelection(last, t, true)
            return r('{...}')
          }
          
          
          // xx(\n ...)
          if(_.endsWith(_.trimEnd(last), `)`) &&
            _.includes(last, '\n') &&
            new RegExp(`^.+${_.escapeRegExp(last)}`, 'g').test(t)) {
            
            let nn = _.size(_.split(t, /\r?\n/g))
            let {t:tt, n} = await f.ctrlWUntil(t => {
              return true
            })
            if(nn == _.size(_.split(tt, /\r?\n/g)) && /^\s*(new|await) /g.test(tt)) {
              return r('xx(\\n ...)')
            } else {
              await f.ctrlShiftW(1)
              return r('xx(\\n ...)')
            }
          }
          
          // ...)
          if(!isNotes && (f.isPy()) && _.endsWith(_.trimEnd(t), `)`) && _.includes(t, '(')) {
            let lines = _.split(_.trimEnd(t), /\r?\n/g)
            if(_.first(_.first(lines).match(/^\s*/g)) === _.first(_.last(lines).match(/^\s*/g)) &&
              (_.size(lines) < 3 || _.size(_.first(lines[1].match(/^\s*/g))) > _.size(_.first(_.last(lines).match(/^\s*/g))))) {
              if(_.endsWith(f.encoderString(_.last(lines)), `)`) &&
                !_.startsWith(t, `{`) &&
                t !== ')') {
                return r('...)')
              }
            }
          }
          
          
          // []
          if(_.startsWith(t, '[') && _.endsWith(t, '[') && _.includes(t, `,`)) {
            let dest = _.replace(t, /(^\s*\[|\]\s*$)/g, '')
            if(isNotSame(dest)) {
              await f.selectTextInSelection(dest, t)
              return r('[xx,xx] body')
            }
            return r('[xx,xx]')
          }
          
          
          // xx || yy
          if((_.includes(tEncode, '||') && !_.includes(lastEncode, '||')) ||
            (_.includes(tEncode, '&&') && !_.includes(lastEncode, '&&'))) {
            if(!(last.includes('\n') && !/(\|\||&&)/g.test(last)) && isNotSame(last)) {
              await f.selectTextInSelection(last, t, true)
              return r(f.t('Partial condition'))
            }
          }
          
          // <xml>
          if(_.includes(t, '\n') && /^\s*<[\s\S]*>\s*$/g.test(t)) {
            return r('<xml>')
          }
          
          // case inner
          if(/^\s*case /g.test(t) &&
            !/break;?$/g.test(lastTrim) &&
            lastTrim !== 'case') {
            let dest = _.replace(t, /(^\s*case.*\r?\n|\r?\n\s*break;?\s*$)/g, '')
            if(isNotSame(dest)) {
              await f.selectTextInSelection(dest, t)
              return r('case inner')
            }
          }
          
          // case
          if(/^\s*(case|default)\b.*:([\s\S]*\r?\n){2,}/g.test(t)) {
            return r('case')
          }
          
          if(['else', 'if'].includes(t)) {
            await f.ctrlShiftW()
            startLine = await f.ctrlC()
            startLine = _.replace(startLine, /\r?\n/g, '')
            await f.ctrlW()
          }
          
          // if else
          if(/^\s*\b(if|else)\b[\s\S]+}\s*$/g.test(t)) {
            
            // else if
            if(startLine && /\belse\s+if\b/g.test(t)) {
              let lines = _.split(t, /\r?\n/g)
              let ls = []
              let startSpaces
              for(let line of lines || []) {
                if(!_.size(ls) && line === startLine) {
                  ls.push(_.replace(line, /^\s*}?/g, ''))
                  startSpaces = _.first(line.match(/^\s*/) || [])
                } else if(_.size(ls)) {
                  if(_.startsWith(line, startSpaces + '}')) {
                    
                    if(last === 'if') {
                      ls.push(_.first(line.match(/^\s*}\s*else\s*/) || []))
                    } else {
                      ls.push(_.first(line.match(/^\s*}/) || []))
                    }
                    break
                  } else {
                    ls.push(line)
                  }
                }
              }
              
              let dest = _.join(ls, _.includes(t, '\r') ? '\r\n' : '\n')
              if(dest && isNotSame(dest)) {
                await f.selectTextInSelection(dest, t)
                if(last === 'else') {
                  return r('else if ...')
                } else if(last === 'if') {
                  return r('if ... else')
                }
              }
            }
            
            
            if(/^\s*else /g.test(t)) {
              await f.selectTextInSelection(_.replace(t, /\r?\n$/g, ''), t)
              return r('else')
            }
            
            if(lastTrim === 'else' &&
              !lastEncode.includes('else if') &&
              /^\s*if\b/g.test(t)
            ) {
              let dest = _.first(t.match(/(?<=^\s*)if\b[\s\S]+} else /) || [])
              if(dest && isNotSame(dest)) {
                await f.selectTextInSelection(dest, t)
                return r('if ... else')
              }
            }
            
            return r('if else')
          }
          
          
          // switch
          if(/^\s*(switch|try)\s*[{(][\s\S]+\}\s*$/g.test(t)) {
            return r('switch|try')
          }
          
          // await
          if(/^\s*await\s[\s\S]+\)\s*$/g.test(t)) {
            return r('await')
          }
          
          
          // while
          if(/^\s*(while|do)\s/g.test(t)) {
            return r('while')
          }
          
          
          // function
          if(/^.*\)\s*\{\s*\r?\n/g.test(t)) {
            return r('fn (){...}')
          }
          
          
          // {x.xx}
          if(/\{[a-zA-Z$_][a-zA-Z$0-9_.]*\}$/g.test(t)) {
            if(isNotSame(last)) {
              await f.selectTextInSelection(last, t, true)
              return r('{ xxx }')
            }
          }
          
          // ...}
          if(!isJoinDot &&
            /}[^A-Za-z0-9]*$/g.test(t) &&
            _.size(_.trim(last)) > 1
          ) {
            let t_ = _.replace(_.trim(last), /\r/g, '')
            if(_.startsWith(t_, `{`)) {
              if(/^{\s*['" \uA4E00-\u9FA5A-Za-z0-9_]+\s*[,:]/g.test(t_)) { // obj
                let dest = _.replace(t_, /(^\s*\{\s*(\s*(\/\/|(\/\*)?\*|#)\s*.*)?\r?\n|\r?\n *\}$)/g, '')
                if(isNotSame(dest)) {
                  await f.selectTextInSelection(dest, t)
                  return r('obj body')
                }
                return r('obj')
              } else {
                return r('...}')
              }
            } else if(/(\{\s*(\s*(\/\/|(\/\*)?\*|#)\s*.*)?|&&|\|\|)\s*(\r?\n|$)/g.test(last)) {
              if(isNotSame(last) && tTrim !== _.trim(selection) && tTrim !== lastTrim) {
                await f.selectTextInSelection(last, t, true)
                return r('...}')
              }
            } else if(f.isRs()) {
              return r('...}')
            }
          }
          
          

          
          // { \n }
          if(/.*\{\s*\r?\n[\s\S]+\};?\s*$/g.test(last) && _.endsWith(t, last)) {
            if(isNotSame(last)) {
              await f.selectTextInSelection(last, t, true)
              return r('{ \\n }')
            }
          }
          
          // md color
          let color = _.first(t.match(new RegExp(`(?<left>(\\*\\*|\\+\\+|--|//|\\?\`)).*?${_.escapeRegExp(last)}.*?\\k<left>`, 'g')) || [])
          if(color) {
            await f.selectTextInSelection(color, t)
            return r('.md color')
          }
          // md ----------------------------
          if(f.isEditMd()) {
            
            // color
            let brace = _.first(t.match(new RegExp(`\\(.*?${_.escapeRegExp(last)}.*?\\)`, 'g')) || [])
            if(brace) {
              await f.selectTextInSelection(brace, t)
              return r('.md (...)')
            }
            
            
            // 单行
            if(!_.includes(last, `\n`) && isMutipleLines) {
              if(isNotSame(last)) {
                await f.selectTextInSelection(lastTrim, t)
                return r(f.t('.md single line'))
              }
            }
            
            // 标题 公式
            if(/^[#$]/g.test(t)) {
              return r('.md #... $...')
            }
          } // -----------------------------
        }
        
        
        let breakInfo = await isBreak()
        lastSelection = null
        if(breakInfo) {
          // language=HTML
          f.info(`
            ${f.t('Selected:')} ${breakInfo}
          `, false, {tag: 'ctrl+ctrl'})
          lastSelection = _.replace(await f.ctrlC(), /\r?\n/g, '\n')
          lastSelectionTime = new Date()
          last = t
          break
        }
        last = t
      }
      
      
      break
  }
  
  if(isCode) {
    let t = await f.ctrlC()
    if(!_.includes(_.trimEnd(t), `\n`)) {
      t = _.trim(t)
    }
    f.clipboardTemp = t
  }
}








