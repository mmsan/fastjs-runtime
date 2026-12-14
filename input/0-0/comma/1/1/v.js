// @id 7Tl7JAK4yGaXSLKGltwsDv
import {readArgStr} from "../../../comma.js";
import {toStrs} from "../../strs.js";


export function parseValue(argStr, search, {isTuple, isDouble} = {}) {
  let isNum = /^(\s*(\-)?\d+(\.\d+)?\s*)+$/g.test(search)
  isDouble = isDouble ?? f.isDouble
  let isFloat = false
  let isBool = /^(\s*(t|f)\s*)+$/g.test(search)
  let isNull = /^(\s*(n)\s*)+$/g.test(search)
  let strs = search

  if(isNull) {
    strs = f.nullStr2Null(strs)
    strs = _.replace(strs, /\s+/g, ', ')
  } else if(isBool) {
    strs = f.boolStr2FBool(strs)
    strs = _.replace(strs, /\s+/g, ', ')
  } else if(isNum) {
    isFloat = _.includes(strs, '.')
    if(isFloat) {
      strs = f.intStr2FloatStr(strs)
    }
    if(/^\d+$/g.test(search) && isDouble) {
      strs = _.join(_.toArray(strs), ', ')
    } else {
      strs = _.replace(_.trim(strs), /\s+/g, ', ')
    }
    if(strs.includes(',')) {
      isDouble = true
    }
  } else {
    
    strs = toStrs(search, isDouble)
  }

  let type
  let type_
  switch(f.editCodeType) {
    case 'java':
      if(isBool) {
        type = 'Boolean'
        type_ = 'boolean'
      } else if(isNum) {
        type = 'Integer'
        type_ = 'int'
      } else {
        type = 'String'
        type_ = 'String'
      }
      break
    case 'go':
      type = 'var'
      type_ = 'var'
      break
    case 'cs':
      if(isBool) {
        type = 'Boolean'
        type_ = 'bool'
      } else if(isNum) {
        type = 'Int32'
        type_ = 'int'
      } else {
        type = 'String'
        type_ = 'string'
      }
      break
    case 'c':
      if(isBool) {
        type_ = 'bool'
      } else if(isNum) {
        type_ = 'int'
      } else {
        type_ = 'char *'
      }
      break
    default:
      break
  }
  let {isDefine, commaStr} = readArgStr(argStr)

  if(_.includes(strs, ',')) {
    isDouble = true
  }
  let defineStr
  if(isDouble) {
    strs = ['""', '\'\''].includes(strs) ? '' : strs
    switch(f.editCodeType) {
      case 'py':
        if(!isDefine) {
          // xxx(x, size= [3, 3]) ➞ xxx(x, size=[3, 3])
          commaStr = _.replace(commaStr, /(,?\s*[a-zA-Z$_][a-zA-Z$\d_]*=)\s+/g, '$1')
          // language=Python
          defineStr = commaStr + `
              ${isTuple ? '(' : '['}${strs || f.end}${isTuple ? ')' : ']'}
          `
          break
        }

        // language=Python
        defineStr = `
            ${f.lastExpression} = ${isTuple ? '(' : '['}${strs}${isTuple ? ')' : ']'}
        `
        break
      case 'js':
      case 'rs':
        if(!isDefine) {
          // language=JavaScript
          defineStr = commaStr + `
            [${strs || f.end}]
          `
          break
        }
        if(!_.includes(f.lastExpression, '.')) {
          f.lastExpression = 'let ' + f.lastExpression
        }
        defineStr = `
            ${f.lastExpression} = ${f.isRs() ? 'vec!' : ''}[${strs}]${f.endSemicolon}
          `
        break
      case 'java':
        if(!isDefine) {
          defineStr = commaStr + `
              Lists.newArrayList(${strs || f.end})${/=\s*$/g.test(commaStr) ? ';' : ''}
            `
          break
        }
        defineStr = `
            List<${type}> ${f.lastExpression} = Lists.newArrayList(${strs});
          `
        break
      case 'c':
        if(!isDefine) {
          defineStr = commaStr + `
              {${strs}}
            `
          break
        }
        defineStr = `
            int ${f.lastExpression}[] = {${strs}};
          `
        break
      default:
        break
    }
  } else {
    switch(f.editCodeType) {
      case 'py':
        // language=Python
        defineStr = `
            ${f.lastExpression} = ${strs}
        `
        break
      case 'js':
        this.letStr = 'let '
        if(_.includes(f.lastExpression, '.')) {
          this.letStr = ''
        }
        // language=JavaScript
        defineStr = `
          ${this.letStr}${f.lastExpression} = ${strs}
        `
        break
      case 'java':
      case 'cs':
      case 'go':
      case 'c':
        this.typeStr = `${type_}`
        if(!type_.includes(' ')) {
          this.typeStr += ' '
        }
        if(_.includes(f.lastExpression, '.')) {
          this.typeStr = ''
        }
        defineStr = `
          ${this.typeStr}${f.lastExpression} = ${strs}${f.endSemicolon}
        `
        break
      default:
        break
    }
  }

  return {isDouble, strs, type, defineStr, isDefine}
}

export function main({argStr, child, search}) {
  // ,v ➞ 赋值
  // ,,v ➞ arr
  // ,,t ➞ tuple >>> py
  // name,v value ➞ let name = 'value'
  // name,,v v1 v2 ➞ let name = ['v1', 'v2']
  // name,,t v1 v2 ➞ let name = ('v1', 'v2') >>> py

  // xxx: ,,v1 v2 ➞ let xxx: ,,v v1 v2
  let isValueOfKv = /:\s*$/g.test(argStr) && f.isDouble
  let isTuple = false
  let isInputArrStartLine = f.isDouble && _.startsWith(search, 'v') && _.isEmpty(_.trim(argStr))
  if(!isInputArrStartLine && !isValueOfKv) {
    if(_.isEmpty(_.trim(argStr))) return
    if(!/^v(v|r)?( |$)/g.test(search)) {
      if(!(f.isPy() && /^t( |$)/g.test(search) && f.isDouble)) {
        return
      } else {
        isTuple = true
      }
    }
  }
  f.isDouble = f.isDouble || _.startsWith(search, 'vv')
  search = _.replace(search, /^v(v|r)?( |$)/g, '')
  if(isTuple) {
    search = _.replace(search, /^t( |$)/g, '')
  }
  let {isDouble, strs, type, defineStr, isDefine} = parseValue.call(this, argStr, search, {isTuple})


  // argStr:变量名 ➞ 赋值
  if(!isDefine || /[a-zA-Z$_][a-zA-Z$\d_]*/g.test(_.trim(argStr))) {

    if(isInputArrStartLine && _.startsWith(defineStr, ',')) {
      defineStr = _.replace(defineStr, /^,\s*/g, '')
    }
    defineStr = _.replace(defineStr, /,{2,}/g, ',')
    defineStr = _.replace(defineStr, /\.\.\.,\s*/g, '...')

    if(f.endsWithSpace) {
      defineStr = _.replace(defineStr, /\'/g, '')
    }


    // language=HTML
    f.inputCode(defineStr)
    return
  }
}












