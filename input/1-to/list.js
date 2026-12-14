// @id 6gny6YB1svr7qmfjwJUMmT
export function main ({child, argStr}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let arg = lastExpression || '[[1]]'


  switch (child) {
    case 'py':
      // language=Python
      f.inputCode(surplusNoLastExpression+`
        list(${arg})
      `)
      break
    default:
      break
  }

}





