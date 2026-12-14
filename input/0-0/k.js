// k value
// @id 7Nj3C0GsPYnVJCF91q4sYS
export function main({argStr, child, search}) {
  let {argStrTrim, lastExpression, surplusNoLastExpression, args, surplusNoArgs} = f.parseArgs(argStr)

  let re
  if (search == 'k') {
    search += ' ' + f.n1
  }
  search = _.replace(search, /^.\s/g, '')
  search = _.first(_.split(search, ' '))
  switch (child) {
    case 'py':
    case 'c#':
      if (_.isEmpty(_.trim(argStr)) || _.endsWith(_.trim(argStr), '{')) {
        // language=HTML
        f.inputCode(argStr + `
          ${f.quoteChar}${search}${f.quoteChar}: ${f.end},
        `)
      } else {
        // language=HTML
        f.inputCode(argStr + `
          [${f.quoteChar}${search}${f.quoteChar}] = ${f.end}
        `)
      }
      break
  }

  re && f.input.inputString(argStr + re)
}



