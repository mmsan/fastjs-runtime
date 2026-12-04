
// @id 7MnIuavKSra73uoTmSvBaN
export function main({argStr, search}) {
  d`;x ➞ \`alt+j\` 定位字母`
  d`;xx ➞ 前半行查找 | \`ctrl+f\``
  search = search.trim()
  if (_.size(_.trim(search)) > 2 && argStr.includes(search)) {
    argStr = argStr.replace(search, f.end + search)
    f.input.inputString(argStr)
    _.delay(() => {
      // language=HTML
      f.input.script(`
        F22
      `)
    }, 600)
    return
  }

  // ;x ➞ alt+j
  _.delay(async () => {
    await f.clearCmdstr(argStr)
    if (/^[A-Za-z0-9]$/g.test(search)) {
      if (f.isCs()) return
      // language=HTML
      await f.scriptSync(`
        alt j
        sleep 100
        ${_.toLower(search)}
      `)
      return
    }
   
    // ctrl f
    await f.scriptSync(`
      ctrl f
      sleep 300
      "${search}"
    `)
  })


}



