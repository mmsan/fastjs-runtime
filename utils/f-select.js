import {environmentDefaults} from './environment-defaults.js'
import _ from 'lodash'
import {getSeries} from './series.js'

export let selections = []
export const currentSelection = {
  start: -1, allText: null, destText: null,
}

function clearCurrentSelection() {
  currentSelection.start = -1
  currentSelection.allText = null
  currentSelection.destText = null
}

let lastSelectionTime = 0
let isUDLRing = false

export const lastSelect = {
  time: 0, nLineTime: 0, isUpNLine: false,
}

/**
 * Use arrow keys to switch selection between candidate text ranges
 * @param {string} type - Arrow direction
 */
export async function onUDLR(type) {
  if(lastSelect.nLineTime > lastSelect.time && ['up', 'down'].includes(type)) {
    let {main} = await import('../input/0-0/semicolon/1/~key-to-key.js')
    await main({search: type == 'up' ? '2' : ' 2', isPlus: true})
    return
  }
  if(isUDLRing) return
  isUDLRing = true
  if(new Date() - lastSelectionTime < 15_000) {
    if((await trunSelections(...arguments)) === false) {
      await onUDLR(...arguments)
    }
  } else {
    await selectLinesOrWord(...arguments)
  }
  isUDLRing = false
}


let lastClearCmdstrTiem = new Date()

/**
 * Paste the command string or placeholder spaces back into the editor
 * @param {string} argStr - Command argument string
 */
export async function clearCmdstr(argStr) {
  if(f.isClearCmdStr) return
  f.isClearCmdStr = true
  if(new Date() - lastClearCmdstrTiem < 1000) return
  lastClearCmdstrTiem = new Date()
  await f.paste((_.isEmpty(_.trim(argStr)) && _.size(argStr) < 2) ? '                        ' : argStr)
}

async function trunSelections(type) {
  if(isLastSelectTextFromKeyword && ['left', 'right'].includes(type)) {
    return await selectLinesOrWord(...arguments)
  }
  let indexCurrent = _.findIndex(selections, {start: currentSelection.start})
  if(indexCurrent === -1) return
  if(_.size(selections) === 1 && ['up', 'down'].includes(type)) return
  let current = selections[indexCurrent]
  
  let selection
  switch(type) {
    case 'up':
      if(indexCurrent === 0) {
        selection = _.last(selections)
      } else {
        selection = selections[indexCurrent - 1]
      }
      break
    case 'down':
      if(indexCurrent === _.size(selections) - 1) {
        selection = _.first(selections)
      } else {
        selection = selections[indexCurrent + 1]
      }
      break
    case 'left':
      if(_.size(current.children) > 1) {
        let index = _.findIndex(current.children, {destText: currentSelection.destText})
        if(index === 0) return
        selection = current.children[index - 1]
      }
      break
    case 'right':
      if(_.size(current.children) > 1) {
        let index = _.findIndex(current.children, {destText: currentSelection.destText})
        if(index === _.size(current.children) - 1) return
        selection = current.children[index + 1]
      }
      break
    default:
      break
  }
  
  if(!selection) return
  let {start, destText} = selection
  
  if((await selectTextRelative(start, destText)) === false) {
    // if (lastSelectionTime === 0) {
    //   return false
    // }
    await selectAllText(currentSelection.allText)
    await selectText(start, destText)
  }
  
  if(['up', 'down'].includes(type) && _.size(selections) > 1) {
    f.shift()
  }
}

let lastTimeLR = 0
let lastUpDownTimeForLong = null

/**
 * up|down
 * • Numbers, letters, and common sequences ➞ increment or decrement
 * • Select lines upward or downward
 *
 * left|right: select words to the left or right
 *
 * @param type
 * @returns {Promise<void>}
 * @private
 */
