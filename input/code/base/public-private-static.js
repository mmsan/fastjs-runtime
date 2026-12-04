// @id 7NOtTOSugoOfJa9NSYv09P
export function main({child}) {
  switch (child) {
    case 'static':
      // >>> cs | java
      f.argStr = _.replace(f.argStr, /\b(static)\b/g, '')
      this.hasCase = true
    case 'public pu':
    case 'private pr':
      // >>> cs | java
      if (!this.hasCase) {
        f.argStr = _.replace(f.argStr, /\b(public|private)\b/g, '')
      }
      if (new RegExp(`\\b${f.funName}\\b`, 'g').test(f.argStr)) {
        f.argStr = _.replace(f.argStr, new RegExp(`\\s*${f.funName}\\s*`, 'g'), ' ')
      } else {
        if (f.funName === 'static') {
          if (/\b(public|private)\b/g.test(f.argStr)) {
            f.argStr = _.replace(f.argStr, /\b(public|private)\b/g, '$1 static')
          } else {
            f.argStr = f.beginSpaceStr + 'static ' + _.trimStart(f.argStr)
          }
        } else{
          f.argStr = f.beginSpaceStr + `${f.funName} ` + _.trimStart(f.argStr)
        }
      }
      // language=HTML
      f.inputCode(`
        ${f.argStr}
      `)
      break
    case 'ps public static':
      // >>> cs | java
      if (/\b(public|static|private)\b/g.test(f.argStr)) {
        f.argStr = _.replace(f.argStr, /\b(public|static|private)\b/g, '')
      } else {
        f.argStr = 'public static ' + _.trimStart(f.argStr)
      }
      f.inputCode(f.argStr)
      break
    default:
      break
  }
}



