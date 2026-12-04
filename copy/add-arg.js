// @id 55ADHZoV9Oa19Vn0GaDdWt
export async function main({argStr, child, index, lines, copies}) {
  switch (child) {
    case '加参数':
      let regex = /(?<start>^|^.*\s+)(?<funName>[a-zA-Z$_][a-zA-Z$0-9_]*)(?<left>\s*\(.*)(?<right>\)\s*\{)/g
      let matchArr
      while ((matchArr = regex.exec(argStr)) != null) {
        let funName = matchArr.groups.funName
        funName = matchArr.groups.funName
        let all = matchArr[0]
        if(!_.includes(f.keywords(), funName)) {
          let reg = new RegExp(regex.source, regex.flags)

          let all_ = _.replace(all, reg, `$<start>$<funName>$<left>, ${f.end}$<right>`)
          argStr = _.replace(argStr, new RegExp(`^${_.escapeRegExp(all)}`, 'g'), all_)
          await f.paste(argStr)
        }
      }

      break
  }
}


