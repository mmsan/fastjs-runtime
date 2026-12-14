/// not 取反29 非 ! .fe
// @id 6lzT8Cghf0SDMfoTOEvGGW
// a.fei ➞ !a
// a.fei ] ➞ a = !a
import {negate} from "../code/base/if.js";

export function main({argStr, child}) {
  
  
  let {argStrTrim, lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)
  
  
  let prefix = ''
  if(f.has29 ||
    (f.endsWithSpace && /^([a-zA-Z$_][a-zA-Z$\d_]*\.?)+$/g.test(_.trim(argStr)))) {
    prefix = lastExpression + ' = '
  }
  
  
  let isLastExp = f.isInParenthesis || !f.endsWithSpace
  
  surplusNoLastExpression = _.trimEnd(surplusNoLastExpression)
  
  
  if(/[|&]$/g.test(surplusNoLastExpression)) {
    surplusNoLastExpression += ' '
  }
  let hasExclamation = true
  if(isLastExp) {
    let exp = _.trimEnd(surplusNoLastExpression)
    if(_.endsWith(exp, '!') || (
      f.isPy() && _.endsWith(exp, 'not')
    )) {
      hasExclamation = false
      surplusNoLastExpression = _.replace(surplusNoLastExpression, /!$/g, '')
    } else {
      if(isLastExp) {
        let {condition, surplusNoCondition} = f.getCondition(argStr)
        if(new RegExp(`(((?<![-=])>)|<|>=|<=|===?|!==?)\\s*${_.escapeRegExp(lastExpression)}$`, 'g').test(condition)) {
          lastExpression = condition
          surplusNoLastExpression = surplusNoCondition
        }
      }
      let lastExpression2 = negate(lastExpression)
      if(lastExpression2 != lastExpression) {
        lastExpression = lastExpression2
        hasExclamation = false
      }
    }
    
  } else {
    let s = argStrTrim
    s = _.replace(s, /\([^()]*\)/g, '')
    s = _.replace(s, /\([^()]*\)/g, '')
    s = _.replace(s, /\([^()]*\)/g, '')
    s = _.replace(s, /\([^()]*\)/g, '')
    
    if(!/(\|\||&&| or | and )/g.test(s)) {
      if(/^(!|not)/g.test(s)) {
        hasExclamation = false
        
        argStrTrim = _.replace(argStrTrim, /^(\s*)(!|not)/g, '$1')
      }
    } else {
      argStrTrim = `(${argStrTrim})`
    }
  }
  switch(child) {
    case 'py':
      f.inputCode((isLastExp ? surplusNoLastExpression : '') + `
          ${prefix}${hasExclamation ? 'not' : ''}${isLastExp ? lastExpression : argStrTrim}
      `)
      break
    
    default:
      surplusNoLastExpression = _.replace(surplusNoLastExpression, /return$/g, 'return ')
      let to = `${prefix}${hasExclamation ? '!' : ''}${isLastExp ? lastExpression : argStrTrim}${prefix&&f.endSemicolon}`
      let surplus = isLastExp ? surplusNoLastExpression : ''
      
      // if(f.isJs() && /\bawait\s*/g.test(surplus) && _.startsWith(to, '!')) {
      //   if(/!await\s*$/g.test(surplus)) {
      //     surplus = _.replace(surplus, /!await\s*$/g, 'await ')
      //   } else {
      //     surplus = _.replace(surplus, /await\s*$/g, '!await ')
      //   }
      //   to = _.replace(to, /^!/g, ' ')
      // }
      
      if(_.endsWith(surplus, '=>')) surplus += ' '
      surplus = _.replace(surplus, /\s*(&&|\|\|)\s*$/g, ' $1 ')
      
      // language=JavaScript
      f.inputCode(surplus + `
        ${to}
      `)
      break
  }
}








