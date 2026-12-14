/// - null28 自锁29 ↑↑↑
// @id 4fHzFlMwox5LUSBLsEnqfs
import * as keyToKeyModule from "../../0-0/semicolon/1/~key-to-key.js";
import * as caseJsModule from "../../0-0/semicolon/1/keyword/case.js";
import _ from "lodash";

const {getMatch} = keyToKeyModule
const {match} = caseJsModule


export function negate(argStr) {
  let express = argStr.trim()
  express = f.encodeString(express)
  let hasAndOr = /(\|\||&&)/.test(express)
  if(hasAndOr) {
    if(/^!\(.*\)$/g.test(express)) {
      express = express.substring(2, _.size(express) - 1)
    } else {
      if(f.isPy()) {
        express = `not (${express})`
        if(_.trim(f.beforeLastExpression)) {
          express = f.keepSpace + ' ' + express
        }
      } else {
        express = `!(${express})`
      }
    }
  } else if(express.includes('!==')) {
    express = express.replace('!==', '===')
  } else if(express.includes('===')) {
    express = express.replace('===', '!==')
  } else if(express.includes('!=')) {
    express = express.replace('!=', '==')
  } else if(express.includes('==')) {
    express = express.replace('==', '!=')
  } else if(express.includes('>=')) {
    express = express.replace('>=', '<')
  } else if(/(?<![=-])>/g.test(express)) {
    express = express.replace('>', '<=')
  } else if(express.includes('<=')) {
    express = express.replace('<=', '>')
  } else if(express.includes('<')) {
    express = express.replace('<', '>=')
  } else {
    if(_.startsWith(express, '!')) {
      express = express.substring(1)
    } else {
      if(express.includes(' ')) {
        express=`(${express})`
      }
      
      express = (f.isPy() ? 'not ' : '!') + express
      if(f.isPy() && _.trim(f.beforeLastExpression)) {
        express = f.keepSpace + ' ' + express
      }
    }
  }
  
  let r = f.decodeString(express)
  if(/^!\([A-Za-z0-9()$_\[\] ,.]+\)$/g.test(r)) {
    r = '!'+r.substring(2, _.size(r)-1)
  }
  
  return r
}


