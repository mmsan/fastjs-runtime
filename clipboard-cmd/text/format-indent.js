// 中文缩进对齐

//   快捷操作
//    选中选项(回车|点击) ➞ 执行
//    如: 快速分配 | 同意 | 不同意
//
//    ↓
//
//   快捷操作
//   　选中选项(回车|点击) ➞ 执行
//   　如: 快速分配 | 同意 | 不同意
// @id 2c8C4FtvaSalqeWkugyEEr


const spaceCn = '　'

export const getCmds = async ({isForCode, text, textTrimEnd, lines}) => {
  if (isForCode) return
  if (!_.includes(textTrimEnd, '\n')) return
  if (_.size(lines) > 30) return
  if (/\.ya?ml\b/g.test(f.fast.currentWindow.title)) return
  if (/}\s*\r?\n/g.test(text)) return
  if (!/(^|\r?\n|\/\/|(\/\*)?\*|#)[ 　]+.*[^\x00-\xff]/g.test(text)) return


  text = _.replace(text, /\r?\n/g, '\n')
  let t = formatIndent(text, lines)
  if (_.trim(t) != _.trim(text) && _.includes(t, '　')) {
    f.fast.hasPerfectMatch = true
    f.input.inputString(t)
  }
};

export const run = async ({}) => {
};


function replaceToSpace(str) {
  return _.replace(str, /./g, v => {
    return f.isWideChar(v) ? '　' : ' '
  })
}

function formatIndent(text, lines) {
  let startNotes = ''
  let isError = false
  let ls = _.map(lines, (line, k) => {
    if (k === 0) {
      let notes = _.get(line.match(/^\s*(\/\/|(\/\*)?\*|#)\s*/g), '[0]') || ''
      startNotes = notes
    }

    if (startNotes) {
      if (k !== 0) {
        if (!_.startsWith(line, startNotes)) {
          isError = true
        }

        if (isError) {
          return line
        }
      }

      line = line.replace(startNotes, '')
      lines[k] = line
    }


    if (k === 0) return line
    if (!/^\s*/g.test(line)) return line
    let last = lines[k - 1]
    let spaceStart = _.get(line.match(/^\s*/g), '[0]')
    let w = f.getWidth(spaceStart)
    let spaceStartLast = _.get(last.match(/^\s*/g), '[0]')
    let wLast = f.getWidth(spaceStartLast)
    if (w <= wLast) return line
    let dif = w - wLast
    dif = parseFloat(dif.toFixed(1))

    last = lines[k - 1]

    let canEqual = dif < 2
    let canEqualLock = false


    // 例如: xx
    //      xxx
    //
    //  ↓
    //
    // 例如: xx
    // 　　  xxx

    if (!(canEqual && /(?<=^\s*).{1,4}:(?=\s*\S)/g.test(line))) {
      last = _.replace(last, /(?<=^\s*).{1,4}:(?=\s*\S)/g, v => {
        canEqual = true
        canEqualLock = true
        v = replaceToSpace(v)
        return v
      })
    }


    let isLi = /(?<=^\s*)(\d+\.|•)/g.test(line)


    last = _.replace(last, /(?<=^\s*)(\d+\.|•)/g, v => {
      canEqual = false
      canEqualLock = true
      v = replaceToSpace(v)
      return v
    })

    if (canEqual && !canEqualLock && /[:：]\s*$/g.test(last)) {
      canEqual = false
    }


    if (isLi) {
      canEqual = true
    }

    spaceStartLast = _.get(last.match(/^\s*/g), '[0]')
    wLast = f.getWidth(spaceStartLast)
    let isNear
    if (wLast < w - 3) { // 远大于默认 ➞ 使用最接近原位置
      isNear = true
      wLast = w
    }
    last = replaceToSpace(last)
    let spaceNew = ''
    for (let i = 0; i < wLast + 2; i++) {
      spaceNew += last[i]
      f.getWidth(spaceNew)
      if (isNear) {
        let round = _.round(f.getWidth(spaceNew))
        if (round === wLast) break
      }

      if (canEqual && f.getWidth(spaceNew) >= wLast) {
        break
      }
      if (f.getWidth(spaceNew) > wLast) break
    }

    // nexts + 空格
    _.forEach(lines, (line, i) => {
      if (i > k) {
        let next = lines[i]
        if (startNotes) {
          if (!_.startsWith(next, startNotes)) {
            isError = true
          }
          next = next.replace(startNotes, '')
        }

        let spaceStartNext = _.get(next.match(/^\s*/g), '[0]')
        let n = f.getWidth(spaceStartNext) - w
        if (n >= 0 && n < 2) {
          lines[i] = startNotes + _.replace(next, /^\s*/g, spaceNew)
        }

        if (n < 0) return false
      }
    })

    line = _.replace(line, /^\s*/g, spaceNew)
    lines[k] = line
    return line
  })
  if (isError) {
    return text
  }

  if (startNotes) {
    ls = _.map(ls, (l, k) => startNotes + l)
  }

  return _.join(ls, '\n')
}
