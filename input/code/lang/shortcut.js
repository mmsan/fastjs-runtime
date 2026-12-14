///  ↑↑↑
// @id 4B8EqUILC8uKTZ1xdQmxuE
// >>> .*\.scs\b
export function main({child, argStr}) {
  switch (child) {
    case 't':
    case 'name 命令名':
      // language=HTML
      f.inputCode(`
        /// ${f.trimmedArgText||f.end}
      `)
      break
    case 'j join':
      if (/(?<=\D)\d$/g.test(argStr)) {
        this.index = _.last(argStr)
        argStr = argStr.substring(0, _.size(argStr)-1)
      }
      // language=HTML
      f.inputCode(argStr + `
        {${this.index||f.n1}?${f.end}}
      `)
      break
    default:
      break
  }
}


