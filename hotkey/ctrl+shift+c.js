// >> idea64 | clion64 | studio64 | code | devenv | explorer
// @id 53oRTANxLcMm6vJisgGS6X
// 编辑器: 成块选择 (依据缩进+空行)
// 资源管理器: 复制路径
// 仅探测 IDEA / Visual Studio / VS Code 内部资源管理器；未处理时继续原有逻辑


import {fileURLToPath as __fileURLToPath} from 'node:url'
import {dirname as __pathDirname} from 'node:path'

const __filename = __fileURLToPath(import.meta.url)
const __dirname = __pathDirname(__filename)


export async function main({id, context, child}) {
  if(isRunning) return
  isRunning = true
  try {
    await main_(...arguments)
    if(id) await f.responseCommon({id})
  } finally {
    isRunning = false
  }
}


const maxLine = 100

async function tryCopyResourcePath(context) {
  const bridge = f.editorBridge
  if(!bridge?.copySelectedResourcePath) return false
  
  let result
  try {
    result = await bridge.copySelectedResourcePath()
  } catch (error) {
    f.error(`${f.tLong({en: "Explorer path copy probe failed; continuing with Ctrl+Shift+C:", "zh-CN": "资源管理器路径探测失败, 继续执行 Ctrl+Shift+C:", "zh-TW": "檔案總管路徑探測失敗，繼續執行 Ctrl+Shift+C:", es: "La comprobación de la ruta del Explorador falló; se continúa con Ctrl+Shift+C:", ja: "エクスプローラーのパス確認に失敗しました。Ctrl+Shift+C を続行します:", de: "Pfadprüfung im Explorer fehlgeschlagen; Ctrl+Shift+C wird fortgesetzt:", fr: "La vérification du chemin dans l’Explorateur a échoué ; poursuite avec Ctrl+Shift+C :", ko: "탐색기 경로 복사 확인에 실패했습니다. Ctrl+Shift+C로 계속합니다:"})} ${error.message}`, false)
    return false
  }
  
  const data = result?.success === true ? result.data : null
  if(data?.handled !== true) return false
  const paths = Array.isArray(data.paths) ? data.paths.filter(Boolean) : []
  const copied = paths.length > 0 ? (paths.length === 1 ? paths[0] : paths) : data.path
  if(!copied) return false
  f.copyText(copied)
  f.showOk()
  return true
}

