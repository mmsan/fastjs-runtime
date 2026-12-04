// @id 3qvB6AuTNigR7Qqg1QPF4M
export function toStrs(search, isDouble = f.isDouble) {
  let qStr = f.getQStr()
  
  let str
  
  function getIteratee(v, k, all) {
    if(['n'].includes(v) && !_.endsWith(search, ' ') && (!all || /^n+$/g.test(all))) {
      return f.nullStr2Null(v)
    }
    if(['t', 'f'].includes(v) && !_.endsWith(search, ' ') && (!all || /^[tf]+$/g.test(all))) {
      return f.boolStr2FBool(v)
    }
    if(/^(\-)?\d+(\.\d+)?$/g.test(v)) {
      return !_.endsWith(search, ' ') ? v : `${qStr}${v}${qStr}`
    }
    
   
    return `${qStr}${v}${qStr}`
  }
  
  let searchtrim = _.trim(search)
  if(isDouble || _.size(searchtrim) === 1) {
    if(!_.includes(searchtrim, ' ')) {
      // ,,abc ➞ 'a', 'b', 'c'
      // ,,123 ➞ 1, 2, 3
      // [,,123 ] ➞ '1', '2', '3'
      // ,,ttf ➞ true, true, false
      // ,,nn ➞ null, null
      // [,,nn ] ➞ 'n', 'n'
      
      let ss = _.map(searchtrim, (v, k) => getIteratee(v, k, searchtrim))
      
      return _.join(ss, ', ')
    }
    // ,,xxx 1 t
    let ss = _.map(_.split(search, /\s+/g), (v, k) => getIteratee(v, k))
    str = _.join(ss, ', ')
    return str
  } else if(f.isInParenthesis && ['t', 'f'].includes(searchtrim)) {
    // ,t | ,f
    str = f.boolStr2FBool(searchtrim)
    return str
  } else if(f.isInParenthesis && ['n'].includes(searchtrim)) {
    // ,n
    str = f.nullStr2Null(searchtrim)
    return str
  }
  
  
  if(f.isInParenthesis && /^(\s*(\-)?\d+(\.\d+)?\s*)+$/g.test(search) &&
    !/[1-9]\d{3}-(0?[1-9]|1[0-3])-(((1|3)[0-9])|30|31|(0?[1-9]))/g.test(search)) {
    //,-1
    //,2022-10-10 排除
    str = _.join(_.split(searchtrim, /\s+/g), ', ')
  } else {
    search = searchtrim
    str = `${qStr}${search}${qStr}`
  }
  
  return str
}

export function main({argStr, child, search}) {
  d`(, ➞ (""`
  d`,t|f ➞ true|false`
  d`,n ➞ null`
  d`,str ➞ 'str'`
  
  d`,,abc ➞ 'a', 'b', 'c'`
  d`,,aa bb cc ➞ 'aa', 'bb', 'cc'`
  d`,,123 ➞ 1, 2, 3`
  d`,,ttf ➞ true, true, false`
  d`,,nn ➞ null, null`
  
  d`,,123 ] ➞ '1', '2', '3'`
  d`,,nn ] ➞ 'n', 'n'`
  let str = toStrs(search)
  let argStrTrimEnd = _.trimEnd(argStr)
  if(!f.isSetPropPy && /[(\[{:]\s*/g.test(argStr)) {
    let hasElBefore = !/[(\[{=|&:?,]\s*$/g.test(argStr)
    if(/^(['"`]){2}$/g.test(str)) str = str[0] + f.end + str[1]
    f.inputCode(argStr + `
      ${hasElBefore ? ', ' : ''}${str}
    `)
    
    return
  }
  
  if(/[=]\s*$/g.test(argStr)) {
    
    if(!f.isSetPropPy) {
      argStrTrimEnd = _.replace(argStrTrimEnd, /(?<!\s|=)(?<eq>=+)$/g, ' $<eq>')
    }
    
    
    let s = argStrTrimEnd + (f.isSetPropPy ? '' : ' ')
    s = _.replace(s, /\s*!\s+==\s*/g, ' !== ')
    s = _.replace(s, /\s*([\+:])\s+=\s*/g, ' $1= ')
    let isAfterEqual = /=\s*$/g.test(s)
    
    if(_.includes(f.argStrEncode, '"')) {
      if(str === `""`) str = `\\"${f.end}\\"`
    }
    if(str === `''`) str = `'${f.end}'`
    if(str === `""`) str = `"${f.end}"`
    f.inputCode(s + `
      ${str}${isAfterEqual ? '' : ', '}
    `)
    return
  }
  
  let sep = ', '
  if(/[,:=;?]$/g.test(argStrTrimEnd)) {
    sep = ' '
  } else if(/([(\[]|\|\|)$/g.test(argStrTrimEnd)) {
    sep = ''
  }
  let isInArrOrDict = /[\[]\s*$/g.test(argStr)
  if(isInArrOrDict) str += ', '
  if(/\?\s*,$/g.test(argStrTrimEnd)) {
    argStrTrimEnd = argStrTrimEnd.substring(0, _.size(argStrTrimEnd) - 1)
  }
  if(f.isInParenthesis || isInArrOrDict) {
    f.inputCode(argStrTrimEnd + sep + `
      ${str}
    `)
    return
  }
  
  if(/['"`]\s*$/g.test(argStr)) {
    f.inputCode(argStrTrimEnd + sep + `
      ${str}
    `)
    return
  }
  
}











