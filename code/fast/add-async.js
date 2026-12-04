/*
  + async
  
  function main(){
    await xx()
  }
  
  ↓
  
  async function main(){
    await xx()
  }
*/
// @id 0jZhrACaf7ARy3OLNTm7yU

export function main({text, ins, to, isFirst}) {
  if(isFirst || f.editCodeType !== 'js') return
  let isArrowFun = /^([a-zA-Z$_][a-zA-Z$0-9_]*|\(([a-zA-Z$_][a-zA-Z$0-9_]*\s*,?\s*)+\))\s*=>/g.test(text)
  let isFun = /^[A-Za-z0-9 ]*?\bfunction\b/g.test(text)
  if(!(isArrowFun || isFun)) return
  if(!/\bawait\b/g.test(text) || /\basync\b/g.test(text)) return

  if(isArrowFun) {
    return 'async ' + text
  }

  return _.replace(text, /\bfunction\b/, 'async function')
}


