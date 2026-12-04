/*
+ lambda body

lines = _.map(lines, (line, k) => )
                                 └──── 起始位置
                                 
 ↓

lines = _.map(lines, (line, k) => {
  
  return line
})

*/
// @id 5t4oUVc3l25S52G5wNWV1R

export async function main({text,lastText, ins, to, filesDone, source, isFirst}) {
  if(!(f.isJs() || f.isCs())) return
  if (!/^\(.*=>\s*\)$/g.test(lastText)) return
  let funName = _.first(text.match(/[a-zA-Z$_][a-zA-Z$0-9_.]*(?=\s*\(.*=>\s*\)$)/g)||[])

  if(funName === '_.map') {
    let elName = _.first(text.match(/(?<=\()[a-zA-Z$_][a-zA-Z$0-9_]*(?=\s*,\s*[a-zA-Z$_][a-zA-Z$0-9_]*\)\s*=>\s*\)$)/g)||[])
    text = text.substring(0, _.size(text)-1)+`{[[<return � "return ${elName||'v'}" � shift return>]]})`
    f.fast.hasPerfectMatch = true
    await f.paste(text)
    return
  }
  text = text.substring(0, _.size(text)-1)+'{[[<return>]]})'
  f.fast.hasPerfectMatch = true
  await f.paste(text)
}



