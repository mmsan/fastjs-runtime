// 控制台快速输入
// >> (chrome|msedge)
// @id 1xKMEXjOpPCx0kjJ1Yeyqm

export function main ({argStr, child}) {
  let {argStrTrim} = f.parseArgs(argStr)
  switch (child) {
    case 'dir 对象':
      // language=JavaScript
      f.inputCode(`
        console.dir(${argStrTrim})
      `)
      break
    case 'table 表格':
      // language=JavaScript
      f.inputCode(`
        console.table(${argStrTrim})
      `)
      break
    default:
      break
  }

}