async function selectLinesOrWord(type, option) {
  let isReInitLastUpDownTimeForLong = false
  if(type === 'up' || type === 'down') {
    f.debounce('_rq12p', () => {
      lastUpDownTimeForLong = null
    }, {delay: 288})
    
    if(!lastUpDownTimeForLong) {
      isReInitLastUpDownTimeForLong = true
      lastUpDownTimeForLong = new Date()
    }
    option.isLong = new Date() - lastUpDownTimeForLong > 3000
    
    // Increment or decrement
    let t = await f.ctrlCUntilNotEmpty()
    if(!_.includes(t, '\n')) {
      if(await handleNum(t, ...arguments)) return
      if(await hancleChar(t, ...arguments)) return
      if(await handleDate(t, ...arguments)) return
      if(await handleSeries(t, ...arguments)) return
    } else {
      // Zen ctrl+shift+c
      let {getLastSelection, main} = await import('../hotkey/ctrl+shift+c.js')
      if(getLastSelection() === _.replace(t, /\r?\n/g, '\n')) {
        await main({context: f.fast.currentWindow}, type)
        return
      }
    }
  }
  
  if(isReInitLastUpDownTimeForLong) {
    lastUpDownTimeForLong = null
  }
  
  // Fix failure to select a complete word on the first attempt
  let isFirst = false
  if(['left', 'right'].includes(type)) {
    if(new Date() - lastTimeLR > 6000) {
      isFirst = true
      lastTimeLR = new Date()
      await selectLinesOrWord_(...arguments)
    }
    lastTimeLR = new Date()
  }
  
  await selectLinesOrWord_(...arguments)
  
  if(isFirst) {
    await selectLinesOrWord_(type === 'left' ? 'right' : 'left')
  }
}


let timeNotStartUpDown = new Date(0)

/**
 *
 * @param type
 * @returns {Promise<void>}
 * @private
 */
async function selectLinesOrWord_(type, option) {
  let isStartUpDown
  if(['up', 'down'].includes(type)) {
    isStartUpDown = new Date() - timeNotStartUpDown > 1000
    if(isStartUpDown) {
      let t = await f.ctrlCUntilNotEmpty()
      isStartUpDown = !_.includes(_.replace(t, /\r?\n$/g, ''), '\n')
    }
    
    if(!isStartUpDown) {
      timeNotStartUpDown = new Date()
    }
  }
  
  
  switch(type) {
    case 'up':
      if(isStartUpDown) {
        isUpOneLine = true
      }
      if(isStartUpDown) {
        await f.shiftHomeFromEnd()
      }
      await f.shiftUp()
      lastUpDownTime = new Date()
      break
    case 'down':
      if(isStartUpDown) {
        isUpOneLine = false
      }
      
      if(isStartUpDown) {
        await f.shiftHome()
        await f.left()
      }
      await f.shiftDown(isStartUpDown ? 2 : 1)
      lastUpDownTime = new Date()
      break
    
    case 'left':
    case 'right': {
      const isLeft = type === 'left'
      await f[type](undefined, true)
      await f[isLeft ? 'ctrlShiftLeft' : 'ctrlShiftRight'](true)
      let temp = await f.ctrlCUntilNotEmpty()
      if(_.includes(_.trim(temp), '\n') || !/[a-zA-Z$\u4E00-\u9FA5\d]/.test(temp)) {
        await selectLinesOrWord_(type)
        return
      }

      // Tokenized text is used only to identify boundaries; cursor offsets always come from the original text.
      let wordsText = _.replace(temp, /(?<=[\u4e00-\u9fa5])(?=[A-Za-z0-9])/g, '_')
      wordsText = _.replace(wordsText, /(?<=[A-Za-z0-9])(?=[\u4e00-\u9fa5])/g, '_')
      if(_.kebabCase(wordsText) !== wordsText) {
        const words = _.words(wordsText)
        const word = (isLeft ? _.last(words) : _.first(words)) || '$'
        temp = _.replace(temp, /\r/g, '')
        const start = isLeft ? temp.lastIndexOf(word) : temp.indexOf(word)
        await f[isLeft ? 'right' : 'left'](undefined, true)
        const offset = isLeft ? temp.length - start - word.length : start
        if(offset > 0) await f[type](offset, true)
        await f[isLeft ? 'shiftLeft' : 'shiftRight'](_.size(word), true)
      }
      break
    }
    default:
      break
  }
  
  
}


let lastUpDownTime = new Date(0)
let isUpOneLine = undefined

async function handleNum(t, type, {isLong}) {
  if(/^-?\d+(\.\d+)?$/g.test(t)) {
    let decimals = _.size(_.get(_.split(t, '.'), '[1]'))
    let i = parseFloat(t) * (10 ** decimals)
    let zeroLeft = _.first(t.match(/^0*(?!\.)/g)) || ''
    
    if(type === 'up') {
      if(isLong) {
        i += 10
      } else {
        i++
      }
    } else {
      if(isLong) {
        i -= 10
      } else {
        i--
      }
    }
    i /= 10 ** decimals
    
    if(zeroLeft && i <= 0) {
      i = _.replace(t, /\d/g, '0')
    } else {
      i = _.round(i, decimals) + ''
      let ss = _.split(i, /\./g)
      if(zeroLeft) {
        let countI = _.size(t)
        if(decimals) {
          countI -= decimals + 1
        }
        if(_.size(ss[0]) !== countI) {
          ss[0] = _.repeat('0', countI - _.size(ss[0])) + ss[0]
        }
      }
      if(decimals) {
        let d = _.get(ss, '[1]') || ''
        d += _.repeat('0', decimals - _.size(d))
        ss[0] += '.' + d
      }
      i = ss[0]
    }
    
    // i = _.padEnd(zeroLeft+i, _.size(t), _.replace(t, /\d/g, '0').substring(_.size(zeroLeft+i)))
    
    await f.ctrlV(i)
    await f.shiftLeft(_.size(i), true)
    return true
  }
}