async function main_({context, isNest}, upOrDown) {
  const isIde = f.isIdea64() || f.isVisualStudio() || f.isVsCode()
  if(isIde) {
    let {result} = await f.emit('isInputable', {})
    if(!result) {
      if(await tryCopyResourcePath(context)) return true
      return
    }
  } else if(await tryCopyResourcePath(context)) {
    return true
  }
  
  if(f.fast.currentWindow.process === 'explorer') {
    // 复制路径
    let files = await f.ctrlC()
    if(_.size(files) === 1) {
      files = _.first(files)
    }
    if(files) {
      f.copyText(files)
      f.showOk()
    }
    
    return
  }
  // region init
  f.lastRunnedJs = __filename
  let {title, process} = context
  let last = await f.ctrlC()
  let isNoSelection = /^.*?\r?\n$/g.test(last)
  let hasNotNotes = false
  let last_ = last
  last = _.replace(last, /\r?\n$/g, '')
  let selection = isNoSelection ? '' : last
  let lines = _.split(selection, /\r?\n/g)
  if(_.size(lines) > 1) {
    // language=HTML
    // language=HTML
    await f.scriptSync(`
      right
    `)
    await f.shiftUp(_.size(lines))
    await f.sleep(100)
    hasNotNotes = true
    // 校准
    let t_ = await f.ctrlC()
    while (true) {
      if(last_ === t_) break
      let n = _.size(_.split(last_, /\r?\n/g)) - _.size(_.split(t_, /\r?\n/g))
      if(n < 0) {
        n = 0
      }
      n = _.floor(n)
      await f.shiftUp(n)
      let t = await f.ctrlC()
      if(t === t_) break
      t_ = t
    }
  }
  
  let isExpandSelection = _.includes(selection, lastSelection)
  if(!isExpandSelection) {
    lineDownWillWill = null
    lineDownWill = null
    lineUpWill = null
    lineDownBreak = null
    lineUpBreak = null
  }
  lastSelection = selection
  
  let isDownFirst = true
  let countSpaces
  let lastLine
  let temp
  let breakInfo
  let breakMsg
  let hasExpand = false
  let breakUp
  let breakDown
  let blockEndUp = false // 上面已经成块 下面不用继续
  let step = 1
  let that = {}
  // endregion
  // region is
  
  
  function isBlock(line) {
    let r = isBlock_(line)
    if(!that.isBlock) {
      that.isBlock = r
    }
    return r
  }
  
  function isBlock_(line) {
    let firstLine = _.trim(line).match(/^.*(?= *\r?\n?)/g)
    if(f.isPy()) {
      if(!/(:|\band\b|\bor\b)$/g.test(firstLine)) return
    } else {
      if(!/(\{|&&|\|\||:)\s*$/g.test(firstLine)) return
    }
    
    let startSpaces = _.repeat(' ', countSpaces)
    
    let block = _.first(line.match(new RegExp(`^${startSpaces}(for|if|while|switch|try|case)\\b`, 'g')))
    if(block) return _.trim(block)
    
    if(f.isJs()) {
      // lodash for
      if(new RegExp(`^${startSpaces}_\\.for.*`, 'g').test(line)) return '_.for'
      
      // fun
      if(new RegExp(`^${startSpaces}([a-zA-Z$_]+\\s+)*function .*`, 'g').test(line)) return 'function'
    }
  }
  
  
  function isDownWillOut() {
    return countSpaces > 1 && new RegExp(`^${_.repeat(' ', countSpaces-2)}\\S`, 'g').test(lineDownWill)
  }
  
  function isUpWillOut() {
    return countSpaces > 1 && new RegExp(`^${_.repeat(' ', countSpaces-2)}\\S`, 'g').test(lineUpWill)
  }
  
  // endregion
  // region isBreak
  /**
   * 是否触碰边界
   * 返回:
   *  true 不会撤销最后一个行的选择
   *  'xxx' 断点标识
   *  false 继续扩大
   * @param line
   * @param isUp
   * @returns {Promise<string|boolean>}
   * @private
   */
  async function isBreak(line, isUp) {
    let r = await isBreak_(...arguments)
    if(!hasExpand && (!selection || (!r && !_.isEmpty(_.trim(line))))) {
      hasExpand = true
    }
    
    // step
    if(!_.isEmpty(_.trim(line))) {
      let lines
      
      let lastStep = step
      step = (getStartSpacesCount(line) - countSpaces) / 2 + 1
      // in case ➞ step--
      let inCase = false
      if(!isUp && /\r?\n\s*case\b/g.test(temp)) {
        lines = _.split(temp, /\r?\n/g)
        let countSpacesMin = 0
        _.forEachRight(lines, (line, i) => {
          let n = getStartSpacesCount(line)
          
          if(/^\s*(case|default)\b/g.test(line)) {
            if(countSpacesMin > n) {
              inCase = true
            }
            return false
          }
          if(countSpacesMin == 0 || n < countSpacesMin) {
            countSpacesMin = n
          }
        })
      }
      
      if(inCase) {
        step--
      }
      
      if(step < 1) step = 1
      
      // 校准
      if(step == 1 && lastStep > 1) {
        lines = lines || _.split(temp, /\r?\n/g)
        
        if(isUp) {
          let il = 0
          _.forEach(lines, (line, i) => {
            if(_.isEmpty(_.trim(line))) return
            if(getStartSpacesCount(line) <= countSpaces) {
              il = i
            } else {
              return false
            }
          })
          if(il > 0) {
            await f.shiftDown(il + 1)
            line = lines[il + 1]
            for(let i = 0; i < il + 1; i++) {
              lines.shift()
            }
            let hasR = _.includes(temp, '\r')
            temp = _.join(lines, hasR ? '\r\n' : '\n')
            lineUpWill = null
            r = false
          }
        } else {
          let size = _.size(lines)
          
          
          let ir = 0
          _.forEachRight(lines, (line, i) => {
            if(_.isEmpty(_.trim(line))) return
            if(getStartSpacesCount(line) <= countSpaces) {
              ir = _.size(lines) - i - 1
            } else {
              return false
            }
          })
          if(ir > 0) {
            await f.shiftUp(ir)
            line = lines[size - ir - 2]
            lineDownWill = null
            for(let i = 0; i < ir + 2; i++) {
              lines.pop()
            }
            let hasR = _.includes(temp, '\r')
            lines.push('')
            let returnStr = hasR ? '\r\n' : '\n'
            temp = _.join(lines, returnStr)
            r = false
          }
        }
      }
      
    }
    
    
    if(r) {
      step = 1
      if(isUp) {
        breakUp = r
        lineUpBreak = lastLine
        lineUpWill = line
      } else {
        breakDown = r
        let msg = `[ ${r === true ? breakInfo : (breakUp + '  -  ' + r)} ]  ctrl+shift+c`
        breakMsg = msg
        f.info(msg, false, {tag: 'ctrl+shift+c'})
        lineDownBreak = lastLine
        lineDownWill = line
        
        let isSameWillWill = lineDownWillWill && selection && _.includes(_.trimEnd(last), _.trimEnd(selection))
        if(!isSameWillWill) {
          lineDownWillWill = line
          if(_.isEmpty(_.trim(lineDownWillWill))) {
            let t
            let i = 0
            let t_ = new Date()
            while (_.isEmpty(_.trim(lineDownWillWill))) {
              if(new Date() - t_ > 8000) break
              let _t = await copyDown()
              i++
              if(t === _t) break
              t = _t
              lineDownWillWill = _.last(t.match(/.*\r?\n$/g))
            }
            await f.shiftUp(i)
          }
        }
      }
    }
    lastLine = line
    
    return r
  }
  
  async function isBreak_(line, isUp) {
    let isDown = !isUp
    
    function r(symbo) {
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
      let fileRownCol = `${file}:${row}:${col}`
      if(_.isString(symbo)) {
        if(isUp) {
          that.fileRowColUp = fileRownCol
        } else {
          that.fileRowColDown = fileRownCol
        }
      }
      return symbo
    }
    
    let startSpaces = _.repeat(' ', countSpaces)
    // block 开始
    if(!hasExpand && isBlock(lastLine)) return r(isBlock(lastLine))
    // block 结束
    let endBlockRegExp = new RegExp(`\\n(${startSpaces}}\\s*\\r?\\n|${startSpaces}  break)`, 'g')
    if(!isUp && that.isBlock && endBlockRegExp.test(last)) {
      return r(that.isBlock)
    }
    
    
    if(!isUp && blockEndUp) return r(blockEndUp)
    line = line || ''
    if(temp === last) return r('over')
    // 禅
    if(upOrDown === 'up') {
      if(!isUp) return r('up')
    } else if(upOrDown === 'down') {
      if(isUp && !isNest) return r('down')
    }
    
    
    // 自动换行
    if(isUp && countSpaces > 2 && _.size(line) > 0 && !_.startsWith(line, ' ')) {
      let t = await copyUp()
      
      await f.shiftDown()
      if(!_.includes(_.replace(t, temp, ''), '\n')) return r(false)
    }
    if(!isUp && !_.endsWith(temp, '\n')) return r(false)
    if(/^\S/g.test(line) && /^\s{3,}/g.test(lastLine) && !f.isPy()) return r(false)
    if(selection) {
      if(isUp) {
        if(_.startsWith(selection, temp)) return r(false)
      } else {
        if(_.endsWith(selection, temp)) return r(false)
      }
    }
    // fast inputCode
    if(f.isJs() && f.isEditFast()) {
      // 从 `) 发起
      // 从 f.inputCode 发起
      if(_.endsWith(_.trimEnd(last), '`)') || _.startsWith(_.trimStart(last), 'f.inputCode')) {
        if(isUp) {
          let regExp = /(^|\r?\n)\s*f\.inputCode\(/g
          if(regExp.test(last)) {
            let lines = _.split(temp, /\r?\n/g)
            let index = 0
            _.forEach(lines, (line, i) => {
              if(regExp.test(line)) {
                index = i
                return false
              }
            })
            if(index > 1) {
              await f.shiftDown(index - 1)
              
              temp = await f.ctrlC()
              step = 1
            }
            return r('inputCode')
          }
        } else {
          if(breakUp === 'inputCode') {
            if(/(^|\r?\n)\s*`\)\s*($|\r?\n)/g.test(last)) {
              return r('inputCode')
            }
            return r(false)
          }
        }
      }
    }
    
    // case break 快速成块
    let isEndBreak = /\r?\n\s*break;?\s*$/g.test(last)
    if(isUp && isEndBreak) {
      if(new RegExp(`${startSpaces.substring(2)}(case|default)\\b`, 'g').test(last)) {
        blockEndUp = 'break'
        return r('case')
      } else {
        return r(false)
      }
    }
    
    // parent
    if(!_.isEmpty(_.trim(line)) && _.size(startSpaces) > 0 && !_.startsWith(line, startSpaces)) {
      if(!/^\s*\/\*\*/g.test(line)) { // ✖ /**
        return r('parent')
      }
    }
    
    
    // indent
    if(!_.isEmpty(_.trim(line)) && line.startsWith(startSpaces + ' ')) {
      return r(false)
    }
    
    
    // 注释快
    if(!hasNotNotes) {
      if(hasExpand && !isComment(line)) {
        if(isAllNotes(last)) {
          return r('//...⁺')
        }
      }
    }
    // 多行 注释快
    if(!hasNotNotes) {
      if(hasExpand && isComments(lastLine, last) && !isComments(line, temp)) {
        return r('/*...*/')
      }
    }
    // 全是注释返回
    if(!hasNotNotes) {
      if(hasExpand && !isComment(line) && !isComments(line, temp)) {
        hasNotNotes = true
      } else {
        return r(false)
      }
    }
    
    
    // 首次向下
    let lastTrimEnd = _.trimEnd(last)
    if(!isUp && isDownFirst) {
      isDownFirst = false
      // }
      if(hasExpand && _.endsWith(lastTrimEnd, `\n${startSpaces}}`)) {
        return r('}')
      }
    }
    
    // 上空行 下非
    if(isUp && selection && _.isEmpty(_.trim(lineUpWill)) && !_.isEmpty(_.trim(lineDownWill)) && _.startsWith(lineDownWill, startSpaces)) {
      return r('empty up')
    }
    
    // 上 } 下非 block
    if(isUp && /\s*}\s*$/g.test(lineUpWill) && !isBlock(lineDownWillWill) && !/^\s*break/g.test(lineDownWillWill) && _.startsWith(lineDownWillWill, startSpaces)) {
      return r('}')
    }
    
    let isDownWillOut_ = isDownWillOut()
    let isEmptyLine = _.isEmpty(_.trim(line)) || _.isEmpty(_.trim(line))
    let temptrim = _.trim(temp)
    
    function isANotesLine() {
      return !_.includes(lastTrimEnd, '\n') && isComment(last)
    }
    
    
    function isNotWhole(_line) {
      if(isComment(_line)) return false
      if(!_.startsWith(_line, startSpaces + ' ') && _.startsWith(_line, startSpaces)) {
        if(isUp) {
          return /[\(\{\[]/g.test(f.encoderString(_line)) && !/^\s*[\)\}\]]/g.test(f.encoderString(_line))
        } else {
          return /[\)\}\]]\s*$/g.test(f.encoderString(_line))
        }
      }
    }
    
    function isWhole(lastLine) {
      if(_.startsWith(lastLine, startSpaces + ' ')) return true
      if(isUp) {
        return !/[\)\}\]]/g.test(f.encoderString(lastLine))
      } else {
        return !/[\(\{\[]/g.test(f.encoderString(lastLine))
      }
    }
    
    
    // break
    if(!isUp && _.startsWith(lastLine, `${startSpaces}  break`)) {
      if(_.includes(breakUp, 'case')) {
        return r('break')
      }
    }
    // case [...] break
    if(isDown && new RegExp(`^${startSpaces}break`, 'g').test(line)) {
      return r('break')
    }
    
    
    // block
    if(last !== selection && !isComment(lastLine)) {
      if(isUp) {
        let rr = isBlock(last)
        if(rr) return r(rr)
      } else {
        let rr = isBlock(line)
        if(rr && hasExpand && !isANotesLine() && _.includes(lastTrimEnd, '\n')) return r(rr)
      }
    }
    
    if(isUp && /\s+break;?\s*/g.test(last)) {
      let spacesSub = _.size(startSpaces) > 1 ? startSpaces.substring(2) : startSpaces
      // case
      if(new RegExp(`^(${startSpaces}|${spacesSub})(case|default)\\b`, 'g').test(lastLine)) {
        return r('case')
      }
    }
    
    
    if(isEmptyLine) {
      if(hasExpand && _.includes(temptrim, '\n')) {
        // up
        if(_.size(temp) > _.size(last) && _.endsWith(temp, last)) {
          let lines = _.split(temp, /\r?\n/g)
          let hasMinIndent = false
          _.forEach(lines, (line, i) => {
            if(_.isEmpty(_.trim(line))) return
            if(_.size(_.first(line.match(/^\s*/g))) === countSpaces) {
              hasMinIndent = true
            } else {
              return false
            }
          })
          
          if(hasMinIndent && isWhole(lastLine)) return r('empty up')
          // return r(false)
        }
        
        // down
        if(_.size(temp) > _.size(last) && _.startsWith(temp, last)) {
          let lines = _.split(temp, /\r?\n/g)
          let hasMinIndent = false
          _.forEachRight(lines, (line, i) => {
            if(_.isEmpty(_.trim(line))) return
            if(_.size(_.first(line.match(/^\s*/g))) === countSpaces) {
              hasMinIndent = true
            } else {
              return false
            }
          })
          if(hasMinIndent && !isBlock(lastLine) && isWhole(lastTrimEnd)) return r('empty down')
          // return r(false)
        }
        // return r('empty when expand')
      } else {
        let isEndBrace = /^\s*[\}\]\)]+\s*$/g.test(_.trim(last))
        if(f.isEditMd() || (lastLine && _.size(_.first(lastLine.match(/^\s*/g))) <= countSpaces)) {
          if(!isEndBrace) {
            return r(false)
          }
        } else {
          if(_.includes(last, `\n`)) {
            return r(false)
          } else {
            if(isANotesLine()) {
              return r('empty + //...')
            }
            if(!isEndBrace && !isDownWillOut_ && isBlock(lastLine)) {
              return r('empty')
            }
          }
        }
      }
    }
    
    
    // '//...'
    // 起始行不含上面的注释
    if(!_.includes(last, `\n`) && isComment(line, startSpaces) && !_.startsWith(_.trimStart(last), `//`)) {
      return r('//')
    }
    
    
    // \end(mathjax)
    if(f.isEditMd() && _.startsWith(line, `${startSpaces}\\end`)) {
      return r('\\end')
    }
    
    // }
    if(isDown) {
      if(hasExpand && endBlockRegExp.test(last)) {
        return r('}')
      }
      if(step > 1 && _.isEmpty(_.trim(line)) && endBlockRegExp.test(temp)) {
        return r('}')
      }
    }
    if(_.trimEnd(line) === `${startSpaces}}`) {
      if(isUp) {
        if(!_.startsWith(_.trimStart(selection), _.trim(last))) {
          return r('}')
        }
        return r(false)
      }
    }
    
    
    // not whole
    if(hasExpand) {
      if(isNotWhole(lastLine)) {
        return r('not whole')
      }
    }
    
    
    // case
    if(isUp) {
      if((/^\s*break;?\s+(case|default) /g.test(temp) || /^\s*switch.*\s+(case|default) /g.test(temp))) {
        let lines = _.split(temptrim, /\r?\n/g)
        if(_.size(lines) === 2) {
          return r('case')
        }
      }
      
      if(!_.includes(lastTrimEnd, '\n') && /^\s*(case|default)\b/g.test(last)) {
        return r('case')
      }
    }
    if(breakUp === 'case' && /^\s*break;?\s*$/g.test(lastLine)) {
      return r('break')
    }
    
    if(line && _.size(_.first(line.match(/^\s*/g))) < countSpaces) {
      // break
      if(/\s+break;?\s*/g.test(last)) {
        if(!isUp && _.startsWith(last, startSpaces)) {
          let lines = _.split(last, /\r?\n/g)
          
          let n = 0
          _.forEach(lines, (line, i) => {
            if(_.startsWith(line, `${startSpaces}break`)) {
              n++
            }
            if(n > 1) return false
          })
          if(n === 1) {
            return r('break')
          }
        }
      }
      if(hasExpand) {
        return r('parent')
      }
    }
  }
  
  // endregion
  // region while
  let hasBig = false
  let isTop = false
  let n = _.size(lines)
  switch(process) {
    case 'idea64':
    case 'clion64':
    case 'Code':
    case 'devenv':
      let t = new Date()
      let hasFirstLine = false
      while (true) {
        if(new Date() - t > 20_000) break
        if(f.fast.currentWindow.title !== title) return
        if(!hasFirstLine) {
          if(!_.includes(_.trim(last), `\n`)) {
            // language=HTML
            await f.scriptSync(`
              end
              sleep 20
            `)
            await f.shiftHome()
            last = await f.ctrlC()
            if(_.size(_.trim(last)) !== 0) {
              await f.shiftHome()
              last = await f.ctrlC()
            }
            
            hasFirstLine = !_.isEmpty(_.trim(last))
            lastLine = last
          }
        }
        
        
        if(_.isNil(countSpaces) && !_.isEmpty(_.trim(last))) {
          let lines = _.split(last, /\r?\n/g)
          if(_.size(lines) > 100) return
          _.forEach(lines, (line, i) => {
            if(!_.isEmpty(_.trim(line))) {
              let s = _.first(line.match(/^\s*/g))
              if(_.isNil(countSpaces)) {
                countSpaces = _.size(s) || 0
                return
              }
              
              if(_.size(s) < countSpaces) {
                countSpaces = _.size(s)
              }
            }
          })
          if(_.isNil(countSpaces)) {
            countSpaces = 0
          }
        }
        if(!isTop) {
          temp = await copyUp(step)
          let firstLine = _.last(temp.match(/^.*?(?=\r?\n)/g))
          let _break = await isBreak(firstLine, true)
          if(_break) {
            if(_break !== true || /^\s*\r?\n/g.test(temp)) {
              hasBig = true
              await backUp(temp)
            } else {
              if(n++ > maxLine) {
                // language=HTML
                f.info(`
                  ${f.tLong({en: "Maximum selectable lines:", "zh-CN": "最多可选行数:", "zh-TW": "最多可選行數：", es: "Número máximo de líneas seleccionables:", ja: "選択可能な行数の上限:", de: "Maximale Anzahl auswählbarer Zeilen:", fr: "Nombre maximal de lignes sélectionnables :", ko: "선택 가능한 최대 줄 수:"})} ${maxLine}
                `, true, {tag: 'ctrl+shift+c'})
                return
              }
              // language=HTML
              await f.scriptSync(`
                left
                sleep 20
              `)
              await f.shiftDown(_.size(_.split(temp, /\r?\n/g)))
            }
            last = await f.ctrlC()
            isTop = true
            lastLine = _.first(last.match(/.*?\r?\n?$/g))
            continue
          }
          last = temp
          continue
        } else {
          temp = await copyDown(step)
          if(temp === last) break
          
          if(!_.includes(temp, `\n`)) {
            continue
          }
          
          let lastLine = _.last(temp.match(/(?<=\r?\n).*?(?=\r?\n$)/g))
          
          let _break = await isBreak(lastLine)
          if(_break) {
            if(_break !== true) {
              hasBig = true
              await backDown(temp)
            }
            last = temp
            break
          }
          last = temp
          continue
        }
        break
      }
      
      
      f.lastRunnedJs = that.fileRowColDown
      f.lastRunnedJs = that.fileRowColUp
      
      
      last = await f.ctrlC()
      // 到上一级选取
      if(hasBig && _.trim(last) === _.trim(selection)) {
        
        while (true) {
          await f.shiftDown()
          let t = await f.ctrlC()
          if(t === last) break
          if(_.trimEnd(t) !== _.trimEnd(last)) {
            // language=HTML
            await f.scriptSync(`
              right
              left
            `)
            f.info(breakMsg + ' (last)', false, {tag: 'ctrl+shift+c (last)'})
            arguments[0].isNest = true
            await main_(...arguments)
            return
          }
        }
        
        return
      }
      
      last = _.replace(last, /\r/g, '')
      let lasttrim = _.trim(last)
      
      
      // 单行
      if(!_.includes(lasttrim, `\n`)) {
        await f.selectTextInSelection(lasttrim, last)
        
        let isOut = false
        // 上面可选
        if(isDownWillOut() && !isUpWillOut()) {
          isOut = true
        }
        
        // like return
        if(/^[a-zA-Z$_][a-zA-Z$\d_]*;?$/g.test(lasttrim)) {
          isOut = true
        }
        
        if(isOut) {
          arguments[0].isNest = true
          await main_(...arguments)
          return
        }
        
        let t = await f.ctrlC()
        last = t
      }
      f.clipboardTemp = last
      f.shift()
      break
    default:
      // language=HTML
      await f.scriptSync(`
        ctrl shift c
      `)
      break
  }
  // endregion
}

// region common
async function copyUp(step = 1) {
  await f.shiftUp(step)
  let t = await f.ctrlC()
  return t
}

async function backUp(t) {
  let lines = _.split(_.trimEnd(t), /\r?\n/g)
  let countEmpty = 0
  _.forEach(lines, (line, i) => {
    if(_.isEmpty(_.trim(line))) {
      if(i > 0) {
        countEmpty++
      }
    } else if(i > 0) {
      return false
    }
  })
  if(_.size(lines) === 1) {
    // language=HTML
    await f.scriptSync(`
      left
    `)
    await f.shiftDown()
    return
  }
  // language=HTML
  await f.shiftDown(countEmpty + 1)
  await f.scriptSync(`
    left
  `, {isMiniScript: true})
  await f.shiftDown(_.size(lines) - countEmpty - 1)
  
  if(_.size(lines) > 1) {
    // 校准
    let t_ = await f.ctrlC()
    while (true) {
      if(_.endsWith(_.trimEnd(t), _.trimEnd(t_))) break
      let n = _.size(_.split(_.trim(_.last(_.split(_.trimEnd(t), _.trimEnd(t_)))), /\r?\n/g))
      if(n < 0) {
        n = 0
      }
      n = _.floor(n)
      await f.shiftDown(n)
      let tt = await f.ctrlC()
      if(tt === t_) break
      t_ = tt
    }
  }
}

async function copyDown(step = 1) {
  await f.shiftDown(step)
  let t = await f.ctrlC()
  return t
}

async function backDown(t) {
  let lines = _.split(t, /\r?\n/g)
  let countEmpty = 0
  _.forEachRight(lines, (line, i) => {
    if(_.isEmpty(_.trim(line))) {
      if(i > 0) {
        countEmpty++
      }
    } else {
      return false
    }
  })
  // language=HTML
  await f.shiftUp((countEmpty - 1) || 1)
  
  t = await f.ctrlC()
  if(/\r?\n *\r?\n$/g.test(t)) {
    await backDown(t)
  }
}

let isRunning = false


let lastSelection
let lineDownWill
let lineDownWillWill
let lineUpWill
let lineDownBreak
let lineUpBreak

export function getLastSelection() {
  return f.clipboardTemp
}

function isComments(line, all) {
  // /* */
  if(/(^|\r?\n)\s*(\/\*|\*\/)/g.test(all)) {
    let lines = _.split(all, /\r?\n/g)
    return _.every(lines, (line, k) => /(^|\r?\n)\s*(\/\*|\*\/|\*)/g.test(line))
  }
}

function isComment(line, spaces) {
  if(f.isPy()) {
    return new RegExp(`^${spaces||'\\s*'}#`, 'g').test(line)
  }
  return new RegExp(`^${spaces||'\\s*'}(\\/\\/|\\/\\*)`, 'g').test(line)
}

function isAllNotes(text) {
  if(f.isPy()) {
    /^(\s*#.*\r?\n?){2,}$/g.test(text)
  }
  return /^(\s*\/\/.*\r?\n?){2,}$/g.test(text)
}

function getStartSpacesCount(str) {
  return _.size(str) - _.size(_.trimStart(str))
}











