// @id 7AubZdhdaawYmKgfICOXx5
export function main({argStr, child}) {

  let {argStrTrim, beginSpaceStr} = f.parseArgs(argStr)


  let singular
  if (/[a-zA-Z$_][a-zA-Z$\d_]*/g.test(argStrTrim)) {
    singular = f.singular(argStrTrim)
  }

  switch (child) {


    case 'cs':
      if (/^\d+$/g.test(argStrTrim)) {
        let lastExpression=f.lastExpression
        let len = parseInt(lastExpression) ? parseInt(lastExpression) : (lastExpression ? `${lastExpression}.Count` : '')
        f.input.inputString(`${f.beforeLastExpression}for (var i = 0; i < ${len}; i++) {}`)
        if (!len) {
          for (let i = 0; i < 10; i++) {
            f.input.script('Left')
          }
        } else {
          f.input.script('Left')
          f.input.script('return')
        }
        return
      }

      f.input.inputString(`${beginSpaceStr}foreach (var e in ${argStrTrim}) {}`)
      f.input.script('Left')
      f.input.script('return')
      break

    case 'java':
      if (f.fast.currentWindow.process === 'idea64') {
        if(/^\d+$/g.test(f.lastExpression)) {
          f.inputPostfix(f.argText, '.fori')
          return
        }
        f.inputPostfix(f.argText, '.for')
      } else {
        // language=HTML
        f.inputCode(beginSpaceStr + `
          for ([[Object]] e : ${argStrTrim}) {
          ${f.end}
          }
        `)
      }

      break
    case 'kv forkv  ':
      // >>> java
      f.inputPostfix(f.endTrimmedArgText+'.entrySet()', '.for')
      break
    case 'k key fork ':
      // >>> java
      f.inputPostfix(f.endTrimmedArgText+'.keySet()', '.for')
      break


    default:
      break
  }

}



