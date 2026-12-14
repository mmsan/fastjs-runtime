// @id 4N6bjBYrYbMpVV7qj1RKYT
export async function main ({child, argStr}) {

  let {lastExpression, surplusNoLastExpression} = f.parseArgs(
    argStr)

  let eq='=='
  if (f.isJs()) {
    eq='==='
  }

  let neq='!=='
  if (f.isJs()) {
    neq='!=='
  }

  switch (child) {
    case 'is':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if (${lastExpression} ${eq} ${f.n1}) {
          ${f.end}
        }
      `)
      break
    case 'not':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if (${lastExpression} ${neq} ${f.n1}) {
          ${f.end}
        }
      `)
      break

    default:
      break
  }

}



