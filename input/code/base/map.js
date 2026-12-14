// @id 08nbrvWT8J1EoVKxUEDAro
export function main({argStr, child}) {

  let {argStrTrim, args, surplusNoArgs, lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let varName = f.to.humpName(argStrTrim) + 'Map'


  let keyClass = '[[keyClass]]'
  let valueClass = '[[valueClass]]'
  if (args.length > 1) {
    keyClass = args[args.length - 2]
    valueClass = args[args.length - 1]
  } else if (args.length === 1) {
    valueClass = args[0]
  }
  switch (child) {
    case 'java':
      f.inputCode(surplusNoArgs + `
        Map<${keyClass}, ${valueClass}> ${varName} = new HashMap();
      `)
      break
    default:
      break
  }

}




