/*

in while + 时间限制

while (true) {
  sj
  └───────────────────── 时间-限制
  await f.sleep(20)
}

↓

let t_ = new Date()
while (true) {
  if (new Date() - t_ > 6000) break
  await f.sleep(20)
}

*/
// @id 7iVezX92neQpuanjHr70Xu

import {getTimeStr} from "../input/code/base/while.js";
export async function main({text, lines, ins, cmds, isFirst}) {
  if (isFirst || !/^\s*while\b/g.test(text)) return
  let {has, cmd} = await f.hasCmd('时间-限制', cmds)
  if (!has) return
  
  let regExp = new RegExp(`(?<=(\\r?\\n\\s*|^))${_.escapeRegExp(cmd)}(?=(\\r?\\n|$))`, 'g')
  if (!regExp.test(cmd)) return
  
  
  let {timeDefine, timeBreak} = getTimeStr()
  
  text = _.first(text.match(/^\s*/g)) + timeDefine + '\n' + text
  text = _.replace(text, regExp, timeBreak)
  return text
}