async function hancleChar(t, type) {
  // Letters
  if(/^[a-zα-ω]$/gi.test(t)) {
    let i = t.charCodeAt(0)
    if(type === 'up') {
      i++
      if(i === 930) i++
      switch(t) {
        case 'z':
          i = 'a'.charCodeAt(0)
          break
        case 'Z':
          i = 'A'.charCodeAt(0)
          break
        case 'ω':
          i = 'α'.charCodeAt(0)
          break
        case 'Ω':
          i = 'Α'.charCodeAt(0)
          break
      }
    } else {
      i--
      if(i === 930) i--
      switch(t) {
        case 'a':
          i = 'z'.charCodeAt(0)
          break
        case 'A':
          i = 'Z'.charCodeAt(0)
          break
        case 'α':
          i = 'ω'.charCodeAt(0)
          break
        case 'Α':
          i = 'Ω'.charCodeAt(0)
          break
      }
    }
    let c = String.fromCharCode(i)
    await f.ctrlV(c)
    await f.shiftLeft(undefined, true)
    return true
  }
}

let sameKeyLast
let sameWordLast

async function handleSeries(t, type) {
  let node
  if(sameWordLast && sameWordLast === t + '__' + sameKeyLast) {
    node = getSeries()[t + '__' + sameKeyLast]
  }
  
  if(!node) node = getSeries()[t]
  if(node) {
    let [last, next, sameKey] = node
    let dest
    if(type === 'up') {
      dest = next
    } else {
      dest = last
    }
    
    if(sameKey) {
      let regExp = new RegExp(`__${sameKey}$`, 'g')
      if(regExp.test(dest)) {
        sameWordLast = dest
        dest = _.replace(dest, regExp, '')
      } else {
        sameWordLast = null
      }
      sameKeyLast = sameKey
    } else {
      sameKeyLast = null
      sameWordLast = null
    }
    
    await f.ctrlV(dest)
    await f.shiftLeft(_.size(dest), true)
    return true
  }
}

async function handleDate(t, type, {isLong}) {
  function updateTime(t, unit) {
    switch(type) {
      case 'up':
        t.add(1, unit)
        break
      case 'down':
        t.subtract(1, unit)
        break
    }
  }
  
  let has
  // Month
  t = _.replace(t, /(?<=^\s*)[1-9]\d{3}(?<sep1>\s*(-|\/|年)\s*)(0?[1-9]|1[0-2])(?<sep2>\s*月)?(?=\s*$)/g, (v, ...args) => {
    let sep1 = _.get(_.last(args), 'sep1')
    let sep2 = _.get(_.last(args), 'sep2')
    v = _.replace(v, sep1, '-')
    if(sep2) {
      v = _.replace(v, sep2, '')
    }
    has = true
    let t = f.moment(v)
    updateTime(t, isLong ? 'years' : 'months')
    return f.moment(t).format(`YYYY${sep1}MM${sep2 || ''}`)
  })
  
  // Day
  if(!has) {
    t = _.replace(t, /(?<=^\s*)[1-9]\d{3}(?<sep1>\s*(-|\/|年)\s*)(0?[1-9]|1[0-2])(?<sep2>\s*(-|\/|月))(((1|2)[0-9])|30|31|(0?[1-9]))(?<sep3>\s*日)?(?=\s*$)/g, (v, ...args) => {
      let sep1 = _.get(_.last(args), 'sep1')
      let sep2 = _.get(_.last(args), 'sep2')
      let sep3 = _.get(_.last(args), 'sep3')
      v = _.replace(v, sep1, '-')
      v = _.replace(v, sep2, '-')
      if(sep3) {
        v = _.replace(v, sep3, '')
      }
      has = true
      let t = f.moment(v)
      updateTime(t, isLong ? 'months' : 'days')
      return f.moment(t).format(`YYYY${sep1}MM${sep2}DD${sep3 || ''}`)
    })
  }
  
  // Minute
  if(!has) {
    t = _.replace(t, /(?<=^\s*)(?:[01]\d|2[0-3]):[0-5]\d(?=\s*$)/g, v => {
      has = true
      let t = f.moment(f.moment().format('YYYY-MM-DD ') + v)
      updateTime(t, isLong ? 'hours' : 'minutes')
      return f.moment(t).format('HH:mm')
    })
  }
  
  
  if(has) {
    await f.ctrlV(t)
    await f.shiftLeft(_.size(t), true)
    return true
  }
}


