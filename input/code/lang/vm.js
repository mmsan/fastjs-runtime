// >>> .*\.vm\b.*
// @id 02GmJ41VbsSeEkO9hWYiX3

function toLineHead () {
  for (let i = 0; i < 10; i++) {
    f.input.script('shift tab')
  }
}

export function main ({argStr, child}) {
  let {argStrTrim, beginSpaceStr} = f.parseArgs(argStr)
  switch (child) {
    case 's':
      // language=JavaScript
      f.inputCode(argStr+`
        \${s}
      `)
      break
    case 'if':
      // language=JavaScript
      f.inputCode(' ' + `
        #if(${argStr.trim() || f.n1})
        ${beginSpaceStr}${f.end}
        #end
      `, true)
      break
    case 'if line 行':
      // @i18n inlineIf
      // language=JavaScript
      f.inputCode(argStr + `
        #if(${f.n1})${f.n2}#end
      `, true)
      break
    case 'else':
      // >>> .*\.vm\b.*e
      // language=JavaScript
      f.inputCode(' ' + `
        #else
        ${beginSpaceStr}${f.end}
      `, true)
      break
    case 'elseif elif':
      // language=JavaScript
      f.inputCode(' ' + `
        #elseif(${argStr.trim() || f.n1})
        ${beginSpaceStr}${f.end}
      `, true)
      break
    case 'set':
      // language=JavaScript
      f.inputCode(' ' + `
        #set($${argStrTrim || '[[varName]]'} = ${f.end})
      `, true)
      break
    case 'for':
      // language=JavaScript
      f.inputCode(' ' + `
        #foreach($e in ${argStrTrim || f.n1})
        ${beginSpaceStr}${f.end}
        #end
      `, true)
      break
    case '包含':
      // language=JavaScript
      f.inputCode(argStr + `
        .contains(${f.end})
      `, true)
      break
    case 'index':
      // language=JavaScript
      f.inputCode(argStr + `
        $velocityCount
      `, true)
      break
    case '引入':
      // language=JavaScript
      f.inputCode(' ' + `
        #parse("./template/${f.end}.vm")
      `, true)
      break
    default:
      break
  }

}


