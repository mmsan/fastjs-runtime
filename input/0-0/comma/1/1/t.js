// @id 2AlP0sFeiw0919kQHt4vw5
import {toStrs} from "../../strs.js";
import {readArgStr} from "../../../comma.js";
import {parseValue} from "./v.js";







export function main({argStr, child, search}) {
  // ,,t ➞ tuple
  
  if (!(f.isPy() &&_.startsWith(search, 't '))) return
  let isInputArrStartLine = f.isDouble && _.startsWith(search, 't ') && _.isEmpty(_.trim(argStr))
  let isEndSpace = _.endsWith(search, ' ')
  search = _.replace(search, /^t /g, '')
  let {isDouble, strs, type, defineStr, isDefine} = parseValue(argStr, _.trim(search),{isTuple:true})


  // argStr:变量名 ➞ 赋值
  if (!isDefine || /[a-zA-Z$_][a-zA-Z$\d_]*/g.test(_.trim(argStr))) {
  
    if (isInputArrStartLine && _.startsWith(defineStr, ',')) {
      defineStr = _.replace(defineStr, /^,\s*/g, '')
    }
    defineStr = _.replace(defineStr, /,{2,}/g, ',')
  
    // language=HTML
    f.inputCode(defineStr)
    return
  }
}


export { parseValue };









