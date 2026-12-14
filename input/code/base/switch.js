/// swi
// @id 5i73AJ7CPIFZsGbDCazeCy
export function main({child, argStr}) {

  let {lastExpression, surplusNoLastExpressionargs, args} = f.parseArgs(argStr)

  args = _.split(f.trimmedArgText, /\s+/g)

  switch (child) {
    case 'switch swi ':
      // >>> py
      if (argStr && args.length === 0) {
        args.push(argStr.trim())
      }
      if (args.length === 0) {
        args = ['[[0]]']
      } else {
        let isFirst = true
        args = args.map(e => {
          if (isFirst) {
            isFirst = false
            return e
          }
          if (!/^\d+$/.test(e)) {
            return `'${e}'`
          }
          return e
        })
      }
    {

      let condition = args.shift()

      let cases=''
      if (_.size(args)>0) {
        _.forEach(args, (arg, i) => {
          cases+=`
            case ${arg}:
                pass
        `
        })
      } else {
        cases=`
            case ${f.n1}:
                pass
        `
      }

      cases = _.replace(cases, /\n\s*\n/g, '\n')
      cases = _.trim(cases)
      f.inputCode(`
        match ${condition}:
            ${cases}
            case default:
                pass
      `)
    }

      break
    case 'switch':
    case 'swi':
      // <<< .*
      if (argStr && args.length === 0) {
        args.push(argStr.trim())
      }
      if (args.length === 0) {
        args = ['[[0]]']
      } else {
        let isFirst = true
        args = args.map(e => {
          if (isFirst) {
            isFirst = false
            return e
          }
          // if (!/^\d+$/.test(e)) {
          //   return `"${e}"`
          // }
          return e
        })
      }
      let condition = args.shift()
      let qStr = f.getQStr()

      if (args.length === 0) {
        f.inputCode(`
          switch (${condition||f.n1}) {
            case ${qStr}${f.n2}${qStr}:
              ${f.end}
              break${f.isJs() ? '' : ';'}
            default:
              break${f.isJs() ? '' : ';'}
          }
        `)

        break
      }
      f.inputCode(`
        switch (${condition}) {
          ${args.map(value => `case ${qStr}${value}${qStr}:
            [[${value + 'body'} body]]
            break${f.isJs() ? '' : ';'}`)
            .join('\n          ')}
          default:
            break${f.isJs() ? '' : ';'}
        }
      `)
      break
    case 'c ': // + 空格 ➞ 不被识别成针对c语音
    // <<< [^})\s:]\s*$
    case 'case':
      lastExpression=f.trimmedArgText
      if (!lastExpression) {
        lastExpression = f.n1
      }
      lastExpression = f.util.unQuotes(lastExpression)
      let caseStr = f.isJs() ? `'${lastExpression}'` : `"${lastExpression}"`
      caseStr = _.replace(caseStr, /\/\/\/\s+/g, '')
      f.inputCode(`
        case ${caseStr}:
          ${f.end}
          break${f.endSemicolonSure}
      `)
      break
  }


}




