/*

目录: 777 - 022 = 755
            ------ mask
      --- 默认最大权限

 ↓↑

目录: 777 - 022 = 755
　　  │     │
　　  │     └───── mask
　　  └─────────── 默认最大权限

 -------------------------------------------------------------------

str = _.trim(str)
        ---|- xxx
        
 ↓
 
str = _.trim(str)
        └──┴─ xxx

 */
// @id 5DeYSwwWIT0dbVtfx51gd1

export const getCmds = ({isForCode, text, textTrimEnd, lines}) => {
  if(isForCode) return
  // back
  if(_.size(lines) > 1 && _.size(lines) < 50 && /\r?\n\s*(\/\/|(\/\*)?\*|#)?\s*└/g.test(text)) {
    let firstLine = ''
    let removeIndex = -1
    lines = _.map(lines, (line, k) => {
      if(!_.isEmpty(_.trim(line))) firstLine = line
      if(!firstLine) return line


      line = _.replace(line, /(?<=^\s*(\/\/|(\/\*)?\*|#)?\s*)[\s│]+/g, v => {
        return _.repeat(' ', _.ceil(f.getWidth(v)))
      })
      line = _.replace(line, /(?<=^\s*)└[─┼ㅡ┴]+/g, v => {
        let v_ = _.replace(v, /┴/g, '|')
        if(v_ !== v) {
          v_ = _.replace(v_, /[└─┼ㅡ]/g, '-')
          return _.trimEnd(v_, '-')+'---'
        }
        
        
        let r = _.repeat('-', _.floor(f.getWidth(v)))
        return _.trimEnd(r, '-')+'---'
      })

      if(removeIndex === -1 && /^\s*(\/\/|(\/\*)?\*|#)\s*$/g.test(line)) {
        removeIndex = k
      }

      return line
    })

    _.remove(lines, (line, i) => i === removeIndex)
    let t = _.join(lines, '\n')
    f.fast.hasPerfectMatch = true
    f.input.inputString(t)

    return
  }

  if(!_.includes(textTrimEnd, '\n')) return
  let countLines = _.size(lines)
  if(!(countLines >= 2 && countLines < 20)) return
  if(!/-[-|]{2,}/g.test(text)) return
  let isErr = false

  let isStart = false
  let last = ''
  let ls = []
  let indexesVertical = []
  let destLine = ''
  let destIndex = 0
  let widthBeforeNotes = 0
  let lastNote

  let indentThanParent = [] // int
  let startSpaceNotes
  let isInNotes = false

  function indentForDouble(line) {
    let w=0
    let pattern = /^\s*(\/\/|(\/\*)?\*|#)?\s*/g
    if(!isInNotes) pattern = /^\s*/g
    let line_ = _.replace(line, pattern, v => {
      w = f.getWidth(v)
      v = _.map(v, (v, k) => {
        if(f.isWideChar(destLine[k]) && /^\s$/g.test(v)) return '　'
        return v
      })
      return _.join(v, '')
    })
    pattern.lastIndex = 0
    let startSpace = _.first(line_.match(pattern))
    let surplus = line_.substring(_.size(startSpace))
    let number = _.ceil(f.getWidth(startSpace) - w)
    startSpace = _.toArray(startSpace)
    for(let i = 0; i < number; i++) {
      startSpace.pop()
      if(f.getWidth(_.join(startSpace, '')) <= w) break
    }
    startSpace = _.join(startSpace, '')
    line_ = startSpace + surplus
    return {line_, startSpace}
  }

  let maxPosition=0


  _.forEach(lines, (line, i) => {
    let line_ = line
    if(/^\s*(\/\/|(\/\*)?\*|#)?\s*-[-|]{2,}\s*\S/g.test(line)) {
      if(!isStart) {
        isStart = true
        if(!_.isEmpty(_.trim(last))) {
          destLine = last
          isInNotes=/^\s*(\/\/|(\/\*)?\*|#)/g.test(destLine)
          destIndex = i - 1
        } else {
          _.forEachRight(lines, (line, ii) => {
            if(ii >= i) return
            if(!_.isEmpty(_.trim(line))) {
              destLine = line
              destIndex = ii
            }
          })
        }
      }


      if(_.isEmpty(_.trim(destLine))) {
        isErr = true
        return false
      }
      const __ret = indentForDouble(line)
      line_ = __ret.line_
      let startSpace = __ret.startSpace
      if(!_.isEmpty(_.trim(startSpace))) startSpaceNotes = startSpace
      let sizeSpace = _.size(startSpace)
      indexesVertical.push(sizeSpace)
      let width = _.size(_.first(line_.match(/^\s*(\/\/|(\/\*)?\*|#)?\s*[-|]+/g)))
      if(width > widthBeforeNotes) widthBeforeNotes = width
      if(maxPosition<sizeSpace) maxPosition=sizeSpace
      lastNote = line
      indentThanParent[i] = 0
    } else if(isStart && !_.isEmpty(_.trim(line))) {
      let last_ = _.replace(lastNote, /-/g, ' ')
      let lastSize = _.size(_.first(last_.match(/^\s*/g)))
      let size = _.size(_.first(line.match(/^\s*/g)))
      if(lastSize > size + 10) {
        isErr = true
        return false
      }
      indentThanParent[i] = size - lastSize
      const __ret = indentForDouble(line)
      line_ = __ret.line_
    }
    if(!isStart && _.isEmpty(_.trim(line_))) {
      last = line
      return
    }
    ls.push(line_)
    last = line
  })

  if(isErr) return
  if(_.size(indexesVertical) < 2 && _.size(_.filter(lines, e => _.isEmpty(_.trim(e)))) > 2) return
  let emptyLine = ''
  for(let i = 0; i < _.max(indexesVertical) + 1; i++) {
    emptyLine += f.isWideChar(destLine[i]) ? '　' : ' '
  }
  emptyLine = _.toArray(emptyLine)
  if(startSpaceNotes) {
    _.forEach(startSpaceNotes, (c, i) => {
      if(!_.isEmpty(_.trim(c))) {
        emptyLine[i] = c
      }
    })
  }
  emptyLine = _.join(emptyLine, '')
  if(_.size(lines) > 2) {
    ls.splice(destIndex + 1, 0, emptyLine)
    indentThanParent.splice(destIndex + 1, 0, 0)
  }

  let indexesVerticalRemove = []
  let widthIncrement = 0
  let verticalOther = {}
  let hasWideChar = _.some(destLine, (v, k) => f.isWideChar(v))
  ls = _.map(ls, (l, k) => {
    if(_.isEmpty(_.trim(l))) {
      l = emptyLine
    }
    if(k > destIndex) {
      let has = false

      l = _.replace(l, /(?<=(?<startStr>^\s*(\/\/|(\/\*)?\*|#)?\s*))-[-|]{2,}/g, (v,...others) => {
        has = true
        let {startStr} = _.last(others)
        let countStartSpacesBase = _.size(startStr)

        let countAdd = widthBeforeNotes - _.size(_.first(l.match(/^\s*(\/\/|(\/\*)?\*|#)?\s*[-|]+/g)))
        countAdd = _.floor(countAdd)
        let w = f.getWidth(v)
        v = _.toArray(v)
        let indexesVerticalOther = []
        _.forEach(v, (v, i) => {
          if(v === '|') {
            let indexVert = countStartSpacesBase+i
            for (let i = 0; i < k; i++) {
              verticalOther[i] = verticalOther[i] || []
              verticalOther[i].push(indexVert)
            }
            indexesVerticalOther.push(i)
          }
        })
        for(let i = 0; i < countAdd; i++) {
          v.push('-')
        }

        v = _.join(v, '')
        lastNote = l.match(/^\s*/g) + v + ' '
        indexesVerticalRemove.push(_.size(_.first(l.match(/^\s*(\/\/|(\/\*)?\*|#)?\s*/g))))
        let r = '└' + _.repeat('─', _.size(v) - 1)
        if(hasWideChar) {
          r = _.toArray(r)
          _.forEach(destLine, (v, i) => {
            if (i<=countStartSpacesBase || i>=maxPosition) return
            if(f.isWideChar(v)) {
              r[i-countStartSpacesBase]='ㅡ'
            }
          })
          r = _.join(r, '')
        }
        widthIncrement = _.ceil(f.getWidth(r) - w)

        if(_.size(indexesVerticalOther)) {
          r = _.toArray(r)
          _.forEach(indexesVerticalOther, (v, i) => {
            r[v] = '┴'
          })
          r = _.join(r, '')
        }
        return r
      })

      if(!has && !_.isEmpty(_.trim(l))) {
        if(!lastNote) {
          isErr = 'no lastNote'
          return
        }
        if(widthIncrement > 0) {
          l = l.match(/^\s*/g) + _.repeat(' ', widthIncrement) + _.trimStart(l)
        }
      }

      l = _.toArray(l)
      _.forEach(indexesVertical, (v, i) => {
        if(indexesVerticalRemove.includes(v)) return
        if(l[v] == ' ' || l[v] == '　' || l[v] == '│') {
          l[v] = '│'
        } else if(l[v] == '─') {
          l[v] = '┼'
        }
      })
      l = _.join(l, '')
    }
    return l
  })


  if(_.size(verticalOther)) {
    ls = _.map(ls, (l, k) => {
      if (k <= destIndex) return l
      l = _.toArray(l)
      for(let v of verticalOther[k] || []) {
        if(_.size(l)<v) {
          let n = v+1-_.size(l)
          for (let i = 0; i < n; i++) {
            l.push(' ')
          }
        }
        l[v] = l[v] === '─' ? '┼' : '│'
      }

      return _.join(l, '')
    })
  }

  if(isErr) return


  let t = _.join(ls, '\n')
  if(t !== 'text') {
    f.fast.hasPerfectMatch = true
    f.pasteWithoutPosition(t)
  }
};

export const run = async ({}) => {
};
