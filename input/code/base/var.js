/// 变量 va
// @id 0hbI3bgJ0ap7H4l36p2blO

export function main ({context, argStr, child}) {
  let {argStrTrim, surplusNoArgs} = f.parseArgs(argStr)

  switch (child) {
    case 'java':
      f.inputPostfix(argStr, '.var')
      break
    case 'js':
      f.inputCode(`
        let [[name]] = ${argStrTrim || '[[value]]'}
      `)
      break
    case 'cs':
      f.inputCode(`
        var [[name]] = ${argStrTrim || '[[value]]'}
      `)
      break
    case 'py':
      // language=Python
      f.inputCode(`
        [[name]] = ${argStrTrim || '[[value]]'}

      `)
      break
    default:
      break
  }


}



