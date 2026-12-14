// @id 7HI5MXzHQ0JMVxB1JAHix2
let isMatchRegexp = false

function matchBrace(text) {
  isMatchRegexp = false
  if(/^\/.+?\/[guim]*$/g.test(text)) {
    isMatchRegexp = true
    return true
  }
  if(/`\s*/g.test(text)) return true
  let isBlock = /.+[\]\}/`][\s\r\n]*$/gm.test(text)
  if(isBlock) {
    if(!/\S{2,}/g.test(text)) {
      return false
    }
  }
  return isBlock
}


export async function selectAndCopy() {
  await f.ctrlW()
  if(f.isCs()) {
    await f.sleep(100)
  } else if(!f.isIdea64()) {
    await f.sleep(25)
  }

  let t = await f.ctrlC()
  if(!_.includes(t, '\n') && f.argText) {
    if(!_.startsWith(t, f.argText)) {
      return selectAndCopy()
    }
  }
  return t
}

function getIndexes(t_, keys) {
  let temp = t_
  let indexs = _.map(keys, (key, k) => {
    let i = temp.indexOf(key)
    if(i == -1) return i
    temp = temp.substring(i + 1)
    return k === 0 ? i : i + 1
  })

  let indexes_ = []
  _.reduce(indexs, (result, index, k) => {
    if(index === -1) {
      indexes_.push(-1)
      return result
    }
    let r = result + index
    indexes_.push(r)
    return r
  }, 0)

  return indexes_
}


function getLastIndexes(t_, keys) {
  let temp = t_
  let indexs = _.map(keys, (key, k) => {
    let i = temp.lastIndexOf(key)
    if(i == -1) return i
    temp = temp.substring(i + 1)
    return k === 0 ? i : i + 1
  })

  let indexes_ = []
  _.reduce(indexs, (result, index, k) => {
    if(index === -1) {
      indexes_.push(-1)
      return result
    }
    let r = result + index
    indexes_.push(r)
    return r
  }, 0)

  return indexes_
}


