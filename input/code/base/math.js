
// @id 5oemDxNDb9I6rTi3Xh7W40
export async function main ({child, argStr}) {

  let {lastExpression,surplusNoLastExpression} = f.parseArgs(argStr)


  switch (child) {
    case 'fixed 小数位数':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression+`
        ${lastExpression?lastExpression:'[[float]]'} = parseFloat(
          parseFloat(${lastExpression?lastExpression:'[[float]]'}.toString())
            .toFixed(2)
            .replace(/\\.?0+$/, '')
        )
      `)
      break;

    case 'sqrt 开方':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression+`
        Math.sqrt(${lastExpression})
      `)
      break;
    case 'pow 次方':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression+`
        Math.pow(${lastExpression}, [[(3)]])
      `)
      break;

    default:
      break;
  }


}



