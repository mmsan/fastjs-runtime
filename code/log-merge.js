/*

合并 log

f.show(['  a '+'\n     | ', a], true)
b.s
  └──── l log s show

↓

f.show(['  a, b '+'\n     | ', [a, b]], true)

*/
// @id 5XDsHo197jNA3RZKktWBbW

export function main({text, lines, ins, isFirst}) {
  if (isFirst || !/\S.*\r?\n.*\S/g.test(text)) return
  let regExp = /((\r?\n|^)\s*|\.)(l|log|s|show)\s*(?=(\r?\n|$))/g
  if (!regExp.test(text)) return
  let has = false
  let logs = []
  let indexesLog = []
  let lineCurrent
  let indexCurrent
  _.forEach(lines, (line, i) => {
    regExp.lastIndex = 0
    if (regExp.test(line)) {
      has = true
      lineCurrent = line
      indexCurrent = i
      _.forEachRight(lines, (line, ii) => {
        if (ii >= i) return
        if (_.isEmpty(_.trim(line))) return
        if (/\d+ :\|/g.test(line)) {
          indexesLog.push(ii)
          logs.push(line)
        } else {
          return false
        }
      })
    } else if (has) {
      if (/\d+ :\|/g.test(line)) {
        logs.push(line)
        indexesLog.push(i)
      } else {
        return false
      }
    }
  })
  if (_.size(logs)<1) return
  let logArr = []
  _.forEach(logs, (log, i) => {
    let arr = _.split(f.encoderString(_.first(log.match(/(?<=\().*(?=\))/g))), /\s*,\s*/g)
    arr = toArr(arr)

    _.forEach(arr, (v, i) => {
      logArr.push(..._.split(v, /\s*,\s*/g))
    })
  })
  let p = f.getId()
  if (_.size(logArr) > 0) {
    let sep = ', '
    if (f.isJava()) {
      sep = ' + " ┃ " + '
    }
    _.replace(lineCurrent, regExp, v => {

      lineCurrent = _.replace(lineCurrent, new RegExp(`${_.escapeRegExp(v)}$`, 'g'), '')
      let startsSpace = lineCurrent.match(/^\s*/g)

      let surplus = _.split(f.encoderString(lineCurrent), /\s*,\s*/g)
      surplus = _.map(surplus, (v, k) => _.trim(v))
      logArr.push(...surplus)
      logArr = _.uniq(logArr)
      logArr = _.map(logArr, (v, k) => _.trim(v))
      logArr.sort((a, b) => {
        if (!f.isBoolVar(a) && f.isBoolVar(b)) return 1
        if (f.isBoolVar(a) && !f.isBoolVar(b)) return -1
        return 0
      })

      lineCurrent = startsSpace + _.join(logArr, sep) + v + p
      lineCurrent = f.decoderString(lineCurrent)
    })
  } else {
    lineCurrent += p
  }

  lines[indexCurrent] = lineCurrent
  ins[p] = ''
  _.pullAt(lines, indexesLog)

  return _.join(lines, '\n')
}



// 脱去括号
function toArr(arr) {
  arr = _.filter(arr, e => !/['"`]$/g.test(e) && !['true', 'false'].includes(e))
  let ls = []
  let has = false
  arr = _.map(arr, (v, k) => {
    v = f.decoderString(v)
    v = _.replace(v, /[$@f]?((?<ref>['"`])\s*(\d+\s*:\||\\n\s*|\s+).*?\k<ref>\s*\+?\s*)+/, '')
    v = _.trim(v)
    let hasBrace = (_.startsWith(v, '(') && _.endsWith(v, ')')) ||
      (_.startsWith(v, '[') && _.endsWith(v, ']'))
    if (hasBrace || _.includes(v, ',')) {
      if(hasBrace) {
        v = v.substring(1, _.size(v) - 1)
      }
      v = f.encoderString(v)
      if(_.includes(v, ',')) {
        ls.push(..._.split(v, /\s*,\s*/g))
        has = true
        return
      }
    }
    return _.trim(v)
  })

  arr = _.compact(arr)
  arr.push(...ls)
  return has ? toArr(arr) : arr
}

