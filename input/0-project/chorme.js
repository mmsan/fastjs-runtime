// >> (chrome|msedge)
// @id 6XPG2HszMMcP0Loq1ipkqs
export function main ({child, argStr}) {

  let {argStrTrim} = f.parseArgs(argStr)
  switch (child) {
    case '编辑':
      // language=HTML
      f.inputCode(`
        document.designMode='on'
      `)
      break

    case '上一次结果':
      // language=HTML
      f.inputCode(argStr+`
        $_
      `)
      break


    default:
      break
  }


}