/**
 * Move to the target position by moving right
 * @param shiftPlus Number of movements
 * @param startsText Text to the left of the target text
 * @param isOverRight Whether to press Right at the end
 * @param isStartLeft Whether to press Left at the start
 * @returns {Promise<void>}
 */
async function positionFromLeft(shiftPlus, startsText, isOverRight, isStartLeft) {
  // Calibrate the position
  if(isStartLeft) await f.left()
  await f.shiftRight(shiftPlus)
  
  if(shiftPlus === 0) return
  
  let rightCount = 0
  for(let i = 0; i < 6; i++) {
    let temp = _.replace(await f.ctrlCUntilNotEmpty(), /\r/g, '')
    if(_.endsWith(startsText, temp)) {
      rightCount = 0
      break
    }
    rightCount++
    await f.shiftRight()
  }
  if(rightCount > 0) { // Validation failed; move back
    await f.shiftLeft(rightCount)
    if(f.isVisualStudio()) {
      await f.left()
      await f.right()
    }
  } else {
    if(f.isVisualStudio()) {
      await f.right()
      await f.left()
    }
  }
  
  if(isOverRight) {
    await f.right()
  }
}

/**
 * Move to the target position by moving left
 * @param shiftPlus Number of movements
 * @param endsText Text to the right of the target text
 * @param isOverLeft Whether to press Left at the end
 * @param isStartRight Whether to press Right at the start
 * @returns {Promise<void>}
 */
async function positionFromRight(shiftPlus, endsText, isOverLeft, isStartRight) {
  // Calibrate the position
  if(isStartRight) await f.right()
  await f.shiftLeft(shiftPlus)
  
  if(shiftPlus === 0) return
  
  endsText = _.trimEnd(endsText)
  let leftCount = 0
  for(let i = 0; i < 6; i++) {
    let temp = _.replace(await f.ctrlCUntilNotEmpty(), /\r/g, '')
    temp = _.trimEnd(temp)
    if(_.startsWith(endsText, temp)) {
      leftCount = 0
      break
    }
    leftCount++
    await f.shiftLeft()
  }
  if(leftCount > 0) { // Validation failed; move back
    await f.shiftRight(leftCount)
    if(f.isVisualStudio()) {
      await f.right()
      await f.left()
    }
  } else {
    if(f.isVisualStudio()) {
      await f.left()
      await f.right()
    }
  }
  if(isOverLeft) {
    await f.left()
  }
}

/**
 * Locate and select the target text relative to the current selection
 * @param {number} start - Starting character offset of the target
 * @param {string} destText - Target text
 * @returns {Promise<boolean|undefined>} False if the current selection differs from the recorded text; otherwise undefined
 */
export async function selectTextRelative(start, destText) {
  let cur = currentSelection
  let curText = await f.ctrlC()
  // if (_.trim(curText) !== curText) {
  //   lastSelectionTime = 0
  //   return false
  // }
  curText = _.replace(curText, /\r/g, '')
  if(curText != cur.destText) {
    return false
  }
  let allText = cur.allText
  if(start > cur.start || (start === cur.start && _.size(destText) > _.size(cur.destText))) {
    // -----------------------------------------------------------------  Move right
    let st = cur.start
    let en = start
    
    let lines = []
    if(en > st) {
      lines = _.split(allText.substring(st, en), /\r?\n/g)
    }
    if(_.size(lines) > 3) {
      await f.left()
      await f.shiftEnd()
      await f.shiftDown(_.size(lines) - 2)
      let temp = await f.ctrlC()
      temp = _.replace(temp, /\r/g, '')
      await positionFromLeft(start - cur.start - _.size(temp), allText.substring(0, start), start !== cur.start, false)
      await selectT(destText)
    } else {
      await positionFromLeft(start - cur.start, allText.substring(0, start), start !== cur.start, true)
      await selectT(destText)
    }
  } else {
    // -----------------------------------------------------------------  Move left
    let leftCount = cur.start + _.size(cur.destText) - start - _.size(destText)
    let st = start + _.size(destText)
    let en = cur.start + _.size(cur.destText)
    let lines = []
    if(en > st) {
      lines = _.split(allText.substring(st, en), /\r?\n/g)
    }
    if(_.size(lines) > 3) {
      await f.right()
      await f.shiftHome()
      await f.shiftUp(_.size(lines) - 2)
      let temp = await f.ctrlC()
      temp = _.replace(temp, /\r/g, '')
      await positionFromRight(leftCount - _.size(temp), allText.substring(start + destText.length), leftCount !== 0, false)
      await selectTFromRight(destText)
    } else {
      await positionFromRight(cur.start + _.size(cur.destText) - start - _.size(destText), allText.substring(start + destText.length), leftCount !== 0, true)
      await selectTFromRight(destText)
    }
  }
  
  
  cur.destText = destText
  cur.start = start
  
  
  await afterSelect(destText)
}


