
/*
py:
+ indent after colon

xxx:           xxx:
a = 0    ➞        a = 0
b = 0              b = 0

*/
// @id 2vPwFBR2H7gnVwWpkiuDif
export async function main({text, ins, to, filesDone, cmds, isFirst, startLine, lastText}) {
  if (isFirst) return

  if (f.editCodeType !== 'py') return

  if(!f.isPy()) return

  const {toALine} = await import('../clipboard-cmd/text/format-indent-py.js')


  let ss = text.split(lastText)
  if (_.size(ss) !== 2) return


  let text_ = toALine(ss[0]+lastText)
  if(text_) {
    return text_+ss[1]
  }
}



