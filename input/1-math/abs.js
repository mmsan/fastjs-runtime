/// 绝对值
// @id 3s0TbJnBZIvEdndQqHcPNv
export function main ({child, argStr}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let arg = lastExpression || '[[1]]'

  switch (child) {
    case 'js':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        Math.abs(${arg})
      `)
      break
    case 'py':
      // language=Python
      f.inputCode(surplusNoLastExpression+`
        ${f.fDot}abs(${arg})
      `)
      break
    default:
      break
  }

}



