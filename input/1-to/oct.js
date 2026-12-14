/// 八进制
// @id 2ouWinOEBsBHFBho6wWRFl
export function main ({child, argStr}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let arg = lastExpression || '[[1]]'

  switch (child) {
    case 'py':
      // language=Python
      f.inputCode(surplusNoLastExpression+`
        oct(${arg})
      `)
      break
    default:
      break
  }

}



