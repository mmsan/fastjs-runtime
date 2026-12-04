// 移到 } 内
/*

    }
    num2 = ~num ^ 0xff
    num2 = ~num ^ 0xff
     
     ↓
     
      num2 = ~num ^ 0xff
      num2 = ~num ^ 0xff
    }
    
 */
// @id 4lfAvaLuZrRWM7bFBt24Do

export const getCmds = async ({isForCode, text, textTrim, lines}) => {
  if(isForCode) return
  if(f.isPy()) return
  if(_.isEmpty(_.trim(textTrim))) return
  if(!(2 <= _.size(lines) && _.size(lines) < 100)) return
  let isUp = _.endsWith(textTrim, '{')
  let isDown = _.startsWith(textTrim, '}')
  if(!isDown && !isUp) return

  if(isUp) {
    let last
    for(let i = lines.length - 1; i >= 0; i--) {
      let line = lines[i]
      if(!_.isEmpty(_.trim(line))) {
        last = line
        lines.pop()
        break
      }
      lines.pop()
    }

    for(let line of [...lines]) {
      if(_.isEmpty(_.trim(line))) {
        lines.pop()
      } else {
        break
      }
    }
    lines = _.map(lines, (line, k) => {
      return '  ' + line
    })
    let t = _.trim(_.join(lines, '\n'))
    f.fast.hasPerfectMatch = true
    await f.pasteWithoutPosition(`${last}\n${t}`)
    return
  }

  if(isDown) {
    let firsts = []
    let hasOther = false

    let indent = ''
    while (hasOther || !_.size(firsts)) {
      if (!_.size(lines)) return
      let line = lines.shift()
      if(hasOther || !_.isEmpty(_.trim(line))) {
        firsts.push(line)
      }
      if(!hasOther && /{\s*$/g.test(line)) {
        hasOther = true
        indent = _.first(line.match(/^\s*/) || [])
      }

      if(hasOther && line === indent + '}') {
        break
      }
    }
    lines = _.map(lines, (line, k) => {
      return '  ' + line
    })
    let t = _.trim(_.join(lines, '\n'))
    f.fast.hasPerfectMatch = true
    await f.pasteWithoutPosition(`${t}\n${_.join(firsts, '\n')}\n`)
    return
  }
};

export const run = async ({}) => {
};
