/// 键值
// @id 6oxhrgHVXBmVXCLhgkEb9d
export function main ({argStr, child}) {

  let {argsAll,beginSpaceStr} = f.parseArgs(argStr)



  let k=argsAll[0]
  let v = f.end

  if (k) {
    v = argStr.replace(k, '').trim()
  }

  switch (child) {
    case 'js':
      // language=JavaScript
      f.inputCode(`
        ${beginSpaceStr}${k || f.n1}: ${v || f.n2},
      `)
      break
    case 'py':
      // language=Python
      f.inputCode(`
        ${beginSpaceStr}'${k || f.n1}': ${v || f.n2},
      `)

      break

    default:
      break
  }

}



