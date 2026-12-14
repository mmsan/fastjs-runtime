/// la lambda
// @id 06Ohz8k4AMRwXRhl5OYPh7
export function main({argStr, child}) {

  let {args, surplusNoArgs} = f.parseArgs(argStr)
  let lastDotArgIndex = _.findLastIndex(args, e => e.includes('.'))
  surplusNoArgs = _.replace(surplusNoArgs, /(?<=,)[, ]+$/g, '')
  let noArgs = args.splice(0, lastDotArgIndex + 1)

  let arg = `${args.length > 0 ? args.join(', ') : ''}`
  if(!f.isPy()) {
    arg = `(${arg})`
  }

  if(args.length === 1) {
    arg = args[0]
  }

  if(f.endsWithSpace) {
    this.end = `{\n${f.leadingWhitespace}  ${f.end}\n${f.leadingWhitespace}}`
  } else {
    this.end = f.end
  }

  switch(child) {
    case 'py':
      if(arg) {
        f.inputCode(surplusNoArgs + `
          lambda ${arg}: ${f.end + f.keepSpace}
        `)
        return
      }
      if(!f.endsWithSpace) {
        f.inputCode(surplusNoArgs + `
          lambda: ${f.keepSpace}
        `)
        return
      }
      if(_.size(args) === 0) {
        arg = f.n1
      }
      f.inputCode(surplusNoArgs + `
        lambda ${arg}: ${f.end + f.keepSpace}
      `)
      break
    case 'java':
      f.input.inputString(`${surplusNoArgs + (noArgs.length > 0 ? (noArgs.join(',') + ', ') : '')}${arg} -> ${this.end}`)
      break
    case 'js':

      if(_.endsWith(surplusNoArgs, ':')) {
        surplusNoArgs += ' '
        this.end += ','
      }

      f.inputCode(`
        ${_.endsWith(surplusNoArgs, ',') ? (surplusNoArgs + ' ') : surplusNoArgs}${args.length === 1 ? _.first(args) : `(${args.join(', ')})`} => ${this.end}
      `)
      break
    case 'rs':
      f.input.inputString(`${surplusNoArgs + (noArgs.length > 0 ? (noArgs.join(',') + ', ') : '')}${arg} => ${this.end}`)
      break
    default:
      f.input.inputString(`${surplusNoArgs + (noArgs.length > 0 ? (noArgs.join(',') + ', ') : '')}${arg} => ${this.end}`)
      break
  }

}





