/// 向下取整
// @id 0GVkQdHEAuw66IPU4yanbK
export function main ({child, argStr}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let arg = lastExpression || '[[1]]'

  let dest=''
  if (/^\s*$/g.test(surplusNoLastExpression) && /^[a-zA-Z$_][a-zA-Z$\d_]*$/g.test(lastExpression)) {
    dest=`${lastExpression} = `
  }

  switch (child) {
    case 'js':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${dest}parseInt(${arg})
      `)
      break
    case 'py':
      // language=Python
      f.inputCode(surplusNoLastExpression+`
          ${dest}int(${arg})
      `)
      break
    default:
      break
  }

}