export function main({argStr, search, isPlus}) {
  search = _.replace(search, /([^a-zA-Z$\d_])/g, ' $1 ')

  if(/.+\s+.+/gi.test(search)) {
    search = _.trim(search)
    f.selections.length = 0
    _.delay(async () => {
      let t
      let keys = _.split(search, /\s+/g)
      await f.clearCmdstr(argStr)
      let tLast
      let max = 50
      let first
      let last
      let has = false
      let origin
      let n = 0

      while (max-- > 0) {
        t = await selectAndCopy()
        t = _.replace(t, /\r\n/g, '\n')
        let lines = _.split(t, /\r?\n/g)
        n++
        if(_.size(lines) > f.maxLinesCtrlW) {
          await f.ctrlShiftW(n+1)
          // language=HTML
          f.info(`
            ${f.tLong({"zh-CN": "行数超出", "en": "Line count exceeds", "zh-TW": "行數超出", "ja": "行数が上限を超えています：", "es": "El número de líneas supera", "de": "Zeilenanzahl überschreitet", "fr": "Le nombre de lignes dépasse", ko: "줄 수가 초과되었습니다:"})} ${f.maxLinesCtrlW}${f.tLong({"zh-CN": " 行", "en": " lines", "zh-TW": " 行", "ja": " 行", "es": " líneas", "de": " Zeilen", "fr": " lignes", ko: "줄"})}
          `)
          return
        }


        if(t === tLast) break
        if(tLast) {
          let index = t.indexOf(tLast)
          let lastIndex = t.lastIndexOf(tLast)

          if(index === lastIndex) {
            origin = index + _.size(tLast)
          }
        }

        tLast = t
        let indexs = getIndexes(t, keys)
        if(_.some(indexs, (index, k) => index === -1)) {
          continue
        }
        first = indexs.shift()
        indexs.pop()
        last = t.lastIndexOf(_.last(keys))
        if(first < last) {
          if(_.isEmpty(indexs) || _.every(indexs, (index, k) => _.inRange(index, first, last))) {
            has = true
            break
          }
        }
        if(_.size(lines) > 100) break
      }

      if(has) {
        if(!origin) {
          origin = parseInt(_.size(t) / 2)
        }

        f.currentSelection.allText = t
        let tt = t
        let t_ = t
        let firstTotal = 0
        // 缩头
        while (true) {
          t_ = t_.substring(1)
          firstTotal++
          let indexs = getIndexes(t_, keys)
          if(_.some(indexs, (index, k) => index === -1)) break
          let indexes_ = _.map(indexs, (index, k) => index + firstTotal)
          first = indexs.shift()
          let last_ = indexs.pop()
          let destText = t_.substring(first, last_ + _.size(_.last(keys)))
          last = t_.lastIndexOf(_.last(keys))
          if(first < last) {
            if(_.isEmpty(indexs) || _.every(indexs, (index, k) => _.inRange(index, first, last))) {
              t_ = t_.substring(first)
              firstTotal += first

              let s = {
                start: firstTotal,
                indexes: indexes_,
                destText,
                children: [],
              }
              if(!_.some(f.selections, (v, k) => _.isEqual(v, s))) {
                f.selections.push(s)
              }
              let hasSmall = false
              if(_.size(t_) < _.size(t)) {
                hasSmall = true
                t = t_
              }
              let t__ = t_
              // 缩尾
              while (true) {
                t__ = t__.substring(0, _.size(t__) - 1)
                let indexs = getIndexes(t__, keys)
                if(_.some(indexs, (index, k) => index === -1)) break
                let indexes_ = _.map(indexs, (v, k) => v + firstTotal)
                first = indexs.shift()
                indexs.pop()
                last = t__.lastIndexOf(_.last(keys))
                let destText = t__.substring(0, last + _.size(_.last(keys)))
                if(first < last) {
                  if(_.isEmpty(indexs) || _.every(indexs, (index, k) => _.inRange(index, first, last))) {
                    t__ = t__.substring(0, last + _.size(_.last(keys)))
                    let ss = {
                      start: s.start,
                      indexes: indexes_,
                      destText,
                    }

                    if(!_.some(s.children, (child, k) => _.isEqual(child, ss))) {
                      s.children.unshift(ss)
                    }

                    if(hasSmall && _.size(t__) < _.size(t)) {

                      t = t__
                    }
                    continue
                  }
                }
                break
              }

              continue
            }
          }
        }


        if(t !== tt) {
          let start = 0
          let indexes = getIndexes(tt, [t, t, t, t, t, t, t, t, t, t, t])
          let distance = Number.MAX_VALUE
          _.forEach(indexes, (index, i) => {
            if(index === -1) return false

            let d = Math.abs(origin - index)
            if(d < distance) {
              start = index
              distance = d
            }
          })
          await f.selectText(start, t)
        }
      }
    })


    return true
  }

}

export async function getMatch(matchFun, filter, argStr) {
  await f.clearCmdstr(argStr)
  await f.sleep(150)
  let text = await selectAndCopy()
  let n = 1
  let argStrTrim = _.trimEnd(argStr)
  if(!_.isEmpty(argStrTrim) && !/[a-zA-Z$_][a-zA-Z$\d_]*/g.test(argStr)) {
    let i = 3
    while (_.endsWith(text, argStrTrim) && text.indexOf(argStrTrim) === text.lastIndexOf(argStrTrim)) { // 至少2个block
      if(i-- < 0) break
      text = await selectAndCopy()
      n++
    }
  }
  let matches = await matchFun(text, filter)

  while (!matches) {
    let text_ = await selectAndCopy()
    n++
    if(_.size(_.split(text_, /\r?\n/g)) > f.maxLinesCtrlW) {
      await f.ctrlShiftW(n+1)
      // language=HTML
      f.info(`
        ${f.tLong({"zh-CN": "行数超出", "en": "Line count exceeds", "zh-TW": "行數超出", "ja": "行数が上限を超えています：", "es": "El número de líneas supera", "de": "Zeilenanzahl überschreitet", "fr": "Le nombre de lignes dépasse", ko: "줄 수가 초과되었습니다:"})} ${f.maxLinesCtrlW}${f.tLong({"zh-CN": " 行", "en": " lines", "zh-TW": " 行", "ja": " 行", "es": " líneas", "de": " Zeilen", "fr": " lignes", ko: "줄"})}
      `)
      text = null
      break
    }

    matches = await matchFun(text_, filter)
    if(text === text_) {
      text = null
      break
    }

    text = text_
    if(_.size(matches) > 0) {
      break
    }
  }


  // f.__nCtrlW=n
  // f.__nCtrlWTime= new Date()
  return {text, matches, n}
}