// 通用
export async function main({argStr, child}) {

  let {beginSpaceStr, lastExpression, surplusNoLastExpression, argStrTrim} = f.parseArgs(argStr)
  let hasIndex = /^([a-zA-Z$_][a-zA-Z$0-9_.]*)?index$/gi.test(argStrTrim) ||
    /^index([a-zA-Z$_][a-zA-Z$0-9_.]*)?$/gi.test(argStrTrim)
  if(!f.has28 && hasIndex) {
    if(!f.endsWithSpace) {
      argStrTrim += f.isJs() ? ' !== -1' : ' != -1'
    } else {
      argStrTrim += f.isJs() ? ' === -1' : ' == -1'
    }
    f.trimmedArgText = argStrTrim
  }


  if(f.has28) {
    switch(f.editCodeType) {
      case 'java':
      case 'cs':
        argStr = argStrTrim + (f.endsWithSpace ? ' != null ' : ' == null')
        break
      default:
        break
    }
  }


  function inputElsePy() {
    let express = argStr.trim()
    let hasAndOr = /.*\b(and|or)\b.*/.test(express)
    if(hasAndOr) {
      express = `(${express})`
    }

    if(!express) {
      f.inputCode(f.leadingWhitespace.substring(4) + `
          else:
              ${f.end}
      `)
      return
    }


    // language=Python
    f.inputCode(`
        if ${negate(express)}:
            ${f.end}
    `)
  }

  async function inputElse() {
    if(/}\s*$/g.test(argStr)) {
      f.inputCode(argStr + ' ' + `
        else {
          ${f.end}
        }
      `)
      f.setCallPosition()
    } else {
      if(/\s*if\s+/g.test(argStr)) {
        argStr = _.replace(argStr, /(?<=^\s*if\s+\().*(?=\))/g, v => {
          return negate(v)
        })
        
        // language=HTML
        f.inputCode(`
          ${argStr}
        `)
        
        return
      }
      
      this.end = ''
      let search = _.trim(f.search)
      if(['e', 'else'].includes(search) &&
        f.endsWithSpace &&
        /\s*[a-zA-Z$_][a-zA-Z$0-9_.]*\s*/g.test(argStr)) {
        this.end = `${argStrTrim} = !${argStrTrim}${f.endSemicolonSure}`
      }
      if(f.argStrEnd) {
        // language=text
        await f.inputSync(`
          if(${negate(_.isEmpty(_.trim(argStr)) ? f.n1 : argStr)}) ${f.keepSpace}
        `)
        f.setCallPosition()
        return
      }
      // language=JavaScript
      f.inputCode(`
        if(${negate(_.isEmpty(_.trim(argStr)) ? f.n1 : argStr)}) {
          ${this.end}__emptyRemove__
          ${f.end}
        }
      `)
      
      f.setCallPosition()
    }
  }

  function inputIfElse() {
    // language=JavaScript
    f.inputCode(`
      if(${argStr.trim() || f.n0}) {
        ${f.n1}
      } else {
        ${f.n2}
      }
    `)
    f.setCallPosition()
  }

  function inputIfElsePy() {
    // language=Python
    f.inputCode(`
        if ${argStr.trim()||f.n0}:
            ${f.n1}
        else:
            ${f.n2}

    `)
    f.setCallPosition()
  }

  function elseIf() {
    this.isChange = false
    if(/\{\s*$/g.test(surplusNoLastExpression)) {
      this.isChange = true
      surplusNoLastExpression = _.replace(surplusNoLastExpression, /\S.*/g, '}')
    } else if(_.isEmpty(_.trim(surplusNoLastExpression))) {

      // language=JavaScript
      f.inputCode(`
        if(${argStr ? argStr.trim() : '[[0]]'}) {
          ${f.n1}
        } else if(${f.n2}) {
          ${f.n3}
        }
      `)
      f.setCallPosition()
      return
    }

    if(this.isChange) {
      f.inputCode(_.trimEnd(surplusNoLastExpression) + ' ' + `
        else if(${lastExpression || f.n1}){
          ${f.end}
      `)
      f.setCallPosition()
      return
    } else {
    f.inputCode(_.trimEnd(surplusNoLastExpression) + ' ' + `
      else if(${lastExpression || f.n1}){
        ${f.end}
      }
    `)
    }
    f.setCallPosition()
  }
  
  this.lockSelf='__emptyRemove__'
  if(f.has29 && /[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(f.lastExpression) && !f.encodeString(f.lastExpression).includes(' ')){
    this.lockSelf=`${f.lastExpression} = !${f.lastExpression}${f.endSemicolon}`
  }

  switch(child) {
    // region go -------------------------------------------------------
    case 'if ':
      // >>> go
      if(['err'].includes(argStrTrim)) {
        f.inputCode(`
          if err != nil {
            ${f.end}
          }
        `)
        break
      }
      if(_.startsWith(argStrTrim, 'err')) {
        f.inputCode(`
          if ${argStrTrim || '[[expression]]'}; err != nil {
            ${f.end}
          }
        `)
      } else {
        // language=JavaScript
        f.inputCode(`
          if ${argStrTrim || '[[expression]]'} {
            ${f.end}
          }
        `)
      }

      break

    case 'iferr':
      // >>> go
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if ${lastExpression || 'err'} != nil {
          ${f.end}
        }
      `)
      break
    case 'ifok':
      // >>> go
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if ${lastExpression || 'ok'} {
          ${f.end}
        }
      `)
      break
    case 'else  ':
      // >>> go
      f.inputCode(`
        if !${argStr.trim()} {
          ${f.end}
        }
      `)
      break
    // endregion

    // region if
    case 'i':
      // >>> py
      if(f.hasChildWord('n|null|none')) {
        this.noneStr = ' is None'
        if(f.endsWithSpace) {
          // language=Python
          f.inputCode(`
              if ${argStr.trim() || f.end} is not None:
                  ${f.end}
              ${f.keepSpace}
          `)
          return
        }
      }
      this.other = _.trim(_.first(f.search.match(/-?(0|[1-9]\d*)(\.\d+)?\s*/g)))
      if(/^\d+$/g.test(this.other)) {
        this.countLinesIn = parseInt(this.other)
        this.other = null
      }
      if(_.isNumber(this.countLinesIn) || this.key) {
        f.afterPosition = async () => {
          await f.moveLinesIntoBlock(this.countLinesIn || this.key, 1)
        }
      }


      if(_.endsWith(f.search, '  ')) {
        inputIfElsePy()
        return
      }
      if(f.endsWithSpace) {
        inputElsePy()
        return
      }
    case 'if      ':
      // >>> py
      // language=Python
      f.inputCode(beginSpaceStr + `
          if ${argStr.trim() || f.end}${this.noneStr}:
              ${f.end}
          ${f.keepSpace}
      `)

      break
    case '突变 变化':
      // <<< [^=]=\s*$
      let expression = _.replace(argStr, /=/g, f.isJs() ? '!==' : '!=')
      f.inputCode(beginSpaceStr + `
        if (${_.trim(expression)}){
          ${argStr}${f.end}
        }
      `)
      break
    case 'i ':
      // xx.i ➞ if(xx){...}
      // [xx.i ] ➞ if(!xx){...}
      // [xx.i  ] ➞ if(xx){...}else{...}
      // }.i ➞ } else if
      // xx.i2 ➞ if(xx){down 2 lines}
      // xx.i key ➞ if(xx){down to key lines}
      this.other = _.trim(_.first(f.search.match(/-?(0|[1-9]\d*)(\.\d+)?\s*/g)))
      let countLinesIn // 包裹行数(非空行数) 0: 当前块剩余行
      if(/^\d+$/g.test(this.other)) {
        countLinesIn = parseInt(this.other)
        this.other = null
      }
      if(!this.other) {
        if(f.hasChildWord('null', 'none')) {
          this.other = f.isPy() ? 'None' : (f.isC() ? 'NULL' : 'null')

        } else if(f.isJs() && f.hasChildWord('undefined')) {
          this.other = 'undefined'
        }
      }

      let searchArg = _.trim(f.search.substring(1))
      if(!this.other && searchArg) {
        this.key = f.search = searchArg
      }


      if(!_.isNil(countLinesIn) || this.key) {
        f.afterPosition = async () => {
          await f.moveLinesIntoBlock(countLinesIn || this.key, 2)
        }
      }


      let isEndBlock = /^\s*}\s*$/g.test(argStr)
      if(isEndBlock) {
        elseIf.call(this)
        return
      }


      if(/\([^)]*$/g.test(f.trimmedArgText)) { // isNotSame(t.i)  ➞ isNotSame(t..i)
        // language=HTML
        await f.scriptSync(`
          left
          shift end
        `)
        f.argText = await f.ctrlC()
        f.argText = _.replace(f.argText, argStr + '.' + f.search, argStr)
        argStr = f.argText
        f.initArgStr()
        argStrTrim = f.trimmedArgText
      }

      if(this.other) {
        if(f.isJs()) {
          argStr = argStrTrim + ' === ' + this.other
          argStrTrim += ' === ' + this.other

          if(this.other === 'null') {
            argStrTrim = `_.isNil(${f.trimmedArgText})`
            argStr = argStrTrim
          }
        } else {
          argStr = argStrTrim + ' == ' + this.other
          argStrTrim += ' == ' + this.other
        }
      }
      
      
      if(f.hasChildWord('true')) {
        this.r = ` return ${f.isPy() ? 'True' : 'true'}${f.endSemicolon}`
      } else if(f.hasChildWord('false')) {
        this.r = ` return ${f.isPy() ? 'False' : 'false'}${f.endSemicolon}`
      } else if(f.hasChildWord('return')) {
        this.r = ` return${f.endSemicolon}`
      } else if(f.hasChildWord('continue')) {
        this.r = ` continue${f.endSemicolon}`
      } else if(f.hasChildWord('break')) {
        this.r = ` break${f.endSemicolon}`
      }
      
      
      if(this.r) {
        if(f.endsWithSpace) {
          // language=HTML
          await f.inputSync(`
            if(${negate(argStrTrim) || '[[expression]]'})${this.r}
          `)
          break
        }
        // language=HTML
        await f.inputSync(`
          if(${argStrTrim || '[[expression]]'})${this.r}
        `)
        break
      }

      if(_.endsWith(f.search, '  ')) {
        inputIfElse()
        break
      } else if(f.endsWithSpace && !hasIndex) {
        await inputElse.call(this, this.r)
        break
      }
 
    case 'if   ':
      // >>> java
      
      if(f.argStrEnd) {
        // language=text
        await f.inputSync(`
          if(${argStrTrim || '[[expression]]'}) ${f.keepSpace}
        `)
        break
      }
      // language=JavaScript
      f.inputCode(`
        if(${argStrTrim || '[[expression]]'}) {
          ${this.lockSelf}
          ${f.end}
        }
      `)
      break
    case 'if':
      // language=JavaScript
      f.inputCode(f.startSpaceStr + `
        if(${argStrTrim || '[[expression]]'}) {
          ${this.lockSelf}
          ${f.end}
        }
      `)
      break
    // endregion

    // region if null
    case 'ifNull':
      // >>> java|cs
      f.inputCode(f.startSpaceStr + `
        if(${argStrTrim} ${f.endsWithSpace ? '!=' : '=='} null){
          ${f.end}
        }
      `)
      break
    case 'ifNull ':
      // >>> js
      // language=JavaScript
      f.inputCode(f.startSpaceStr + `
        if(_.isNil(${argStrTrim})) {
          ${f.end}
        }
      `)
      break
    // endregion

    // region if break
    case 'ifBreak': {
      // >>> py
      let express = argStr.trim()
      let hasAndOr = /.*\b(and|or)\b.*/.test(express)
      if(hasAndOr) {
        express = `(${express})`
      }
      f.inputCode(`
          if ${express}: break

      `)

      break
    }
    case 'ifBreak    ': {
      // >>> go
      let express = argStr.trim()
      let hasAndOr = /.*\b(and|or)\b.*/.test(express)
      if(hasAndOr) {
        express = `(${express})`
      }
      f.inputCode(`
        if ${express} { break }
      `)

      break
    }
    case 'ifBreak   ': {
      // >>> js
      f.inputCode(`if(${f.endsWithSpace ? negate(argStr.trim()) : argStr.trim()}) break${f.endSemicolon}`)
      break
    }
    case 'ifBreak  ': {
      f.inputCode(`if(${f.endsWithSpace ? negate(argStr.trim()) : argStr.trim()}) break${f.endSemicolon}`)
      f.input.script('return')
      break
    }
    // endregion
    case 'ifNone':
      // >>> py
      this.noneStr = ''
      // language=Python
      f.inputCode(beginSpaceStr + `
          if ${argStr.trim() || f.end} is None:
              ${f.end}

      `)

      break
    case 'ifNotNone':
      // >>> py
      this.noneStr = ''
      // language=Python
      f.inputCode(beginSpaceStr + `
          if ${argStr.trim() || f.end} is not None:
              ${f.end}

      `)

      break
    // region if return
    case 'ifReturn': {
      // >>> py
      let express = argStr.trim()
      let hasAndOr = /.*\b(and|or)\b.*/.test(express)
      if(hasAndOr) {
        express = `(${express})`
      }
      f.inputCode(`
          if ${f.endsWithSpace ? negate(express) : express}: return

      `)

    }
      break
    case 'ifReturnTrue': {
      // >>> py
      let express = argStr.trim()
      let hasAndOr = /.*\b(and|or)\b.*/.test(express)
      if(hasAndOr) {
        express = `(${express})`
      }
      f.inputCode(`
          if ${express}: return True
          
      `)

    }
      break
    case 'ifReturnFalse': {
      // >>> py
      let express = argStr.trim()
      let hasAndOr = /.*\b(and|or)\b.*/.test(express)
      if(hasAndOr) {
        express = `(${express})`
      }
      f.inputCode(`
        if ${express}: return False
        
      `)
    }
      break
    case 'ifReturn  ': {
      // >>> js
      let re = `if (${f.endsWithSpace ? negate(argStr) : argStr.trim()}) return`
      f.inputCode(re)
      break
    }
    case 'ifReturnTrue  ': {
      // >>> js
      let re = `if (${argStr.trim()}) return true`
      f.inputCode(re)
      break
    }
    case 'ifReturnFalse  ': {
      // >>> js
      let re = `if (${argStr.trim()}) return false`
      f.inputCode(re)
      break
    }
    case 'ifReturn ': {
      let re = `if (${argStr.trim()}) return;`
      f.inputCode(re)
      break
    }
    case 'ifnr ifNullReturn ': {
      let re = `if (${argStr.trim()} ==${f.isJs()&&'='} ${f.isPy() ? 'None' : (f.isC() ? 'NULL' : 'null')}) return${f.endSemicolon}`
      f.inputCode(re)
      break
    }
    case 'ifReturnTrue ': {
      let re = `if (${argStr.trim()}) return true;`
      f.inputCode(re)
      break
    }
    case 'ifReturnFalse ': {
      let re = `if (${argStr.trim()}) return false;`
      f.inputCode(re)
      break
    }
    // endregion

    // region if continue
    case 'ifContinue': {
      // >>> py
      let express = argStr.trim()
      let hasAndOr = /.*\b(and|or)\b.*/.test(express)
      if(hasAndOr) {
        express = `(${express})`
      }
      f.inputCode(`
          if ${express}: continue
      `)

      break
    }
    case 'ifContinue   ': {
      // >>> go
      let express = argStr.trim()
      let hasAndOr = /.*\b(and|or)\b.*/.test(express)
      if(hasAndOr) {
        express = `(${express})`
      }
      f.inputCode(`
        if ${express} { continue }
      `)

      break
    }
    case 'ifContinue  ':
      // >>> js
      if(!f.isEditFast() || !_.isEmpty(_.trim(argStr))) {
        let re = `if (${f.endsWithSpace ? negate(argStrTrim) : argStr.trim()}) continue`
        f.inputCode(re)
        f.input.script('return')

        break
      }
    case 'ifcase':
      // >>> ^fastjs(-runtime)?\b.*\.(js|mjs|cjs)\b
      let {text, matches, n} = await getMatch(match, null, argStr)
      // language=HTML
      await f.scriptSync(`
        shift ctrl w (${n + 15})
      `)

      let caseStr = _.first(matches)
      caseStr = _.last(_.split(caseStr, / ❄ /g))
      let arr = []
      let ss = _.split(caseStr, /\s+/g)
      ss.shift()
      ss = _.map(ss, (v, k) => {
        v = _.replace(v, /(\((?<children>.*?)\)(?<suffix>[\u4e00-\u9fa5]+)|(?<prefix>[\u4e00-\u9fa5]+)\((?<children2>.*?)\))/g, function() {
          let v = _.get(arguments, `0`)
          _.chain(arguments).values().forEach((group, i) => {
            let prefix = _.get(group, `prefix`)
            let suffix = _.get(group, `suffix`)
            if(prefix) {
              let children2 = _.get(group, `children2`)
              if(!/[\u4e00-\u9fa5]/g.test(children2)) {
                arr.push(prefix)
                arr.push(children2)
              }
              let ss = _.split(children2, /[/\\|]/g)
              ss = _.map(ss, (v, k) => {
                if(/[\u4e00-\u9fa5]/g.test(v)) {
                  return prefix + v + ' ' + v
                }
                return v
              })
              v = _.join(ss, '|')
            } else if(suffix) {
              let children = _.get(group, `children`)
              if(!/[\u4e00-\u9fa5]/g.test(children)) {
                arr.push(children)
                arr.push(suffix)
              }
              let ss = _.split(children, /[/\\|]/g)
              ss = _.map(ss, (v, k) => {
                if(/[\u4e00-\u9fa5]/g.test(v)) {
                  return v + ' ' + v + suffix
                }
                return v
              })
              v = _.join(ss, '|')
            }
          }).value()

          return v
        })
        return v
      })

      // 关键字过滤
      if(_.includes(f.search, ' ')) {
        let keyword = _.last(_.split(f.search, /\s+/g))
        let ss_ = []

        for(let e of ss || []) {
          if(await f.matchPinyin(e, keyword, true)) {
            ss_.push(e)
          }
        }

        if(_.size(ss_) > 0) {
          ss = ss_
        }
      }

      ss.push(...arr)
      matches = _.uniq(ss)

      // region addCmd
      let sampleStr = '[简单] '

    function getRun(match, {hasProp} = {}) {
      return () => {
        let isSimple = _.startsWith(match, sampleStr) || !hasProp
        if(isSimple) {
          match = _.replace(match, sampleStr, '')
        }
        match = _.replace(match, /\*/g, '')

        if(/[\u4e00-\u9fa5]/g.test(match)) {
          let ss = _.split(match, /[\\/|]/g)
          let isPaired = true
          _.forEach(ss, (v, i) => {
            if(i % 2 === 0) {
              if(/[\u4e00-\u9fa5]+/g.test(v)) {
                isPaired = false
                return false
              }
            } else {
              if(!/[\u4e00-\u9fa5]+/g.test(v)) {
                isPaired = false
                return false
              }
            }
          })

          if(isPaired) {
            let arr = []
            _.chain(ss).chunk(2).forEach(([en, cn], i) => {
              let ifStr = `
                if (f.hasChildWord('${en}') || await f.matchPinyinInSearch('${cn}')) {
                  this.arr.push(\`[[${i + 1}]]\`)
                }
              `
              arr.push(_.trim(ifStr))
            }).value()
            f.inputCode(`
              ${_.join(arr, ' else ')}
            `)
            return
          }


          let arr = []
          _.forEach(ss, (v, i) => {

            if(/[\u4e00-\u9fa5]/g.test(v)) {
              let ifStr = `
                if (await f.matchPinyinInSearch('${v}')) {
                  this.arr.push(\`[[${i + 1}]]\`)
                }
              `
              arr.push(_.trim(ifStr))

            } else {
              // language=JavaScript
              let ifStr = `
                if(f.hasChildWord('${v}')) {
                  this.arr.push(\`[[${i + 1}]]\`)
                }
              `
              arr.push(_.trim(ifStr))
            }
          })

          f.inputCode(`
            ${_.join(arr, ' else ')}
          `)
        } else {
          let ss = _.split(match, /[\\/|]/g)
          let arr = []
          _.forEach(ss, (v, i) => {
            if(['-'].includes(v)) return

            if(isSimple) {
              // language=JavaScript
              let ifStr = `
                if(f.hasChildWord('${v}')) {
                  [[${v}_]]
                }
              `
              arr.push(_.trim(ifStr))
            } else {
              // language=JavaScript
              let ifStr = `
                if(f.hasChildWord('${v}')) {
                  this.arr.push(\`\${this.propName}'${v}'\`)
                }
              `
              arr.push(_.trim(ifStr))
            }
          })

          if(isSimple) {
            // language=JavaScript
            f.inputCode(`
              ${_.join(arr, ' else ')}
            `)
          } else {
            // language=JavaScript
            f.inputCode(`
              this.propName = '${f.end}'
              if(this.propName) this.propName += '='
              ${_.join(arr, ' else ')}
            `)
          }
        }
      };
    }

    function addCmd(match) {
      if(['-'].includes(match)) return

      let isEn = !/[\u4e00-\u9fa5]+/g.test(match)

      f.addRun({
          name: `${match} ➞ if match keyword`,
          isShowLater: false,
          isDefault: true,
        run: getRun(match)
      })

      if(isEn) {
        f.addRun({
            name: `${match} prop ➞ if match keyword`,
            isShowLater: false,
            isDefault: true,
          run: getRun(match, {hasProp: true})
        })
      }
    }

      // endregion

      if(_.size(matches) === 1) {
        getRun(matches[0])()
        break
      }

      _.forEach(matches, (match, i) => {
        if(_.includes(text, `f.matchPinyinInSearch('${match}')`)) return
        if(_.includes(text, `f.hasChildWord('${match}')`)) return


        if(/[\\/|]/g.test(match) && !/[\u4e00-\u9fa5]/g.test(match)) {
          addCmd(`${sampleStr}${match}`)
        }
        addCmd(match)
      })


      break
    case 'ifContinue ': {
      let re = `if (${argStr.trim()}) continue;`
      if(f.endsWithSpace){
        re = `if (${negate(argStr.trim())}) continue;`
      }

      f.inputCode(re)
      f.input.script('return')

      break
    }
    // endregion

    // region ifElse
    case 'ifElse':
      // >>> py
      inputIfElsePy()
      break
    case 'ifElse ':
      inputIfElse()
      break

    // endregion

    // region else
    case 'else':
      // >>> py

      inputElsePy()
      break
    case 'else ':
      await inputElse.call(this)
      break
    // endregion

    // region ifelif
    case 'ifelif':
      // language=JavaScript
      f.inputCode(`
        if(${argStr ? argStr.trim() : '[[0]]'}) {
          ${f.n1}
        } else if(${f.n2}) {
          ${f.n3}
        }
      `)

      break
    case 'ifIndex':
      // language=JavaScript
      f.inputCode(`
        if(${argStr ? argStr.trim() : '[[0]]'} != -1) {
          ${f.n1}
        }
      `)

      break

    // endregion

    // region elseif
    case 'elseif elif':
      //  >>> py
      f.inputCode(f.leadingWhitespace + `
          elif ${argStr.trim() || f.n1}:
              ${f.end}
      `)
      break

    case 'elseif elif  ':
      elseIf.call(this)

      break

    // endregion

    // region else break
    case 'elsebreak': {
      // >>> py
      let express = argStr.trim()
      let hasAndOr = /.*\b(and|or)\b.*/.test(express)
      if(hasAndOr) {
        express = `(${express})`
      }
      // language=Python
      f.inputCode(`
          if not ${express}:
              ${'break'}

      `)

      break
    }
    case 'elsebreak   ': {
      // >>> js
      f.inputCode(`if (${negate(argStr)}) break`)
      f.input.script('return')

      break
    }
    case 'elsebreak  ': {
      f.inputCode(`if (${negate(argStr)}) break;`)
      f.input.script('return')

      break
    }
    // endregion

    // region elser elsereturn
    case 'elser elsereturn er': {
      // >>> py
      let express = argStr.trim()
      let hasAndOr = /.*\b(and|or)\b.*/.test(express)
      if(hasAndOr) {
        express = `(${express})`
      }
      f.inputCode(`
          if not ${express}: return
      `)
    }
      break

    case 'elser elsereturn er ': {
      // >>> js
      f.inputCode(`if (${negate(argStr)}) return`)
      f.input.script('return')
      break
    }
    case 'elser elsereturn er  ': {
      f.inputCode(`if (${negate(argStr)}) return;`)
      f.input.script('return')
      break
    }
    case 'elsert ert ': {
      // >>> js
      f.inputCode(`if (${negate(argStr)}) return true`)
      f.input.script('return')
      break
    }
    case 'elsert ert': {
      f.inputCode(`if (${negate(argStr)}) return true;`)
      f.input.script('return')
      break
    }
    case 'elserf erf ': {
      // >>> js
      f.inputCode(`if (${negate(argStr)}) return false`)
      f.input.script('return')
      break
    }
    case 'elserf erf': {
      f.inputCode(`if (${negate(argStr)}) return false;`)
      f.input.script('return')
      break
    }
    // endregion

    // region else continue
    case 'elsecontinue': {
      // >>> py
      let express = argStr.trim()
      let hasAndOr = /.*\b(and|or)\b.*/.test(express)
      if(hasAndOr) {
        express = `(${express})`
      }
      f.inputCode(`
          if not ${express}: continue
      `)

      break
    }
    case 'elsecontinue   ': {
      // >>> js
      f.inputCode(`if (${negate(argStr)}) continue`)
      f.input.script('return')

      break
    }
    case 'elsecontinue ': {
      f.inputCode(`if (${negate(argStr)}) continue;`)
      f.input.script('return')

      break


    }
    // endregion
  }

}











