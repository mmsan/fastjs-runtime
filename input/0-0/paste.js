/// 粘贴
// @id 2LEvjpeR6eBEDSwz9h66mP
//    自动补全前面的空格
//    自动 log 编号

export async function main({context, child, argStr, clip}) {
  let text = f.fast.clipboard.text || (await f.getClipboard()) || f.dataToday.clipText


  // 补首行空格
  if(/^\S/g.test(text)) {
    let lines = _.split(text, /\r?\n/g)
    let spaces
    for (let i = 0; i < _.size(lines); i++) {
      if (i === 0) continue
      let line = lines[i]
      let sp = _.first(line.match(/^\s*/)||[])
      if(!spaces || _.size(spaces)>_.size(sp)) {
        spaces=sp
      }
    }
    text = (spaces||'') + text
  }

  switch(child) {
    case '补空格':
      text = f.trimStartLines(text)
      let lines = _.split(text, /\r?\n/g)
      lines = _.map(lines, (line, k) => f.leadingWhitespace + line)
      await f.pasteWithoutPosition(_.join(lines, `\n`))
      break
    default:
      if(text) {
        // 3 :│ xx ➞ -4 :│ xx  (log 多个副本)
        let regex = /(?<num>\s*\d+)(?<other>\s:\|\s?)/g
        let matchArr
        while ((matchArr = regex.exec(text)) != null) {
          this.has = true
          let other = matchArr.groups.other
          let all = matchArr[0]
          let id = await f.getLogId()
          id = _.padStart(id, 3, ' ')

          text = _.replace(text, all, id + other)

        }

        // log ➞ 合并
        if(this.has && _.includes(text, '\n')) {
          let lines = _.split(text, /\r?\n/g)
          _.remove(lines, (line, i) => _.isEmpty(_.trim(line)))
          let has
          if(_.size(lines) === 3 &&
            _.endsWith(lines[0], '{') &&
            /^\s*}/g.test(lines[2])) {
            lines[0] = _.trimEnd(lines[0])
            lines[1] = _.trim(lines[1])
            lines[2] = _.trimStart(lines[2])
            text = _.join(lines, ' ')
            has = true
          }
          if(!has) {
            lines = _.map(lines, (line, k) => {
              if(k === 0) {
                return line
              }
              return _.trimStart(line) + ';'
            })
            text = _.join(lines, '')
          }
        }

        if(this.has && !_.isEmpty(_.trim(f.argText))) {
          text = f.argText + '\n' + text
        }
        f.dataToday.clipText = text
        await f.pasteWithoutPosition(text)
      }
      break
  }
}


