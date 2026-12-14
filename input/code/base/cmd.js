// 执行命令
// @id 4yqDblHWR0fEyCRfVGDpGI
export function main ({argStr,child}) {

  let {beginSpaceStr, argStrTrim} = f.parseArgs(argStr)

  let cmdStr = f.util.unQuotes(argStrTrim)
  let hasQuotes=cmdStr!==argStrTrim

  switch (child) {
    case 'py':
      if (hasQuotes) {
        cmdStr=`'${cmdStr}'`
      }
      // language=Python
      f.inputCode(beginSpaceStr+`
        os.system(${cmdStr || f.n1})
      `)
      break
    default:

      break
  }




}




