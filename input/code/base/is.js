// @id 57T5tNk7ji7D7KNVNbIDl8
export async function main ({child, argStr}) {

  let {lastExpression, surplusNoLastExpression, beginSpaceStr, argStrTrim} = f.parseArgs(
    argStr)

  switch (child) {
    // region js
    case 'string':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        typeof ${lastExpression ? lastExpression : '[[var]]'} === 'string'
      `)
      break
    case 'undefined':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        typeof ${lastExpression ? lastExpression : '[[var]]'} === 'undefined'
      `)
      break
    case 'boolean':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        typeof ${lastExpression ? lastExpression : '[[var]]'} === 'boolean'
      `)
      break
    case 'number':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        typeof ${lastExpression ? lastExpression : '[[var]]'} === 'number'
      `)
      break

    case 'object':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression ? lastExpression : '[[var]]'} instanceof Object
      `)
      break
    case 'array':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression ? lastExpression : '[[var]]'} instanceof Array
      `)
      break
    case 'function':
      // >>> js
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression ? lastExpression : '[[var]]'} instanceof Function
      `)
      break
    // endregion


    // region py
    case 'isnull':
      // >>> py
      // language=Python
      f.inputCode(`${beginSpaceStr}${argStrTrim} ` + `
        is None
      `)
      break
    case 'isnotnull':
      // >>> py
      // language=Python
      f.inputCode(`${beginSpaceStr}${argStrTrim} ` + `
        is not None
      `)
      break
    case '属于 类型':
      // >>> py

      f.inputCode(surplusNoLastExpression + `
        isinstance(${lastExpression}, [[type]])
      `)
      break
    case 'islist':
      // >>> py

      f.inputCode(surplusNoLastExpression + `
        isinstance(${lastExpression}, list)
      `)
      break
    case 'isdict':
      // >>> py

      f.inputCode(surplusNoLastExpression + `
        isinstance(${lastExpression}, dict)
      `)
      break
    case '子类':
      // >>> py
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        issubclass(${lastExpression}, [[parentClass]])
      `)
      break
    case 'callable 可调用':
      // >>> py
      // language=HTML
      f.inputCode(`
        callable(${argStrTrim})
      `)
      break
    // endregion

    default:
      break
  }

}



