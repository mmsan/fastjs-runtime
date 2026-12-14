// @id 4lLKXfzYJsvUuTrsjviXnb
export async function main({argStr, child, search = ''}) {
  switch (child) {
    case 'java':
    case 'cs':
    case 'js':
      if (f.trimmedArgText=='t') {
        f.trimmedArgText='true'
      }
      f.inputCode(f.leadingWhitespace + `
        do{
          ${f.end}
        } while (${f.trimmedArgText || f.n1})${['js'].includes(f.editCodeType) ? '' : ';'}
      `)
      break
  }
}




