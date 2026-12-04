// @id 2oRHKSnRCl2TZ8cVHnxLWB
import * as keyToKeyModule from "../~key-to-key.js";

function match_(text, filter) {
  let regex = /\b[a-zA-Z$_][a-zA-Z$\d_.]*(\[.+?\])?(\s*\()?/g
  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]
    if (/\s*\($/g.test(match)) continue
    if (filter && !_.includes(_.toLower(match), filter)) continue
    arr.push(`${match} ❄ ${match}`)
  }

  if (_.size(arr) > 0) {
    return arr
  }
}


export async function main({argStr, search}) {
  const {selectAndCopy, getMatch} = keyToKeyModule
  let [search_, filter] = _.split(search, /\s+/g)
  if (!(await f.matchPinyin('var 变量', search_))) return

  let {text, matches, n} = await getMatch(match_, filter, argStr)
  if (_.size(matches) > 0) {
    if (arguments[0].isCopy) {
      await f.copyMatchStr(matches, n)
      return true
    }
await f.selectTextFromKeyword(matches, text)
    return true
  }

}









