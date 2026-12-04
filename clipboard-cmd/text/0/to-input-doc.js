// 二维数组缩进
/*
  // xx ➞ x
  // x ➞ x

   ↓
   
  d`xx ➞ x`
  d`x ➞ x`

*/

// @id 4cv7RQdgONTkxPOjNtA4k6
export const getCmds = async ({isForCode, text, lines}) => {
  if(isForCode) return
  if(!(f.isEditFast() && f.isJs())) return
  if(!/^\s*\/\//g.test(text)) return
  let ls = []
  let isErr
  let startSpaces = ''
  _.forEach(lines, (line, i) => {
    line = _.replace(line, /\s*\/\/\s*/g, '')
    if(_.isEmpty(_.trim(line))) {
      ls.push(`${startSpaces}d\`${line}\``)
    } else {
      if(!line.includes('➞')) {
        isErr = true
        return false
      }

      if(!_.size(ls)) {
        startSpaces = _.first(line.match(/^\s*/) || [])
      }
      line = _.replace(line, /\\/g, '\\\\')
      line = _.replace(line, /`/g, '\\`')
      ls.push(`${startSpaces}d\`${line}\``)
    }
  })

  if(!isErr) {
    await f.pasteWithoutPosition(_.join(ls, '\n'))
  }
};

export const run = async ({to}) => {
};


