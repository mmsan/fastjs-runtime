// 创建对象
// @id 7EkBWT4J3udwMDLQjZxLg7
export function main ({argStr, child}) {

  argStr=argStr.trim()
  switch (child) {
    case 'java':
      let className=argStr.replace(/^[a-z]/g, (e) => e.toUpperCase())
      let varName=argStr[0].toLowerCase()
      // language=JavaScript
      f.inputCode(`
        ${className} ${varName} = new ${className}();
      `)
      // language=HTML
      f.input.script(`
        return
      `)


      break

    default:
      break
  }

}



