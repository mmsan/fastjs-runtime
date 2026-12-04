// yy(xxx)
//     └─── ctrl+s ➞ xxx.s
// @id 72MAGQKp8EvBED4jrY8YYK


export async function getVarToNewLine(title, process, isBeforeSure) {
  let {varName, isAfter, isAfterLine, n, isNewLine, isPrintCurrentLine, t} = await f.getVarName()
  if(/\.sh\b/g.test(title)) {
    isAfter = true
    isAfterLine = true
    varName = '$' + varName
  }
  if(!isAfterLine && isBeforeSure === true) isAfter = false
  if(isPrintCurrentLine) {
    await f.ctrlShiftW()
  } else {
    let hasSelection = true
    if(!varName || isAfterLine) {
      hasSelection = false
      await f.ctrlShiftW(n+5)
    }
    
    if(varName || isNewLine) {
      if(isAfter) {
        if(isAfterLine) {
          // language=HTML
          await f.scriptSync(`
            end (5)
            enter
          `)
        } else {
          // language=HTML
          await f.scriptSync(`
            right
            sleep 30
            left
            sleep 50
            end
            sleep 50
            enter
          `)
        }
        await f.sleep(200)
      } else {
        await f.sleep(180)
        let isClion = process === 'clion64'
        // language=HTML
        await f.scriptSync(`
          left (${hasSelection ? 1 : 0})
          sleep 100
          shift enter (${isClion ? 0 : 1})
          home (${isClion ? 1 : 0})
          enter (${isClion ? 1 : 0})
          up (${isClion ? 1 : 0})
        `)
        await f.sleep(20)
      }
    }
  }
  return varName
}

export async function main({context,child}) {
  let {title, process} = context
  switch(child) {
    case 'idea64':
    case 'clion64':
    case 'studio64':
    case 'Code':
    case 'devenv':
      let varName = await getVarToNewLine(title, process)
      
      await f.sleep(20)
      if(!await f.paste(`${varName}.s`)) await f.sleep(120)
      // language=HTML
      await f.scriptSync(`
        shift space
      `)
      break
    
    default:
      break
  }
}


