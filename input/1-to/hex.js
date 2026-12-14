/// 十六进制
// @id 0IqvlNw26BQZeDLD1LFLwu
export function main ({child, argStr}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let arg = lastExpression || '[[1]]'

  switch (child) {
    case 'py':
      // language=Python
      f.inputCode(surplusNoLastExpression+`
        hex(${arg})
      `)
      break
    default:
      break
  }

}



