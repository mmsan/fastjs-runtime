/// 区域 代码块
// @id 5CNJz7O0rmQwQBw7sZr9ZR
export async function main({argStr, child}) {

  let re

  let {argStrTrim, beginSpaceStr} = f.parseArgs(argStr)
  switch (child) {
    case 'cs':
      // language=HTML
      await f.inputSync( `
        #region ${argStr.trim()}
        ${f.end}#endregion
      `)
      return
    case 'py':
      // language=Python
      f.inputCode(`
          # region ${argStrTrim.trim() || f.n1}
          # endregion
      `)
      break
    case 'sql':
      // >>> .*\.*sql\b.*
      // language=Python
      f.inputCode(`
          # region ${argStrTrim.trim() || f.n1}
          # endregion
      `)
      break

    default:
      // language=JavaScript

      f.inputCode(beginSpaceStr + `
        // region ${argStrTrim.trim() || f.n1}
        // endregion
      `)
      break
  }

}


