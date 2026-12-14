/// 合并
// @id 2lCW4ildCuktnKfkHlHK7p
export function main ({argStr, child}) {

  let {argStrTrim} = f.parseArgs(argStr)

  switch (child) {
    case '合并':
      // >>> js
      // language=JavaScript
      f.inputCode(`
        ${argStr}.concat(${f.end})
      `)
      break
    case '合并 ':
      // >>> py
      if (argStrTrim.endsWith('List')) {
        // language=Python
        f.inputCode(`
          ${argStr}.extend(${f.end})
        `)
      } else if (argStrTrim.endsWith('Map')) {
        // language=Python
        f.inputCode(`
          ${argStr}.update(${f.end})
        `)
      }

      break

    default:
      break
  }

}



