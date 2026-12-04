/*
  选中可以优化缩进的代码块
  
      f.info(`
  xxx
`)
*/
// @id 7QTqxchdjk4B3CRIN495M0

export async function main({text, ins, to, isFirst}) {
  if (isFirst || !f.isJs() || !f.isEditFast() || to || !/(?<=(\r?\n|^))\s*`.*\)\s*(?=(\r?\n|$))/g.test(text)) return
  let code = _.first(text.match(/(?<=(\r?\n|^))\s+.+\(.*`\s*\r?\n[\s\S]+`.*\)\s*(?=(\r?\n|$))/g))
  if (code) {
    let lines = _.split(_.trimEnd(code), /\r?\n/g)
    let first = lines.shift()
    let last = lines.pop()
    let isSameIndent = (_.size(first) - _.size(_.trimStart(first))) === (_.size(last) - _.size(_.trimStart(last)))
    if (!isSameIndent && !_.includes(_.replace(_.join(lines, '\n'), /\\`/g, ''), '`')) {
      f.fast.hasPerfectMatch = true
      setTimeout(async () => {
        await f.selectTextInSelection(code, await f.ctrlC())
        const {getCmds} = await import('../../clipboard-cmd/text/0/indent-info.js')
        let text1 = await f.ctrlC()
        getCmds({text: text1, textTrim:_.trim(text1), lines:_.split(text1, /\r?\n/g)})
      }, 100)
    }
  }
}