/**
 * Expand the selection step by step until all the given text is selected
 * @param {string} allText - Full text
 */
export async function selectAllText(allText) {
  let max = 50
  let tLast = null
  
  while (max-- > 0) {
    await ctrlW()
    
    let t = await f.ctrlC()
    t = _.replace(t, /\r\n/g, '\n')
    if(_.size(t) > _.size(allText)) break
    if(t === allText) break
    if(t === tLast) break
    
    tLast = t
  }
  
}


/**
 * Copy a single match or display multiple copy candidates
 * @param {string[]} matches - List of matching texts
 * @param {number} n - Number of key presses
 */
export async function copyMatchStr(matches, n) {
  matches = _.map(matches, (match, k) => {
    return _.last(_.split(match, ' ❄ '))
  })
  matches = _.uniq(matches)
  await ctrlShiftW(n + 15)
  if(_.size(matches) === 1) {
    await paste(_.last(matches))
  } else {
    _.forEach(matches, (match, i) => {
      f.addRun({
        name: `${match} ➞ ${f.tLong({en: 'Clipboard', 'zh-CN': '剪切板', 'zh-TW': '剪貼簿', ja: 'クリップボード', es: 'Portapapeles', de: 'Zwischenablage', fr: 'Presse-papiers', ko: "클립보드"})}`, isShowLater: false, isDefault: true,
        run: () => {
          f.copyText(match)
        }
      })
    })
  }
}


let isLastSelectTextFromKeyword = false

/**
 * Send a delayed Shift key press to continue keyboard selection
 */
export function shift() {
  _.delay(async () => {
    // language=HTML
    await f.scriptSync(`
      shift
    `)
  }, 300)
  
}

/**
 * Paste text while ignoring position markers
 * @param {string} text - Text to process
 */
export async function pasteWithoutPosition(text) {
  await paste('__withoutPosition__' + text)
}


/**
 * Collect and display input hints associated with the current calling file
 */
export function showDoc() {
  let files = f.getFilesFromException(new Error())
  let lastRunnedJs = _.find(files, (file, k) => {
    return f.isValidFileRowCol(file)
  })
  let filePath = lastRunnedJs
  f.docFiles.push({filePath, time: new Date()})
  
  
  f.debounce('_vb0bz', async () => {
    let ds = [...f.docs]
    _.remove(ds, (doc, i) => _.every(f.docFiles, (docFile, k) => !_.startsWith(docFile.filePath, doc.fromFile)))
    let docs = _.map(ds, 'doc')
    
    let ls = []
    _.forEach(docs, (doc, i) => {
      if(_.isEmpty(_.trim(doc)) || !doc.includes('➞')) {
        ls.push(doc)
      } else {
        if(!ls.includes(doc)) {
          ls.push(doc)
        }
      }
    })
    docs = ls
    let sep = _.some(f.docFiles, (docFile, k) => /\bcomma\b/g.test(docFile.filePath)) ? ',' : ';'
    for(let i = 0; i < _.size(docs); i++) {
      let doc = docs[i]
      docs[i] = _.get(await f.emit('handleDoc', {doc, sep}), 'r')
    }
    
    if(_.size(docs)) {
      let fromFileMore = ds[0].fromFileMore
      docs[0] = _.trimStart(docs[0])
      let infos = _.join(docs, '\n')
      infos = _.replace(infos, /(?<=\r?\n\r?\n)(.*(\r?\n){2,})+.*(?=(\r?\n\r?\n|$))/g, v => {
        return _.replace(v, /(\r?\n){2,}/g, '\n')
      })
      infos = _.replace(infos, /(\r?\n){3,}/g, '\n\n')
      // language=HTML
      f.info(`
        ### • //${f.tLong({
          en: 'Input hints',
          'zh-CN': '输入提示',
          'zh-TW': '輸入提示',
          es: 'Sugerencias de entrada',
          ja: '入力ヒント',
          de: 'Eingabehinweise',
          fr: 'Suggestions de saisie'
        , ko: "입력 힌트"})}//
        '
        ${f.formatWithIndent(infos)}
        '
        __from__${fromFileMore}__
      `, false, {tag: 'showDoc'})
    }
  }, {delay: 150})
}


