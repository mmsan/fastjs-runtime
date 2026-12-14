// >> idea64
// @id 3dqMLWnvXY5S16hiBvQbmL

export function main({argStr, child}) {
  let {lastExpression, argStrTrim} = f.parseArgs(argStr)
  let funName = _.first(_.split(child, /\s+/))
  switch (child) {
    case 'var':
      if (/\.py\b/g.test(f.fast.currentWindow.title)) {
        // language=HTML
        f.inputCode(`
          [[varName]] = ${argStrTrim}
        `)
        break
      }
      f.inputPostfix(argStr, '.'+funName)
      break
    default:
      break
  }

}



