// @id 34bx6XfgLBQG881NQ1uhYg
export function main({argStr, child, search}) {

  if(!f.isPy() || !_.isEmpty(search) || f.isDouble) return
  d`xxx(, ➞ xxx(*args, **kwargs`

  let isMatch = false
  if(/[a-zA-Z$_][a-zA-Z$\d_]*\s*\(\s*$/g.test(argStr)) {
    isMatch = true
  }


  if(/\bdef\b/g.test(argStr) && /[a-zA-Z$_][a-zA-Z$\d_]*\s*\(\s*/g.test(argStr)) {
    isMatch = true
  }

  if(isMatch) {
    f.inputCode(f.endTrimmedArgText + `
      ${_.endsWith(f.trimmedArgText, '(') ? '' : ', '}*args, **kwargs
    `)
  }

}



