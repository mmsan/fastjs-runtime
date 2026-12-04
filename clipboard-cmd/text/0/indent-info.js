// 整理 f.info 代码块缩进
/*

    f.info(`
  xxx
`)
   
   ↓
    
    f.info(`
      xxx
    `)
    
*/

// @id 2Llx0WLUBTJnBRaK9IT2tJ
export const getCmds = ({isForCode, textTrim, text, lines}) => {
  if (!(f.isEditFast() && f.isJs())) return
  if (!_.startsWith(text, ' ')) return
  
  if (/`.*\)\s*$/g.test(text)) {

    {
      let startIndex = -1
      let endIndex = -1
      _.forEach(lines, (line, i) => {
        if (startIndex < 0 && /\(.*`\s*$/g.test(line)) {
          startIndex = i
          return
        }

        if (endIndex < 0 && /^\s*`.*\)\s*$/g.test(line)) {
          endIndex = i
          return false
        }
      })

      if (startIndex !== -1 && endIndex !== -1) {
        let spacesStart = _.first(lines[startIndex].match(/^\s*/g))
        let spacesEnd = _.first(lines[endIndex].match(/^\s*/g))
        let has = false
        if (_.size(spacesStart) > _.size(spacesEnd)) {
          let add = spacesStart.replace(spacesEnd, '')
          lines = _.map(lines, (line, k) => {
            if (k <= startIndex || k > endIndex) return line
            return add + line
          })
          has = true
        } else if (_.size(spacesStart) < _.size(spacesEnd)) {
          let sub = spacesEnd.replace(spacesStart, '')
          lines = _.map(lines, (line, k) => {
            if (k <= startIndex || k > endIndex) return line
            return line.replace(sub, '')
          })
          has = true
        }
        if (has) {
          let to =_.join(lines, '\n')
          
          if(_.trim(to) !== textTrim) {
            f.fast.hasPerfectMatch = true
            f.pasteWithoutPosition(to).then()
            return
          }
        }
      }
    }


    // xxx
    //   `)
    let has
    let hasLess
    let lines_ = []
    let hasStart = false
    let hasEnd = false
    let indent = _.first(text.match(/ +(?=`.*\)\s*$)/g)) + '  '
    _.forEach(lines, (line, i) => {
      let isFirst = false
      let isEnd = false
      if (!hasStart) {
        hasStart = /\(.*`\s*$/g.test(line)
        if (!hasStart) return
        isFirst = true
      }

      // 允许末尾空行
      if (hasEnd && !_.isEmpty(_.trim(line))) return false


      if (!hasEnd) {
        hasEnd = /^\s*`.*\)\s*$/g.test(line)
        isEnd = true
      }

      let startSpaces = _.first(line.match(/^\s+/g))
      if (!isEnd && !_.isEmpty(_.trim(line)) && _.size(startSpaces) < _.size(indent)) {
        if (isFirst) {
          let line_ = indent.substring(2) + _.trimStart(line)
          if (line !== line_) {
            has = true
          }
          lines_.push(line_)
        } else {
          let line_ = indent + _.trimStart(line)
          if (line !== line_) {
            has = true
          }
          lines_.push(line_)
        }
        hasLess = true
      } else {
        lines_.push(line)
      }
    })


    if (_.size(lines_) === 2 && _.isEmpty(_.trim(_.first(lines_)))) {
      lines_[0] = lines_[0] + f.end
    }

    if (has || hasLess) {
      let dest = _.replace(_.join(lines_, '\n'), /\n{2,}/g, '\n')
      text = _.replace(text, /\r?/g, '')
      if (text !== dest) {
        f.fast.hasPerfectMatch = true
        if (!_.endsWith(dest, '\n')) {
          dest+='\n'
        }
        f.input.inputString(dest)
        return
      }

    }
  }


};

export const run = async ({to}) => {
  // language=HTML
  f.input.inputString(to)
};