/**
 * Look up a recently saved name by its MD5
 * @param {string} md5 - Name digest
 * @returns {Promise<string|undefined>} Recently saved name, or undefined if unavailable
 */
export async function getNameByMd5(md5) {
  if(!f.dataToday.clearNames) {
    setTimeout(async () => {
      f.dataToday.clearNames = 1
      let idx = 0
      do {
        let [idx_, arr] = await f.db.hscan('__names', idx, 'count', 50)
        idx = idx_
        for(let [k, v] of _.chunk(arr, 2) || []) {
          try {
            let {time} = JSON.parse(v)
            
            if(new Date() - f.moment(time) > 7 * 24 * 3600_000) {
              await f.db.hdel('__names', k)
            }
          } catch (e) {
          
          }
        }
      } while (idx !== '0')
    }, 10)
  }
  
  let text = await f.db.hget('__names', md5)
  if(!text) return
  let {name} = JSON.parse(text)
  return name
}

/**
 * Save the mapping from an MD5 to a name and its update time
 * @param {string} md5 - Name digest
 * @param {string} name - Name
 */
export function setNameByMd5(md5, name) {
  f.db.hset('__names', md5, JSON.stringify({name, time: f.moment().format('YYYY-MM-DD HH:mm:ss')})).then()
}

/**
 * Check whether the text starts with an icon marker
 * @param {string} str - Text to check
 * @returns {boolean} Whether the text starts with an icon marker
 */
