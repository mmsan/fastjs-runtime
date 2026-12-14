/// self
// @id 0fsb8JRX9ATlzGMxEkLwkD
// xxx.this ➞ this.xxx=xxx
export function main({child, argStr}) {
  let varName = argStr.match(/[a-zA-Z$_][a-zA-Z$\d_]*(?=\s*=)/g)

  let that = 'this'
  if (f.isPy()) {
    that='self'
  }


  let r=`${that}.${f.lastExpression} = ${f.lastExpression}`
  if (varName) {
    let surplus = _.replace(argStr, /^.*?=/g, '=')

    r=`${that}.${varName} ${surplus}`
  }


  switch (child) {
    case 'py':
      // language=Python
      f.inputCode(f.leadingWhitespace + `
          ${r}
          ${f.end}
      `)
      break
    case 'java':
    case 'cs':
      this.hasSep = true
    case 'js':
      f.inputCode(f.leadingWhitespace + `
        ${r}${this.hasSep ? ';' : ''}
        ${f.end}
      `)

      if (!f.isIdea64()) return

      _.delay(() => {
        // language=HTML
        f.input.script(`
          back
        `)
      }, 1100)
      break
  }

}




