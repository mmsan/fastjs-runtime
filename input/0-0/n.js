/// n null None
// @id 7drYeh2BoEYA1OAbLAdR3Q
export function main({argStr, child}) {
  let re

  let varName = _.first(argStr.match(/[a-zA-Z$_][a-zA-Z$\d_]*\s*$/g))
  varName = _.trim(varName)
  if (varName && !_.includes(f.keywords(), varName)) {
    f.inputCode(f.argStrTrimEnd + ' ' + `
      = ${f.isPy() ? 'None' : 'null'}${f.endSemicolonSure}
    `)
    return
  }
  switch (child) {
    case 'n':
      // >>> c
      re = `NULL`
      break
    case 'py':
    case 'rs':
      re = `None`
      break

    default:
      re = `null`
      break
  }
  let isStartWithSpace = !f.isSetPropPy && (
    _.endsWith(f.argStrTrim, '=') ||
    _.endsWith(argStr, ' '))
  if (f.argStrTrim && !/([=[9\[\{\(])$/g.test(f.argStrTrim)) {
    re =  '= '+re
  }
  re && f.input.inputString(f.argStrTrimEnd + (isStartWithSpace ? ' ' : '') + re)
}



