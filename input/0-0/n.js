/// n null None
// @id 7drYeh2BoEYA1OAbLAdR3Q
export function main({argStr, child}) {
  let re

  let varName = _.first(argStr.match(/[a-zA-Z$_][a-zA-Z$\d_]*\s*$/g))
  varName = _.trim(varName)
  if (varName && !_.includes(f.keywords(), varName)) {
    f.inputCode(f.endTrimmedArgText + ' ' + `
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
    _.endsWith(f.trimmedArgText, '=') ||
    _.endsWith(argStr, ' '))
  if (f.trimmedArgText && !/([=[9\[\{\(])$/g.test(f.trimmedArgText)) {
    re =  '= '+re
  }
  re && f.input.inputString(f.endTrimmedArgText + (isStartWithSpace ? ' ' : '') + re)
}



