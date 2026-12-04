/// u undefined
// @id 31zkL7vvUJjOz4nXO6dG5c
export function main({argStr, child}) {
  let re
  
  switch(child) {
    case 'js':
      if(/[a-zA-Z$_][a-zA-Z$\d_]*\s*$/g.test(argStr)) {
        f.inputCode(f.argStrTrimEnd + ' ' + `
          = undefined
        `)
        return
      }
      
      
      re = 'undefined'
      break
  }
  
  
  re && f.input.inputString(f.argStrTrimEnd + (_.endsWith(f.argStrTrim, '=') ? ' ' : '') + re)
}



