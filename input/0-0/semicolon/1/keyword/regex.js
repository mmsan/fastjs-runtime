// @id 26BzdBvg948jCSdVP9krR1
import * as keyToKeyModule from "../~key-to-key.js";
function match_(text, filter) {
  let regex = /(?<=\/).+?(?=\/)/g
  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]
    if(filter && !_.includes(_.toLower(match), filter)) continue
    
    arr.push(match)
    
  }
  
  if(_.size(arr) > 0) {
    return arr
  }
}

export async function main({argStr, search}) {
  if(!f.isJs()) return
  
  const {selectAndCopy, getMatch} = keyToKeyModule
  let [search_, filter] = _.split(search, /\s+/g)
  if(!(await f.matchPinyin('re reg 正则', search_))) return
  let {text, matches, n} = await getMatch(match_, filter, argStr)
  if(_.size(matches) > 0) {
    if(arguments[0].isCopy) {
      await f.copyMatchStr(matches, n)
      return true
    }
    await f.selectTextFromKeyword(matches, text)
    return true
  }
  
}









