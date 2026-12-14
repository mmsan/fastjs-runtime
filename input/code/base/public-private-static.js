// @id 7NOtTOSugoOfJa9NSYv09P
export function main({child}) {
  switch (child) {
    case 'static':
      // >>> cs | java
      f.argText = _.replace(f.argText, /\b(static)\b/g, '')
      this.hasCase = true
    case 'public pu':
    case 'private pr':
      // >>> cs | java
      if (!this.hasCase) {
        f.argText = _.replace(f.argText, /\b(public|private)\b/g, '')
      }
      if (new RegExp(`\\b${f.funName}\\b`, 'g').test(f.argText)) {
        f.argText = _.replace(f.argText, new RegExp(`\\s*${f.funName}\\s*`, 'g'), ' ')
      } else {
        if (f.funName === 'static') {
          if (/\b(public|private)\b/g.test(f.argText)) {
            f.argText = _.replace(f.argText, /\b(public|private)\b/g, '$1 static')
          } else {
            f.argText = f.leadingWhitespace + 'static ' + _.trimStart(f.argText)
          }
        } else{
          f.argText = f.leadingWhitespace + `${f.funName} ` + _.trimStart(f.argText)
        }
      }
      // language=HTML
      f.inputCode(`
        ${f.argText}
      `)
      break
    case 'ps public static':
      // >>> cs | java
      if (/\b(public|static|private)\b/g.test(f.argText)) {
        f.argText = _.replace(f.argText, /\b(public|static|private)\b/g, '')
      } else {
        f.argText = 'public static ' + _.trimStart(f.argText)
      }
      f.inputCode(f.argText)
      break
    default:
      break
  }
}



