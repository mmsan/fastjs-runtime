// 中文对齐 (第二列)
// a   |          a    |
// 中  |    ➞    中　　|
// b   |          b    |
//  └─┴──────────────────────── 连个空格分隔列
// 第二次执行 ➞ 使用精确对齐
// @id 5c1PcYowVU8JXKjwIMEHMh



const spaceCn = '　'

let lastText
let lastTextTime= new Date(0)


export const getCmds = async ({isForCode, text, textTrim, textTrimEnd, lines}) => {
    if (isForCode) return
    if (!_.includes(textTrimEnd, '\n')) return
    if (_.size(lines) > 30) return
    if (/\r?\n\s*}/g.test(text)) return
    if (!/\S[ 　]{2,}\S[\s\S]+\S[ 　]{2,}\S/g.test(text)) return
    let isPrecise = false
    
    if(lastText === text && new Date() - lastTextTime < 3500) {
      isPrecise = true
    }
    let {hasDoubleChar, t, has} = alignColumn(lines, text, isPrecise)
    if(has) {
      if (_.trim(t) != textTrim) {
        if(!isPrecise && hasDoubleChar) {
          f.info(f.tLong({"zh-CN": "退回再来一次对得更齐", "en": "Undo and try again for better alignment", "zh-TW": "復原後再試一次以獲得更佳對齊", "es": "Deshaz y vuelve a intentarlo para alinear mejor", "ja": "元に戻して位置合わせを改善して再試行", "de": "Rückgängig machen und für bessere Ausrichtung erneut versuchen", "fr": "Annulez et réessayez pour un meilleur alignement", ko: "실행 취소 후 다시 시도하면 더 정확하게 정렬됩니다"}), false, {tag: 'alignColumn'})
        }
        lastText=text
        lastTextTime = new Date()
        f.fast.hasPerfectMatch = true
        f.input.inputString(t)
      }
    }
  };
export const run = async ({}) => {
  };











export function alignColumn(lines, text, isPrecise) {
  let hasDoubleChar = false
  let t
  
  let has = false
  let starts = []
  let ends = []
  let isErr = false
  _.forEach(lines, (line, i) => {
    if(i === 1 &&
      _.size(lines) === 2 &&
      /^\s*(\/\/|(\/\*)?\*|#)\s*$/g.test(line)) {
      isErr = true
      return false
    }
    
    
    line = _.trimEnd(line)
    if(_.isEmpty(_.trim(line))) {
      starts.push(line)
      ends.push('')
      return
    }
    
    let separator = /(?<=^\s*(\S\s?)+)[ 　]{2,}(?!➞)/g
    let cols = _.split(line, separator)
    if(_.size(cols) === 1) {
      if(i === 0) {
        isErr = true
        return false
      }
      
      if(/^\s*(\/\/+|#)\s*/g.test(cols[0])) {
        cols = _.split(cols, /(?<!(^\s*))[ 　]{2,}(?!➞)/)
      } else {
        starts.push('')
        ends.push(_.trimStart(cols[0]))
        return
      }
    }
    let start = cols[0]
    start = _.replace(start, /\s+➞$/g, '➞')
    if(_.startsWith(_.trim(cols[2]), '➞')) {
      start += ' ➞ '
      cols[2] = _.replace(cols[2], /^\s*➞\s*/g, '')
    }
    starts.push(_.trimEnd(start, ' '))
    ends.push(_.last(cols))
    has = true
  })
  if (isErr) return {}
  
  if(has) {

    let maxWidth = 0
    let indexMax = 0
    _.forEach(starts, (start, i) => {
      let w = f.getWidth(start, isPrecise)
      if(w != _.floor(w)) {
        hasDoubleChar = true
        w += f.getAddDoubleCount(w, isPrecise) * f.widthDouble
      }
      if(w > maxWidth) {
        maxWidth = w
        indexMax = i
      }
    })
    
    let startMax = starts[indexMax]
    let n = f.getAddDoubleCount(f.getWidth(startMax, isPrecise), isPrecise)
    startMax += _.repeat(spaceCn, n)
    if(n === 1) {
      startMax += ' '
    } else if(n === 0) {
      startMax += '  '
    }
    starts[indexMax] = startMax
    maxWidth = f.getWidth(startMax, isPrecise)
    let maxDoubleCount = 0
    _.replace(startMax, /./g, v => {
      if(f.isWideChar(v)) {
        maxDoubleCount++
      }
    })
    
    
    starts = _.map(starts, (start, k) => {
      if(k == indexMax) return start
      
      let w = f.getWidth(start, isPrecise)
      let addDoubleCount = f.getAddDoubleCount(w, isPrecise)
      if(addDoubleCount > 0) {
        start += _.repeat(spaceCn, addDoubleCount)
      }
      
      start += _.repeat(' ', _.round(maxWidth - f.getWidth(start, isPrecise)))
      return start
    })
    
    
    let arr = []
    for(let [start, end] of _.zip(starts, ends)) {
      arr.push(start + end)
    }
    t = _.join(arr, '\n')
    if(_.includes(t, '➞')) {
      t = _.replace(t, /[　➞]{3,3}/g, v => {
        if(_.includes(v, '➞') && _.size(_.trim(v)) === 1) {
          return '　➞　'
        }
        return v
      })
      t = _.replace(t, /[　➞]{3,3}  /g, v => {
        if(_.includes(v, '➞') && _.size(_.trim(v)) === 1) {
          return '　 ➞　 '
        }
        return v
      })
      t = _.replace(t, /[　➞]{5,5}/g, v => {
        if(_.includes(v, '➞') && _.size(_.trim(v)) === 1) {
          return '　　➞　　'
        }
        return v
      })
    }
  }
  return {hasDoubleChar, t, has}
}


