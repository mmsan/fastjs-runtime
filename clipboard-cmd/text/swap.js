// 交换位置 a , b ➞ b , a
// @id 35r3FKtWzgYxiq9hzG34Bf

export const getCmds = ({isForCode, text, lines}) => {
  if (isForCode) return
  if (text.includes('\n')) {
    let isReturnStart = _.isEmpty(_.trim(_.first(lines)))
    let isReturnEnd = _.isEmpty(_.trim(_.last(lines)))
    lines = _.compact(lines)
    if (_.size(lines) === 2) {
      lines = _.reverse(lines)
      if (isReturnStart) {
        lines.unshift('')
      }
      if (isReturnEnd) {
        lines.push('')
      }

      return {
        cmdsHigh: [{
          name: f.tLong({"zh-CN":"交换 2 行","en":"Swap 2 lines","zh-TW":"交換兩行","ja":"2 行を交換","es":"Intercambiar 2 líneas","de":"2 Zeilen tauschen","fr":"Échanger 2 lignes", ko: "두 줄 맞바꾸기"}),
          value: _.join(lines, '\n'),
        }],
        cmds: [],
        cmdsLow: [],
      }
    }

    return
  }


  // (int a, int b) ➞ (int b, int a)
  let t = _.replace(text, /^(?<a>\S+\s+\S+)(?<sep>\s*,\s*)(?<b>\S+\s+\S+)$/g, '$<b>$<sep>$<a>')
  if (t !== text) {
    return {
      cmdsHigh: [{
        name: `${f.tLong({"zh-CN":"交换位置","en":"Swap positions","zh-TW":"交換位置","ja":"位置を交換","es":"Intercambiar posiciones","de":"Positionen tauschen","fr":"Échanger les positions", ko: "위치 맞바꾸기"})} ➞ ${t}`,
        value: t,
      }],
    }
  }

  let spaceStart = _.first(text.match(/^\s+/g)) || ''
  let spaceEnd = _.first(text.match(/\s+$/g)) || ''
  text = _.trim(text)

  // 2/3 个汉字
  if (/^[\u4e00-\u9fa5A-Za-z0-9]{2,3}$/g.test(text) && /[\u4e00-\u9fa5]+/g.test(text)) {
    let value = _.chain(_.toArray(text)).reverse().join('').value()
    return {
      cmdsHigh: [{
        name: `${f.tLong({"zh-CN":"交换位置","en":"Swap positions","zh-TW":"交換位置","ja":"位置を交換","es":"Intercambiar posiciones","de":"Positionen tauschen","fr":"Échanger les positions", ko: "위치 맞바꾸기"})}: ${value}`,
        value: spaceStart + value + spaceEnd,
      }],
      cmds: [],
      cmdsLow: [],
    }
  }

  let {delimiter, arr} = splitText(f.encoderString(text))
  if (!delimiter) {
    return
  }
  if (arr.length !== 2) {
    return
  }
  if (arr[0] === arr[1]) {
    return
  }

  let results = {
    cmdsHigh: [],
    cmds: [],
    cmdsLow: [],
  }

  arr = _.map(arr, (v, k) => f.decoderString(v))
  results.cmdsHigh.push({
    name: `${f.tLong({"zh-CN":"交换位置","en":"Swap positions","zh-TW":"交換位置","ja":"位置を交換","es":"Intercambiar posiciones","de":"Positionen tauschen","fr":"Échanger les positions", ko: "위치 맞바꾸기"})}: ${arr[1]}${delimiter}${arr[0]}`,
    value: `${spaceStart}${arr[1]}${delimiter}${arr[0]}${spaceEnd}`,
  })

  return results

};

export const run = ({value}) => {
  f.input.inputString(value)
};

function updateRe(re, matchArr) {
  re.delimiter = matchArr.groups.sep
  re.arr = re.arr || []
  re.arr.push(matchArr.groups.pre)
  re.arr.push(matchArr.groups.suf)
}

function split(seps, text, re) {
  if (!seps) return

  let matchArr
  let regex = new RegExp(`^(?<pre>.+?)(?<sep>\\s+(${seps})\\s+)(?<suf>.+?)$`, 'g')
  while ((matchArr = regex.exec(text)) != null) {
    updateRe(re, matchArr)
    return re
  }
  regex = new RegExp(`^(?<pre>.+?)(?<sep>\\s*(${seps})\\s+)(?<suf>.+?)$`, 'g')
  while ((matchArr = regex.exec(text)) != null) {
    updateRe(re, matchArr)
    return re
  }

  regex = new RegExp(`^(?<pre>.+?)(?<sep>\\s+(${seps})\\s*)(?<suf>.+?)$`, 'g')
  while ((matchArr = regex.exec(text)) != null) {
    updateRe(re, matchArr)
    return re
  }
  regex = new RegExp(`^(?<pre>.+?)(?<sep>\\s*(${seps})\\s*)(?<suf>.+?)$`, 'g')
  while ((matchArr = regex.exec(text)) != null) {
    updateRe(re, matchArr)
    return re
  }
}

let signsSep = ['===', '!==', '==', '!=', '>=', '<=']
let signsNotSep = ['?.', '_.']

/**
 * 保护不能作为分隔符的字符后分割参数
 * @param text
 * @returns {any[]}
 */
function splitText(text) {
  if (typeof text !== 'string') return splitOriginalText(text)

  let originals = {}
  for (let sign of signsNotSep) {
    text = _.replace(text, new RegExp(`${_.escapeRegExp(sign)}`, 'g'), match => {
      let key = _.uniqueId('notSep')
      originals[key] = match
      return key
    })
  }

  let re = splitOriginalText(text)
  re.arr = _.map(re.arr, part => {
    for (let [placeholder, original] of Object.entries(originals)) {
      part = _.replace(part, placeholder, original)
    }
    return part
  })
  return re
}

/**
 * 按原始规则分割参数
 * @param text
 * @returns {any[]}
 */
function splitOriginalText(text) {
  let re = {delimiter: undefined, arr: undefined}
  if (!text) {
    return []
  }
  if (typeof text !== 'string') {
    console.warn('被分割的参数不是字符串:')
    console.warn(text)
    return re
  }

  // a * b
  let seps = [...signsSep, ',', '➞', '->', '/', '|', '-', '_', '=>', '=', '←', '→', '>', '<', ':', '&&', '||']
    .map(_.escapeRegExp).join('|')
  split(seps, text, re)
  if (re.delimiter) return re

  // 引号处理
  let isUseDouble = text.lastIndexOf('"') > text.lastIndexOf('\'')
  let isUseSingle = text.lastIndexOf('\'') > text.lastIndexOf('"')
  


  let text2 = text
  if (isUseDouble) {
    text2 = text.replace(/".*?"/g, (e) => {
      return f.encoderString(e)
    })
  } else if (isUseSingle) {
    text2 = text.replace(/'.*?'/g, (e) => {
      return f.encoderString(e)
    })
  }

  let delimiterRegexp = /[^\u4E00-\u9FA5A-Za-z0-9_$\(\)\.]+/
  let delimiter
  let ms = text2.match(delimiterRegexp)
  if (ms && ms.length === 1) {
    delimiter = ms[0]
  } else {
    return re
  }
  let arr = []

  for (let e of text2.split(delimiterRegexp)) {
    e && arr.push(f.decoderString(e) || e)
  }
  

  return {delimiter, arr}
}
