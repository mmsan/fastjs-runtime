/*

简化

jh ➞ 简化 删除多余空行 合并if

*/
// @id 61qPAU2DN3MMM2DkSVyd6c
export async function main({text, ins, to, filesDone, cmds, isFirst}) {
  if (isFirst) return
  
  if (f.editCodeType === 'py') return
  let {has, cmd} = await f.hasCmd('简化', cmds)
  if (!has) return
  
  let {t, n} = await f.ctrlWUntil(t => {
    if (/^(?<spaces>\s*)\S[\s\S]+?\r?\n\k<spaces>\S?(}|  break).*\s*$/g.test(t)) if (!/^\s*if\b/g.test(t)) return true
  })
  
  // 删除多余空行
  let t_ = _.replace(t, /( *\r?\n){4,}/g, '\n\n\n')
  t_ = _.replace(t_, /( *\r?\n){2,}(?= *(}|break))/g, '\n')
  t_ = _.replace(t_, /( *\r?\n){3,}(?= *return\b)/g, '\n\n')
  t_ = _.replace(t_, /(?<=\{)( *\r?\n){2,}/g, '\n')
  
  t_ = _.replace(t_, /\((?<var>[a-zA-Z$_][a-zA-Z$0-9_]*)\)\s*=>/g, '$<var> =>')
  // if ➞ a line
  const {toALine} = await import('../clipboard-cmd/text/format-if.js')
  t_ = toALine(t_) || t_
  if (t_ !== t) {
    t_ = _.replace(t_, new RegExp(`(\\r?\\n|^)\\s*${_.escapeRegExp(cmd)} *(\\r?\\n|$)`, 'g'), f.end + '\n')
    return t_
  }
  
  await f.ctrlShiftW(n)
}


