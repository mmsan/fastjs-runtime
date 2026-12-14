/// 锁
// @id 7UD9lyu22yu3oBDHwAuIWS
//  ➞ ${lastExpression}
export function main ({argStr, child}) {
  var {argStrTrim, surplusNoLastExpression} = f.parseArgs(argStr)

  let re
  let argStr_ = argStr
  switch (child) {
    case '锁':
      // >>> py
      // language=Python
      f.inputCode(`
          ${argStrTrim || 'lock'}.acquire()
      `)

      break
    case '新建 创建 new':
      // >>> py
      // language=Python
      f.inputCode(`
          ${argStrTrim || 'lock'} = threading.Lock()
      `)

      break
    case '解锁':
      // >>> py
      // language=Python
      f.inputCode(`
          ${argStrTrim || 'lock'}.release()
      `)

      break
    default:
      break
  }

}



