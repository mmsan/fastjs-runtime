// 关键字
// @id 6d33eAxPwIEqH4XCwQgirm
export function main ({argStr, child}) {
  let {beginSpaceStr, argStrTrim, surplusNoLastExpression,lastExpression} = f.parseArgs(argStr)

  let re

  switch (child) {
    case 'su success':
      re = `success`
      break
    case 're result':
      re = `result`
      break
    case 'req request':
      re = `request`
      break
    case 'res response':
      re = `response`
      break
    default:
      break
  }

  re && f.input.inputString(argStr + re)
}