export function hasIcon(str) {
  return /^([\ue000-\uefff•●]|##+ )/g.test(_.trimStart(str))
}

/**
 * Paste text, handling empty text and position markers
 * @param {string} text - Text to process
 * @returns {Promise<boolean|undefined>} Whether input used the editor bridge, or undefined for empty input
 */
export async function paste(text) {
  f.fast.hasPerfectMatch = true
  showDoc()
  const withoutPosition = text.startsWith('__withoutPosition__')
  const bridgeText = withoutPosition ? text.slice('__withoutPosition__'.length) : text
  if(!_.size(bridgeText)) {
    // language=HTML
    await f.scriptSync(`
      space
      back
    `)
    
    return
  }
  return f.ctrlV(bridgeText, withoutPosition || !/\[\[.*?\]\]/s.test(text))
}


/**
 * Expand the selection to the syntactic range containing the current cursor
 */
export async function ctrlW() {
  if(await f.editorBridge?.isLive?.()) {
    await f.editorBridge.ctrlW()
    return
  }
  // language=HTML
  await f.scriptSync(`
    ctrl w
  `)
  if(f.isVisualStudio()) {
    await f.sleep(50)
  }
}


/**
 * Keep expanding the selection until the text stops changing or the callback condition is met
 * @param {Function} cb - Stop-condition callback
 * @returns {Promise<object>} Last selected text and expansion count
 */
export async function ctrlWUntil(cb) {
  let n = 0
  let t = null
  let nSame = 0
  while (true) {
    await ctrlW()
    n++
    let t_ = await f.ctrlCUntilNotEmpty()
    
    if(t === t_ && nSame > 0) break
    if(t === t_) nSame++
    
    t = t_
    if(await cb(t)) break
  }
  return {t, n}
}


/**
 * Call the speech service to read the specified text aloud
 * @param {string} text - Text to process
 * @param {{speechEndpoint?: string}} [options] Explicitly configured speech service URL
 * @returns {Promise<boolean>} True after the speech request completes; false on failure
 */
export async function speak(text, {speechEndpoint = environmentDefaults().speechEndpoint || ''} = {}) {
  if(!speechEndpoint) throw new Error('Configure a speechEndpoint before using the speech service')
  const endpoint = new URL(speechEndpoint)
  if(!['http:', 'https:'].includes(endpoint.protocol)) throw new TypeError('speechEndpoint must use HTTP or HTTPS')
  try {
    await f.post(speechEndpoint, {text})
    return true
  } catch (e) {
    return false
  }
}

/**
 * Shrink the current selection the specified number of times
 * @param {number} [n=1] - Number of key presses
 */
export async function ctrlShiftW(n = 1) {
  if(await f.editorBridge?.isLive?.()) {
    for(let i = 0; i < n; i++) {
      await f.editorBridge.ctrlShiftW()
    }
    return
  }
  // language=HTML
  await f.scriptSync(`
    ctrl shift w (${n})
  `)
  f.show([' 33 :| '], true)
  if(f.isVisualStudio()) {
    await f.sleep(50)
  }
}

/**
 * Locate and select text in the full text using keywords
 * @param {string|string[]} texts - Text to locate
 * @param {string} [all] - Full text
 */
export async function selectTextFromKeyword(texts, all) {
  if(!texts) return
  let fromFile = _.find(f.getFilesFromException(new Error()), (file, k) => {
    return f.isValidFileRowCol(file)
  })
  
  f.lastRunnedJs = fromFile
  
  texts = _.castArray(texts)
  if(!_.size(texts)) texts.push(all)
  
  if(!all && f.isBrowser()) {
    let t = new Date()
    while (true) {
      if(new Date() - t > 3000) break
      if(!all) {
        await f.moveToLineEnd()
      }
      if(_.includes(all, texts[0])) break
      
      await f.ctrlShiftLeft()
      
      all = await f.ctrlC()
    }
  }
  all = _.replace(all, /\r/g, '')
  let all_ = all
  selections = _.map(texts, (text, k) => {
    text = _.replace(text, /\r/g, '')
    
    let start = all_.indexOf(text)
    let ss = _.split(text, / ❄ /g)
    
    if(_.size(ss) === 2 && ss[0].lastIndexOf(ss[1]) !== -1) {
      let fromIndex = all_.indexOf(ss[0])
      start = fromIndex + ss[0].lastIndexOf(ss[1])
      text = ss[1]
      
      all_ = _.replace(all_, ss[0], _.repeat('❄', _.size(ss[0])))
    } else {
      all_ = _.replace(all_, text, _.repeat('❄', _.size(text)))
    }
    
    return {
      start, indexes: [start], destText: text,
    }
  })
  
  let destText = _.get(selections, `[0].destText`)
  currentSelection.allText = all
  await selectText(_.get(selections, `[0].start`), destText, all)
  if(_.size(selections) > 1) {
    shift()
  }
  isLastSelectTextFromKeyword = true
}

async function afterSelect(destText) {
  if(['""', `''`, '``', '()', '[]'].includes(destText)) {
    await f.right()
    await f.left()
  }
}

/**
 * Select text (all: current selection)
 * @param start
 * @param destText
 * @param all
 * @returns {Promise<void>}
 */
/**
 * Locate and select target text within the current selection
 * @param {string} destText - Target text
 * @param {string} [all] - Full text
 * @param {boolean} [canCtrlW] - Whether to shrink the selection first
 */
export async function selectTextInSelection(destText, all, canCtrlW) {
  if(canCtrlW) {
    let n = 0
    let last
    
    let t_ = new Date()
    while (true) {
      if(new Date() - t_ > 6000) break
      await f.ctrlShiftW(1)
      n++
      let t = await f.ctrlCUntilNotEmpty()
      if(_.size(t) > _.size(all)) break
      if(t == destText) return
      if(last && !_.includes(last, '\n') && _.includes(t, '\n')) {
        break
      }
      last = t
    }
    
    for(let i = 0; i < n; i++) {
      await f.ctrlW()
    }
  }
  
  // `xxx` ➞ xxx
  if(_.size(all) === _.size(destText) + 2 &&
    _.startsWith(all, '`') &&
    _.endsWith(all, '`') &&
    all === (await ctrlC())) {
    
    await f.ctrlShiftW(1)
    return
  }
  
  if(!all) {
    all = await ctrlC()
  }
  if(_.includes(all, `\r`)) {
    all = _.replace(all, /\r/g, '')
    destText = _.replace(destText, /\r/g, '')
  }
  if(!_.includes(all, destText)) {
    let {t, n} = await f.ctrlWUntil(t => {
      return _.includes(t, destText)
    })
    all = t
  }
  clearCurrentSelection()
  await selectText(all.indexOf(destText) || 0, destText, all)
}


/**
 * 🔔 Clean up before calling\r
 * @param start
 * @param destText
 * @param all
 * @returns {Promise<void>}
 */


/**
 * Select the specified content in a text range by character offset
 * @param {number} start - Starting character offset of the target
 * @param {string} destText - Target text
 * @param {string} [all] - Full text
 */
export async function selectText(start, destText, all) {
  if(start > 15000) {
    throw new Error(`${f.tLong({
      en: 'Text selection offset is too large',
      'zh-CN': '选择文本时 偏移过大',
      'zh-TW': '選取文字時位移過大',
      es: 'El desplazamiento de la selección de texto es demasiado grande',
      ja: 'テキスト選択時のオフセットが大きすぎます',
      de: 'Der Versatz bei der Textauswahl ist zu groß',
      fr: 'Le décalage de la sélection de texte est trop grand'
    , ko: "텍스트 선택 오프셋이 너무 큽니다"})}(${start})`)
  }
  isLastSelectTextFromKeyword = false
  lastSelectionTime = new Date()
  let cur = currentSelection
  cur.destText = destText
  cur.start = start
  let allText = cur.allText || all
  if(start < _.size(allText) / 2) {
    // -----------------------------------------------------------------  Move right
    let lines = _.split(allText.substring(0, start), /\r?\n/g)
    if(_.size(lines) > 3) {
      await f.left()
      await f.shiftEnd()
      await f.shiftDown(_.size(lines) - 2)
      let temp = await f.ctrlC()
      temp = _.replace(temp, /\r/g, '')
      await positionFromLeft(start - _.size(temp), allText.substring(0, start), start !== 0, false)
      await selectT(destText)
    } else {
      await positionFromLeft(start, allText.substring(0, start), start !== 0, true)
      await selectT(destText)
    }
  } else {
    // -----------------------------------------------------------------  Move left
    // allText = _.replace(allText, /[\r\n]$/g, '')
    let leftCount = _.size(allText) - _.size(destText) - start
    let lines = _.split(allText.substring(_.size(allText) - leftCount), /\r?\n/g)
    if(_.size(lines) > 3) {
      await f.right()
      await f.shiftHome()
      await f.shiftUp(_.size(lines) - 2)
      let temp = await f.ctrlC()
      temp = _.replace(temp, /\r/g, '')
      
      await positionFromRight(leftCount - _.size(temp), allText.substring(start + destText.length), leftCount !== 0, false)
      await selectTFromRight(destText)
    } else {
      await positionFromRight(leftCount, allText.substring(start + destText.length), leftCount !== 0, true)
      await selectTFromRight(destText)
    }
  }
  
  await afterSelect(destText)
}


async function selectT(t) {
  let lines = _.split(t, /\r?\n/g)
  if(_.size(lines) > 3) {
    await f.shiftEnd()
    await f.shiftDown(_.size(lines) - 2)
    let temp = await f.ctrlCUntilNotEmpty()
    temp = _.replace(temp, /\r/g, '')
    await f.shiftRight(_.size(t) - _.size(temp))
  } else {
    await f.shiftRight(_.size(t))
  }
  
  // Calibrate
  let tt = new Date()
  while (true) {
    if(new Date() - tt > 2000) break
    let temp = await f.ctrlCUntilNotEmpty()
    
    temp = _.replace(temp, /\r/g, '')
    if(!_.startsWith(t, temp)) break
    
    let n = _.size(t) - _.size(temp)
    if(n === 0) break
    
    if(n > 0) {
      await f.shiftRight(n)
    } else {
      await f.shiftLeft(n)
      break // Debounce
    }
  }
}

async function selectTFromRight(t) {
  let lines = _.split(t, /\r?\n/g)
  if(_.size(lines) > 5) {
    await f.shiftHome()
    await f.shiftUp(_.size(lines) - 2)
    let temp = await f.ctrlCUntilNotEmpty()
    temp = _.replace(temp, /\r/g, '')
    await f.shiftLeft(_.size(t) - _.size(temp))
  } else {
    await f.shiftLeft(_.size(t))
  }
  
  // Calibrate
  let tt = new Date()
  while (true) {
    if(new Date() - tt > 2000) break
    let temp = await f.ctrlC()
    if(f.isVisualStudio()) {
      let t_ = new Date()
      while (!temp) {
        if(new Date() - t_ > 3000) break
        await f.sleep(20)
        temp = await f.ctrlC()
      }
    }
    temp = _.replace(temp, /\r/g, '')
    if(!_.endsWith(t, temp)) break
    
    let n = _.size(t) - _.size(temp)
    
    if(n === 0) break
    if(n > 0) {
      await f.shiftLeft(n)
    } else {
      await f.shiftRight(n)
      break // Debounce
    }
  }
}
