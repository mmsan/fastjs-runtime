// @id 0uEYnSeoPJY2TjKYBzBWjA
export function main ({child, argStr}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let arg = lastExpression || '[[1]]'

  switch (child) {
    case 'js':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        parseFloat(${arg})
      `)
      break
    case 'py':
      // language=Python
      f.inputCode(surplusNoLastExpression+`
        float(${arg})
      `)
      break
    default:
      break
  }

}





