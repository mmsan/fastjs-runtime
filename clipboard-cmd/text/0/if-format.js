// @id 6G8PQKOejMTkGuQPJxMsIc
export const getCmds = async ({isForCode, text}) => {
  if (isForCode) return
  
  if (!['js', 'cs', 'java', 'go'].includes(f.editCodeType)) return
  if (!['return', 'break', 'continue'].includes(text)) return
  f.fast.hasPerfectMatch = true
  
  let keyword = text
  let i = 0
  let t = null
  let hasIf = false
  let startSpaces
  while (true) {
    await f.ctrlW()
    i++
    let t_ = await f.ctrlC()
    if (t === t_) break
    t = t_
    if (_.includes(t, '\n')) {
      startSpaces = _.first(t.match(/^\s*/g))
      break
    }
    if (/^\s*if\b/g.test(t)) {
      hasIf = true
      break
    }
  }
  
  // ➞ lines
  if (hasIf) {
    let ss = _.split(t, new RegExp(`\\b${keyword}\\b`, 'g'))
    if (_.size(ss) <= 2) {
      let s = _.trimEnd(ss[0]) + ' {\n' + keyword + (ss[1] || '') + f.end + '\n}'
      await f.paste(s)
      return
    }
  }
  
  
  // ➞ a line
  {
    let t = null
    let hasIf = false
    while (true) {
      await f.ctrlW()
      i++
      let t_ = await f.ctrlC()
      if (t === t_) break
      t = t_
      if (/^\s*if\b/g.test(t)) {
        hasIf = true
        break
      }
      let lines = _.split(t, /\r?\n/g)
      _.remove(lines, line => _.isEmpty(_.trim(line)))
      if (_.size(lines)>3) break
    }

    if (hasIf) {
      const {toALine} = await import('../format-if.js')
      let t_ = toALine(t)
      if (t_) {
        await f.paste(t_)
        await f.left()
        return
      }
    }
  }
  
  await f.ctrlShiftW(i)
};

export const run = async ({}) => {
};
